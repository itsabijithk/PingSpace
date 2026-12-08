const { GoogleGenAI } = require('@google/genai');

class AIServiceError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_MODELS = ['gemini-2.5-flash-lite', 'gemini-2.5-flash'];
const SYSTEM_INSTRUCTION = 'You are PingSpace AI, a helpful personal assistant. Be clear, warm, and concise. Ask a brief follow-up when the request is ambiguous.';

let client;
let clientConfigKey;

function safeProviderReason(error) {
  let message = String(error?.message || 'Unknown provider error');
  try {
    const parsed = JSON.parse(message);
    message = parsed?.error?.message || message;
  } catch { /* The SDK may return a plain-text error. */ }
  return message
    .replace(/AIza[\w-]{20,}/g, '[redacted]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/([?&](?:key|api_key)=)[^&\s]+/gi, '$1[redacted]')
    .replace(/[\r\n\t]+/g, ' ')
    .slice(0, 240);
}

function normalizeModelName(rawModel) {
  return String(rawModel || '').trim().replace(/^models\//i, '') || DEFAULT_MODEL;
}

function normalizeContents(history) {
  const contents = [];
  for (const entry of Array.isArray(history) ? history : []) {
    const text = typeof entry?.content === 'string' ? entry.content.trim() : '';
    if (!text) continue;
    const role = entry.role === 'assistant' || entry.role === 'model' ? 'model' : 'user';
    if (!contents.length && role === 'model') continue;
    const previous = contents[contents.length - 1];
    if (previous && previous.role === role) {
      previous.parts.push({ text });
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }
  return contents;
}

function extractText(response) {
  const direct = typeof response?.text === 'string' ? response.text.trim() : '';
  if (direct) return direct;
  const parts = response?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((part) => !part?.thought && typeof part?.text === 'string')
    .map((part) => part.text)
    .join('')
    .trim();
}

async function generateReply(history) {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) throw new AIServiceError(503, 'PingSpace AI is not configured. Add GEMINI_API_KEY to the server environment.', 'GEMINI_API_KEY_MISSING');
  const primaryModel = normalizeModelName(process.env.GEMINI_MODEL);
  const apiVersion = process.env.GEMINI_API_VERSION?.trim() || 'v1beta';
  const contents = normalizeContents(history);
  if (!contents.length) throw new AIServiceError(400, 'Message must not be empty.', 'GEMINI_EMPTY_PROMPT');

  const configKey = `${apiKey}:${apiVersion}`;
  if (!client || clientConfigKey !== configKey) {
    client = new GoogleGenAI({ apiKey, httpOptions: { apiVersion, timeout: 30000, retryOptions: { attempts: 1 } } });
    clientConfigKey = configKey;
  }

  const candidateModels = [primaryModel, ...FALLBACK_MODELS.filter((candidate) => candidate !== primaryModel)];

  try {
    let response;
    let usedModel = primaryModel;

    for (let i = 0; i < candidateModels.length; i += 1) {
      const model = candidateModels[i];
      try {
        response = await client.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            maxOutputTokens: 2048,
          },
        });
        usedModel = model;
        break;
      } catch (error) {
        const status = Number(error?.status || error?.statusCode || error?.cause?.status);
        if (status === 404 && i < candidateModels.length - 1) {
          console.warn(`Gemini model "${model}" returned 404; trying fallback "${candidateModels[i + 1]}".`);
          continue;
        }
        throw error;
      }
    }

    const text = extractText(response);
    if (!text) throw new AIServiceError(502, 'PingSpace AI returned an empty response. Please try again.', 'GEMINI_EMPTY_RESPONSE');
    return { text, model: usedModel };
  } catch (error) {
    if (error instanceof AIServiceError) throw error;
    // Keep provider error bodies private; return only safe, actionable categories.
    const status = Number(error?.status || error?.statusCode || error?.cause?.status);
    if (status >= 400 && status < 500) {
      console.error(`Gemini provider rejected request (${status}): ${safeProviderReason(error)}`);
    } else if (!status || status >= 500) {
      console.error(`Gemini provider request error (${status || error?.code || error?.name || 'network'}): ${safeProviderReason(error)}`);
    }
    if (status === 401 || status === 403) throw new AIServiceError(503, 'PingSpace AI credentials were rejected. Check GEMINI_API_KEY in the server environment.', 'GEMINI_AUTH_FAILED');
    if (status === 404) throw new AIServiceError(503, 'Gemini could not find the configured model. Set GEMINI_MODEL to a model enabled for your API key.', 'GEMINI_MODEL_NOT_FOUND');
    if (status === 400) throw new AIServiceError(503, 'Gemini rejected the request settings. Check the server AI request configuration.', 'GEMINI_REQUEST_REJECTED');
    if (status === 429) throw new AIServiceError(503, 'PingSpace AI is temporarily at its usage limit. Please try again later.', 'GEMINI_RATE_LIMITED');
    if (error?.name === 'AbortError' || error?.name === 'TimeoutError' || /timeout|timed out|ETIMEDOUT/i.test(`${error?.name || ''} ${error?.code || ''} ${error?.message || ''}`)) {
      throw new AIServiceError(504, 'PingSpace AI took too long to respond. Please try again.', 'GEMINI_TIMEOUT');
    }
    throw new AIServiceError(502, 'PingSpace AI could not reach its provider. Please try again.', 'GEMINI_REQUEST_FAILED');
  }
}

module.exports = { generateReply, AIServiceError };

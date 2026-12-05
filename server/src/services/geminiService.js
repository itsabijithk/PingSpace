const { GoogleGenAI } = require('@google/genai');

class AIServiceError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let client;
let clientApiKey;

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

async function generateReply(history) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new AIServiceError(503, 'PingSpace AI is not configured. Add GEMINI_API_KEY to the server environment.', 'GEMINI_API_KEY_MISSING');
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

  try {
    if (!client || clientApiKey !== apiKey) {
      client = new GoogleGenAI({ apiKey, httpOptions: { timeout: 30000, retryOptions: { attempts: 1 } } });
      clientApiKey = apiKey;
    }
    const response = await client.models.generateContent({
      model,
      contents: history.map(({ role, content }) => ({ role: role === 'assistant' ? 'model' : 'user', parts: [{ text: content }] })),
      config: {
        systemInstruction: 'You are PingSpace AI, a helpful personal assistant. Be clear, warm, and concise. Ask a brief follow-up when the request is ambiguous.',
        maxOutputTokens: 1200,
      },
    });
    const text = response.text?.trim();
    if (!text) throw new AIServiceError(502, 'PingSpace AI returned an empty response. Please try again.', 'GEMINI_EMPTY_RESPONSE');
    return { text, model };
  } catch (error) {
    if (error instanceof AIServiceError) throw error;
    // Keep provider error bodies private; return only safe, actionable categories.
    const status = Number(error?.status || error?.statusCode);
    if (status >= 400 && status < 500) {
      console.error(`Gemini provider rejected request (${status}): ${safeProviderReason(error)}`);
    }
    if (status === 401 || status === 403) throw new AIServiceError(503, 'PingSpace AI credentials were rejected. Check GEMINI_API_KEY in the server environment.', 'GEMINI_AUTH_FAILED');
    if (status === 404) throw new AIServiceError(503, 'Gemini could not find the configured model. Set GEMINI_MODEL to a model enabled for your API key.', 'GEMINI_MODEL_NOT_FOUND');
    if (status === 400) throw new AIServiceError(503, 'Gemini rejected the request settings. Check the server AI request configuration.', 'GEMINI_REQUEST_REJECTED');
    if (status === 429) throw new AIServiceError(503, 'PingSpace AI is temporarily at its usage limit. Please try again later.', 'GEMINI_RATE_LIMITED');
    if (error?.name === 'AbortError' || /timeout|timed out/i.test(String(error?.name || ''))) throw new AIServiceError(504, 'PingSpace AI took too long to respond. Please try again.', 'GEMINI_TIMEOUT');
    throw new AIServiceError(502, 'PingSpace AI could not reach its provider. Please try again.', 'GEMINI_REQUEST_FAILED');
  }
}

module.exports = { generateReply, AIServiceError };

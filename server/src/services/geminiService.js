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

async function generateReply(history) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new AIServiceError(503, 'PingSpace AI is not configured. Add GEMINI_API_KEY to the server environment.', 'GEMINI_API_KEY_MISSING');
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash';

  try {
    if (!client || clientApiKey !== apiKey) {
      client = new GoogleGenAI({ apiKey });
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
    // Provider errors may include sensitive request details; keep them server-side.
    throw new AIServiceError(502, 'PingSpace AI could not respond. Please try again.', 'GEMINI_REQUEST_FAILED');
  }
}

module.exports = { generateReply, AIServiceError };

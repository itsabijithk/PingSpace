const OpenAI = require('openai');

class AIServiceError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let client;

async function generateReply(history) {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new AIServiceError(503, 'PingSpace AI is not configured. Add OPENAI_API_KEY to server/.env.', 'OPENAI_API_KEY_MISSING');
  const model = process.env.OPENAI_MODEL?.trim() || 'gpt-6-luna';

  try {
    if (!client) client = new OpenAI({ apiKey });
    const response = await client.responses.create({
      model,
      instructions: 'You are PingSpace AI, a helpful personal assistant. Be clear, warm, and concise. Ask a brief follow-up when the request is ambiguous.',
      input: history.map(({ role, content }) => ({ role, content })),
      max_output_tokens: 1200,
      store: false,
    });
    const text = response.output_text?.trim();
    if (!text) throw new AIServiceError(502, 'PingSpace AI returned an empty response. Please try again.', 'OPENAI_EMPTY_RESPONSE');
    return { text, model };
  } catch (error) {
    if (error instanceof AIServiceError) throw error;
    // Upstream errors can contain request details; never forward or log them.
    throw new AIServiceError(502, 'PingSpace AI could not respond. Please try again.', 'OPENAI_REQUEST_FAILED');
  }
}

module.exports = { generateReply, AIServiceError };

const test = require('node:test');
const assert = require('node:assert/strict');

const sdkPath = require.resolve('@google/genai');
const servicePath = require.resolve('../src/services/geminiService');
const originalSdk = require.cache[sdkPath];
const originalService = require.cache[servicePath];
const originalApiKey = process.env.GEMINI_API_KEY;
const originalModel = process.env.GEMINI_MODEL;
let request;
let constructedWithKey;
let constructedOptions;
let providerError;

class FakeGoogleGenAI {
  constructor({ apiKey, httpOptions }) {
    constructedWithKey = apiKey;
    constructedOptions = httpOptions;
    this.models = { generateContent: async (value) => { request = value; if (providerError) throw providerError; return { text: 'Gemini test response' }; } };
  }
}

require.cache[sdkPath] = { id: sdkPath, filename: sdkPath, loaded: true, exports: { GoogleGenAI: FakeGoogleGenAI } };
delete require.cache[servicePath];
const { generateReply } = require('../src/services/geminiService');

test.after(() => {
  if (originalApiKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = originalApiKey;
  if (originalModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = originalModel;
  if (originalSdk) require.cache[sdkPath] = originalSdk; else delete require.cache[sdkPath];
  if (originalService) require.cache[servicePath] = originalService; else delete require.cache[servicePath];
});

test('Gemini service sends ordered history and returns generated text', async () => {
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  delete process.env.GEMINI_MODEL;
  const result = await generateReply([{ role: 'user', content: 'First' }, { role: 'assistant', content: 'Reply' }, { role: 'user', content: 'Next' }]);
  assert.equal(constructedWithKey, 'test-gemini-key');
  assert.equal(request.model, 'gemini-3.5-flash-lite');
  assert.deepEqual(request.contents.map(({ role }) => role), ['user', 'model', 'user']);
  assert.equal(request.contents[1].parts[0].text, 'Reply');
  assert.equal(result.text, 'Gemini test response');
  assert.equal(constructedOptions.apiVersion, 'v1beta');
  assert.equal(constructedOptions.timeout, 30000);
  assert.equal(constructedOptions.retryOptions.attempts, 1);
});

test('Gemini service normalizes leading model turns and strips models/ prefix', async () => {
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  process.env.GEMINI_MODEL = 'models/gemini-2.5-flash';
  await generateReply([{ role: 'assistant', content: 'Stale reply' }, { role: 'user', content: 'Hi' }, { role: 'user', content: 'Follow-up' }]);
  assert.equal(request.model, 'gemini-2.5-flash');
  assert.deepEqual(request.contents.map(({ role }) => role), ['user']);
  assert.equal(request.contents[0].parts.length, 2);
  delete process.env.GEMINI_MODEL;
});

test('Gemini service reports missing credentials without contacting the provider', async () => {
  delete process.env.GEMINI_API_KEY;
  await assert.rejects(generateReply([{ role: 'user', content: 'Hello' }]), (error) => error.code === 'GEMINI_API_KEY_MISSING' && error.status === 503);
});

test('Gemini provider failures return safe actionable errors without leaking provider details', async () => {
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  providerError = Object.assign(new Error('private provider response'), { status: 403 });
  await assert.rejects(generateReply([{ role: 'user', content: 'Hello' }]), (error) => error.code === 'GEMINI_AUTH_FAILED' && !error.message.includes('private provider response'));
  providerError = Object.assign(new Error('private provider response'), { status: 404 });
  await assert.rejects(generateReply([{ role: 'user', content: 'Hello' }]), (error) => error.code === 'GEMINI_MODEL_NOT_FOUND');
  providerError = Object.assign(new Error('private provider response'), { status: 400 });
  await assert.rejects(generateReply([{ role: 'user', content: 'Hello' }]), (error) => error.code === 'GEMINI_REQUEST_REJECTED');
  providerError = Object.assign(new Error('request timed out'), { name: 'AbortError' });
  await assert.rejects(generateReply([{ role: 'user', content: 'Hello' }]), (error) => error.code === 'GEMINI_TIMEOUT' && error.status === 504);
  providerError = null;
});

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const userId = new mongoose.Types.ObjectId(); const conversationId = new mongoose.Types.ObjectId(); const secondConversationId = new mongoose.Types.ObjectId();
process.env.JWT_SECRET = 'ai-api-test-secret';
let providerCalls = 0; let messages = []; let lastOwnerFilter;

const servicePath = require.resolve('../src/services/geminiService');
const originalService = require.cache[servicePath];
require.cache[servicePath] = { id: servicePath, filename: servicePath, loaded: true, exports: { generateReply: async (history) => { providerCalls++; assert.equal(history.at(-1).role, 'user'); return { text: 'A helpful test response.', model: 'mock-configured-model' }; }, AIServiceError: class AIServiceError extends Error {} } };
const User = require('../src/models/User'); const AIConversation = require('../src/models/AIConversation'); const AIMessage = require('../src/models/AIMessage');
const realUserFindById = User.findById; const realConversationExists = AIConversation.exists; const realConversationFindOne = AIConversation.findOne; const realMessageFind = AIMessage.find; const realMessageCreate = AIMessage.create;
const conversations = new Map([[String(conversationId), { _id: conversationId, owner: userId, title: 'New chat', preview: '', createdAt: new Date(), updatedAt: new Date(), save: async () => {} }], [String(secondConversationId), { _id: secondConversationId, owner: userId, title: 'Second chat', preview: '', createdAt: new Date(), updatedAt: new Date(), save: async () => {} }]]);
let server; let baseUrl; const token = jwt.sign({ id: userId }, process.env.JWT_SECRET);

test.before(async () => {
  User.findById = async () => ({ _id: userId });
  AIConversation.exists = async ({ _id, owner }) => conversations.has(String(_id)) && String(owner) === String(userId);
  AIConversation.findOne = async ({ _id, owner }) => { lastOwnerFilter = { _id: String(_id), owner: String(owner), expectedOwner: String(userId) }; return lastOwnerFilter.owner === lastOwnerFilter.expectedOwner ? conversations.get(lastOwnerFilter._id) || null : null; };
  AIMessage.find = (query) => { const chain = { order: 1, select() { return this; }, sort(order) { this.order = order.createdAt; return this; }, limit() { return this; }, lean: async () => messages.filter((message) => String(message.conversation) === String(query.conversation)).sort((a,b) => (new Date(a.createdAt)-new Date(b.createdAt))*chain.order) }; return chain; };
  AIMessage.create = async (entries) => { const created = entries.map((entry) => ({ ...entry, _id: new mongoose.Types.ObjectId(), createdAt: entry.createdAt || new Date() })); messages.push(...created); return created; };
  const app = express(); app.use(express.json()); app.use('/api/ai', require('../src/routes/aiRoutes'));
  server = http.createServer(app); await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)); baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  User.findById = realUserFindById; AIConversation.exists = realConversationExists; AIConversation.findOne = realConversationFindOne; AIMessage.find = realMessageFind; AIMessage.create = realMessageCreate;
  if (originalService) require.cache[servicePath] = originalService; else delete require.cache[servicePath];
});

test('AI endpoint stores user and assistant turns and can reload conversation history', async () => {
  const response = await fetch(`${baseUrl}/api/ai/conversations/${conversationId}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'A harmless test prompt' }) });
  const body = await response.json(); assert.equal(response.status, 201, `${body.message} ${JSON.stringify(lastOwnerFilter)}`); assert.equal(body.userMessage.content, 'A harmless test prompt'); assert.equal(body.assistantMessage.content, 'A helpful test response.'); assert.equal(providerCalls, 1);
  const historyResponse = await fetch(`${baseUrl}/api/ai/conversations/${conversationId}/messages`, { headers: { Authorization: `Bearer ${token}` } });
  const history = await historyResponse.json(); assert.equal(historyResponse.status, 200); assert.deepEqual(history.messages.map((message) => message.role), ['user', 'assistant']);
  const secondPrompt = await fetch(`${baseUrl}/api/ai/conversations/${conversationId}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'A second prompt' }) });
  assert.equal(secondPrompt.status, 201);
  const anotherConversation = await fetch(`${baseUrl}/api/ai/conversations/${secondConversationId}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'A prompt in another chat' }) });
  assert.equal(anotherConversation.status, 201);
  const otherHistory = await fetch(`${baseUrl}/api/ai/conversations/${secondConversationId}/messages`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal((await otherHistory.json()).messages.length, 2);
  assert.equal(providerCalls, 3);
});

test('AI endpoint rejects empty prompts and conversations not owned by the user', async () => {
  const empty = await fetch(`${baseUrl}/api/ai/conversations/${conversationId}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: ' ' }) }); assert.equal(empty.status, 400);
  const otherConversation = new mongoose.Types.ObjectId();
  const denied = await fetch(`${baseUrl}/api/ai/conversations/${otherConversation}/messages`, { headers: { Authorization: `Bearer ${token}` } }); assert.equal(denied.status, 404);
});

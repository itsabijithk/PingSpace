const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

process.env.JWT_SECRET = 'attachment-test-secret';
const User = require('../src/models/User');
const Conversation = require('../src/models/Conversation');
const Message = require('../src/models/Message');
const storage = require('../src/services/fileStorage');

const userId = new mongoose.Types.ObjectId();
const conversationId = new mongoose.Types.ObjectId();
const deniedConversationId = new mongoose.Types.ObjectId();
const testFiles = new Set();
let savedAttachment;
let savedMessageId;
const realUserFindById = User.findById;
const realUserExists = User.exists;
const realConversationExists = Conversation.exists;
const realConversationFindOne = Conversation.findOne;
const realMessageCreate = Message.create;
const realMessageFindById = Message.findById;

function fakeDocx() {
  const local = Buffer.from([0x50, 0x4b, 0x03, 0x04, ...new Array(26).fill(0)]);
  const entries = ['[Content_Types].xml', 'word/document.xml'].map((name) => {
    const nameBytes = Buffer.from(name);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(nameBytes.length, 28);
    return Buffer.concat([header, nameBytes]);
  });
  return Buffer.concat([local, ...entries]);
}

const fixtures = [
  ['photo.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xd9])],
  ['photo.png', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])],
  ['photo.webp', Buffer.from('RIFF0000WEBP')],
  ['report.pdf', Buffer.from('%PDF-1.7 test')],
  ['report.doc', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 1])],
  ['report.docx', fakeDocx()],
  ['voice-note.webm', Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81])],
  ['voice-note.ogg', Buffer.from('OggS\x00\x02\x00\x00')],
  ['voice-note.m4a', Buffer.from('\x00\x00\x00\x18ftypM4A \x00\x00\x00\x00')],
  ['voice-note.wav', Buffer.from('RIFF\x24\x00\x00\x00WAVE')]
];

test('message JSON keeps storage keys private and supports attachment-only messages', () => {
  const message = new Message({ conversation: conversationId, sender: userId, attachments: [{ originalName: 'private.pdf', storageKey: 'safe-test.pdf', mimeType: 'application/pdf', size: 10 }] });
  const json = message.toJSON();
  assert.equal(json.text, '');
  assert.equal(json.attachments[0].originalName, 'private.pdf');
  assert.equal(Object.hasOwn(json.attachments[0], 'storageKey'), false);
});

let server;
let baseUrl;
let token;

test.before(async () => {
  User.findById = async (id) => String(id) === String(userId) ? { _id: userId } : null;
  User.exists = async () => false;
  Conversation.exists = async ({ _id }) => String(_id) !== String(deniedConversationId);
  Conversation.findOne = async ({ _id }) => String(_id) === String(deniedConversationId) ? null : ({ _id, isGroup: false, participants: [userId, new mongoose.Types.ObjectId()], save: async function save() {} });
  Message.create = async (data) => {
    const attachments = data.attachments || [];
    if (attachments[0]) {
      savedAttachment = { ...attachments[0], _id: new mongoose.Types.ObjectId() };
      testFiles.add(savedAttachment.storageKey);
    }
    const doc = { ...data, _id: new mongoose.Types.ObjectId(), attachments: savedAttachment && attachments[0] ? [{ ...savedAttachment }] : [] };
    savedMessageId = doc._id;
    doc.populate = async function populate() { return this; };
    return doc;
  };
  Message.findById = () => ({ select: async () => ({
    _id: savedMessageId,
    conversation: conversationId,
    attachments: { id: () => savedAttachment }
  }) });
  const app = express();
  app.use(express.json());
  app.set('io', { to: () => ({ emit() {} }) });
  app.use('/api/messages', require('../src/routes/messageRoutes'));
  app.use((error, req, res, next) => res.status(500).json({ message: 'Test server error' }));
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  token = jwt.sign({ id: userId }, process.env.JWT_SECRET);
});

test.after(async () => {
  await Promise.all([...testFiles].map((key) => storage.remove(key)));
  await new Promise((resolve) => server.close(resolve));
  User.findById = realUserFindById;
  User.exists = realUserExists;
  Conversation.exists = realConversationExists;
  Conversation.findOne = realConversationFindOne;
  Message.create = realMessageCreate;
  Message.findById = realMessageFindById;
});

function formFor(name, bytes, text) {
  const form = new FormData();
  form.append('file', new Blob([bytes]), name);
  if (text) form.append('text', text);
  return form;
}

for (const [name, bytes] of fixtures) {
  test(`authenticated upload accepts ${name}`, async () => {
    const response = await fetch(`${baseUrl}/api/messages/${conversationId}/attachments`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: formFor(name, bytes, `Attached ${name}`)
    });
    const result = await response.json();
    assert.equal(response.status, 201);
    assert.equal(result.message.text, `Attached ${name}`);
    assert.equal(result.message.attachments[0].originalName, name);
    assert.equal(result.message.attachments[0].size, bytes.length);
  });
}

test('voice attachment upload stores optional duration without requiring text', async () => {
  const form = new FormData();
  form.append('file', new Blob([Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81])]), 'voice-message.webm');
  form.append('duration', '12.4');
  const response = await fetch(`${baseUrl}/api/messages/${conversationId}/attachments`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form
  });
  const result = await response.json();
  assert.equal(response.status, 201);
  assert.equal(result.message.text, '');
  assert.equal(result.message.attachments[0].mimeType, 'audio/webm');
  assert.equal(result.message.attachments[0].duration, 12.4);
});

test('text-only JSON message route still accepts normal messaging', async () => {
  const response = await fetch(`${baseUrl}/api/messages`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ conversationId, text: 'normal message' }) });
  const result = await response.json();
  assert.equal(response.status, 201);
  assert.equal(result.message.text, 'normal message');
});

test('rejects unsupported and signature-mismatched files', async () => {
  const unsupported = await fetch(`${baseUrl}/api/messages/${conversationId}/attachments`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: formFor('archive.zip', Buffer.from('PK\x03\x04')) });
  assert.equal(unsupported.status, 415);
  const mismatch = await fetch(`${baseUrl}/api/messages/${conversationId}/attachments`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: formFor('fake.pdf', Buffer.from('not a pdf')) });
  assert.equal(mismatch.status, 415);
});

test('rejects files larger than 10 MB', async () => {
  const bytes = new Uint8Array(10 * 1024 * 1024 + 1); bytes.set([0xff, 0xd8, 0xff]);
  const response = await fetch(`${baseUrl}/api/messages/${conversationId}/attachments`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: formFor('large.jpg', bytes) });
  assert.equal(response.status, 413);
});

test('requires authentication and blocks uploads for non-members before parsing file bytes', async () => {
  const unauthenticated = await fetch(`${baseUrl}/api/messages/${conversationId}/attachments`, { method: 'POST', body: formFor('photo.jpg', fixtures[0][1]) });
  assert.equal(unauthenticated.status, 401);
  const denied = await fetch(`${baseUrl}/api/messages/${deniedConversationId}/attachments`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: formFor('photo.jpg', fixtures[0][1]) });
  assert.equal(denied.status, 404);
});

test('authorizes downloads by conversation membership', async () => {
  const attachmentId = savedAttachment._id;
  const authorized = await fetch(`${baseUrl}/api/messages/${savedMessageId}/attachments/${attachmentId}`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(authorized.status, 200);
  Conversation.exists = async () => false;
  const denied = await fetch(`${baseUrl}/api/messages/${savedMessageId}/attachments/${attachmentId}`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(denied.status, 403);
  Conversation.exists = async () => true;
});

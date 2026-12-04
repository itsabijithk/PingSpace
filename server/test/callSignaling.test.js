const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const User = require('../src/models/User');
const Conversation = require('../src/models/Conversation');
const configureSockets = require('../src/sockets');

const alice = new mongoose.Types.ObjectId(); const bob = new mongoose.Types.ObjectId(); const outsider = new mongoose.Types.ObjectId(); const conversationId = new mongoose.Types.ObjectId();
const realUserFindById = User.findById; const realUserExists = User.exists; const realConversationFindOne = Conversation.findOne;
const sent = [];

class FakeSocket {
  constructor(id, name) { this.user = { _id: id, name }; this.rooms = new Set(); this.handlers = new Map(); }
  join(room) { this.rooms.add(room); }
  leave(room) { this.rooms.delete(room); }
  on(name, handler) { this.handlers.set(name, handler); }
  to(room) { return { emit: (event, payload) => sent.push({ room, event, payload }) }; }
  async trigger(name, ...args) { return this.handlers.get(name)?.(...args); }
}
class FakeIO {
  constructor() { this.connectionHandler = null; }
  use() {}
  on(name, handler) { if (name === 'connection') this.connectionHandler = handler; }
  emit(event, payload) { sent.push({ room: 'all', event, payload }); }
  to(room) { return { emit: (event, payload) => sent.push({ room, event, payload }) }; }
  connect(socket) { this.connectionHandler(socket); }
}

test.after(() => { User.findById = realUserFindById; User.exists = realUserExists; Conversation.findOne = realConversationFindOne; });

test('call signaling authenticates conversation participants and relays offer, answer and ICE only to the peer', async () => {
  User.findById = (id) => ({ select: async () => ({ _id: id, name: String(id) === String(alice) ? 'Alice' : 'Bob' }) });
  User.exists = async () => false;
  Conversation.findOne = (query) => ({ select: async () => {
    const ids = query.participants.$all.map(String).sort();
    return ids.join(':') === [String(alice), String(bob)].sort().join(':') ? { _id: conversationId } : null;
  } });
  const io = new FakeIO(); configureSockets(io);
  const caller = new FakeSocket(alice, 'Alice'); const recipient = new FakeSocket(bob, 'Bob'); const intruder = new FakeSocket(outsider, 'Intruder');
  io.connect(caller); io.connect(recipient); io.connect(intruder);
  const id = 'abcdef12-3456-7890'; let acknowledgement;
  await caller.trigger('call:request', { callId: id, conversationId, toUserId: bob, type: 'video' }, (result) => { acknowledgement = result; });
  assert.equal(acknowledgement.ok, true);
  assert.ok(sent.some((item) => item.room === `user:${bob}` && item.event === 'call:incoming'));
  await recipient.trigger('call:accept', { callId: id });
  assert.ok(sent.some((item) => item.room === `user:${alice}` && item.event === 'call:accepted'));
  await caller.trigger('call:offer', { callId: id, payload: { type: 'offer' } });
  await recipient.trigger('call:answer', { callId: id, payload: { type: 'answer' } });
  await caller.trigger('call:ice-candidate', { callId: id, payload: { candidate: 'candidate' } });
  await intruder.trigger('call:offer', { callId: id, payload: { type: 'malicious' } });
  const relayed = sent.filter((item) => ['call:offer', 'call:answer', 'call:ice-candidate'].includes(item.event));
  assert.deepEqual(relayed.map((item) => item.event), ['call:offer', 'call:answer', 'call:ice-candidate']);
  assert.deepEqual(relayed.map((item) => item.room), [`user:${bob}`, `user:${alice}`, `user:${bob}`]);
  await caller.trigger('call:end', { callId: id });
});

test('call signaling refuses non-participants', async () => {
  Conversation.findOne = () => ({ select: async () => null });
  const io = new FakeIO(); configureSockets(io); const caller = new FakeSocket(alice, 'Alice'); io.connect(caller);
  let acknowledgement;
  await caller.trigger('call:request', { callId: 'abcdef12-3456-7891', conversationId, toUserId: outsider, type: 'audio' }, (result) => { acknowledgement = result; });
  assert.equal(acknowledgement.ok, false);
});

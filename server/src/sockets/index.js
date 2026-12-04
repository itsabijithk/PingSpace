const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Conversation = require('../models/Conversation');

const calls = new Map();
const callIdPattern = /^[a-f\d-]{16,80}$/i;
function clearCall(io, callId, reason, notify = true) {
  const call = calls.get(callId);
  if (!call) return;
  clearTimeout(call.timer); calls.delete(callId);
  if (notify) {
    const recipients = reason === 'declined' ? [call.initiatorId] : [call.initiatorId, call.recipientId];
    for (const id of recipients) io.to(`user:${id}`).emit('call:ended', { callId, reason });
  }
}

function configureSockets(io) {
  const online = new Map();
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));
      const { id } = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(id).select('_id name');
      if (!user) return next(new Error('Account not found'));
      socket.user = user; next();
    } catch { next(new Error('Invalid session')); }
  });

  io.on('connection', (socket) => {
    const id = String(socket.user._id);
    socket.join(`user:${id}`); online.set(id, (online.get(id) || 0) + 1); io.emit('presence:update', [...online.keys()]);
    socket.on('conversation:join', async (conversationId) => {
      try {
        for (const room of socket.rooms) if (room.startsWith('conversation:') && room !== `conversation:${conversationId}`) await socket.leave(room);
        if (!conversationId) return;
        const member = await Conversation.exists({ _id: conversationId, participants: socket.user._id });
        if (member) socket.join(`conversation:${conversationId}`);
      } catch { /* a failed join must never interrupt the connected chat */ }
    });
    socket.on('typing:start', async ({ conversationId } = {}) => {
      try { if (conversationId && await Conversation.exists({ _id: conversationId, participants: socket.user._id })) socket.to(`conversation:${conversationId}`).emit('typing:update', { conversationId, userId: id, active: true }); } catch { /* ignore transient database failures */ }
    });
    socket.on('typing:stop', async ({ conversationId } = {}) => { try { if (conversationId && await Conversation.exists({ _id: conversationId, participants: socket.user._id })) socket.to(`conversation:${conversationId}`).emit('typing:update', { conversationId, userId: id, active: false }); } catch { /* ignore transient database failures */ } });

    socket.on('call:request', async ({ callId, conversationId, toUserId, type } = {}, acknowledge = () => {}) => {
      try {
        if (!callIdPattern.test(String(callId || '')) || !['audio', 'video'].includes(type)) return acknowledge({ ok: false, message: 'Invalid call request.' });
        if (calls.has(callId)) return acknowledge({ ok: false, message: 'This call has already been started.' });
        const conversation = await Conversation.findOne({ _id: conversationId, isGroup: false, participants: { $all: [socket.user._id, toUserId], $size: 2 } }).select('_id');
        if (!conversation || String(toUserId) === id) return acknowledge({ ok: false, message: 'Calls are available only with a direct conversation participant.' });
        if (await User.exists({ $or: [{ _id: socket.user._id, blockedUsers: toUserId }, { _id: toUserId, blockedUsers: socket.user._id }] })) return acknowledge({ ok: false, message: 'Calls are unavailable because one of you has blocked the other.' });
        const busy = [...calls.values()].some((call) => call.initiatorId === id || call.recipientId === id || call.initiatorId === String(toUserId) || call.recipientId === String(toUserId));
        if (busy) return acknowledge({ ok: false, message: 'This person is already on a call.' });
        const call = { callId, conversationId: String(conversation._id), initiatorId: id, recipientId: String(toUserId), initiatorName: socket.user.name, type, status: 'ringing' };
        call.timer = setTimeout(() => clearCall(io, callId, 'no-answer'), 45000);
        calls.set(callId, call);
        io.to(`user:${call.recipientId}`).emit('call:incoming', { callId, conversationId: call.conversationId, fromUserId: id, fromName: call.initiatorName, type });
        acknowledge({ ok: true });
      } catch { acknowledge({ ok: false, message: 'Could not start the call. Please try again.' }); }
    });
    socket.on('call:accept', ({ callId } = {}) => {
      const call = calls.get(callId);
      if (!call || call.recipientId !== id || call.status !== 'ringing') return;
      clearTimeout(call.timer); call.status = 'accepted';
      io.to(`user:${call.initiatorId}`).emit('call:accepted', { callId, peerId: call.recipientId });
    });
    socket.on('call:reject', ({ callId } = {}) => { const call = calls.get(callId); if (call?.recipientId === id && call.status === 'ringing') clearCall(io, callId, 'declined'); });
    for (const event of ['call:offer', 'call:answer', 'call:ice-candidate']) {
      socket.on(event, ({ callId, payload } = {}) => {
        const call = calls.get(callId);
        if (!call || call.status !== 'accepted' || ![call.initiatorId, call.recipientId].includes(id)) return;
        const peerId = id === call.initiatorId ? call.recipientId : call.initiatorId;
        io.to(`user:${peerId}`).emit(event, { callId, payload });
      });
    }
    socket.on('call:end', ({ callId } = {}) => { const call = calls.get(callId); if (call && [call.initiatorId, call.recipientId].includes(id)) clearCall(io, callId, 'ended'); });
    socket.on('disconnect', () => {
      for (const [callId, call] of calls) if (call.initiatorId === id || call.recipientId === id) clearCall(io, callId, 'disconnected');
      const count = (online.get(id) || 1) - 1; if (count <= 0) online.delete(id); else online.set(id, count); io.emit('presence:update', [...online.keys()]);
    });
  });
}

module.exports = configureSockets;

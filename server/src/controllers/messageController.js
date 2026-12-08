const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const User = require('../models/User');
const mongoose = require('mongoose');
const crypto = require('crypto');
const storage = require('../services/fileStorage');
const fileValidation = require('../services/fileValidation');

async function directPairBlocked(conversation, userId) {
  if (conversation.isGroup) return false;
  const otherId = conversation.participants.find((id) => String(id) !== String(userId));
  if (!otherId) return false;
  return Boolean(await User.exists({ $or: [{ _id: userId, blockedUsers: otherId }, { _id: otherId, blockedUsers: userId }] }));
}

exports.list = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.conversationId)) return res.status(400).json({ message: 'Invalid conversation id' });
    const conversation = await Conversation.findOne({ _id: req.params.conversationId, participants: req.user._id });
    if (!conversation) return res.status(404).json({ message: 'Conversation not found' });
    const clearRecord = conversation.clearedFor?.find((record) => String(record.user) === String(req.user._id));
    const query = { conversation: conversation._id };
    if (clearRecord?.clearedAt) query.createdAt = { $gt: clearRecord.clearedAt };
    const messages = await Message.find(query).populate('sender', 'name avatar').sort({ createdAt: 1 }).limit(150);
    res.json({ messages, clearedAt: clearRecord?.clearedAt || null });
  } catch (error) { next(error); }
};

exports.create = async (req, res, next) => {
  try {
    const conversation = await Conversation.findOne({ _id: req.body.conversationId, participants: req.user._id });
    if (!conversation) return res.status(404).json({ message: 'Conversation not found' });
    if (await directPairBlocked(conversation, req.user._id)) return res.status(403).json({ message: 'Messaging is unavailable because one of you has blocked the other.' });
    const text = String(req.body.text || '').trim();
    if (!text || text.length > 4000) return res.status(400).json({ message: 'Message must be 1–4000 characters' });
    let message = await Message.create({ conversation: conversation._id, sender: req.user._id, text });
    message = await message.populate('sender', 'name avatar');
    conversation.lastMessage = message._id; conversation.updatedAt = new Date(); await conversation.save();
    req.app.get('io').to(`conversation:${conversation._id}`).emit('message:new', message);
    res.status(201).json({ message });
  } catch (error) { next(error); }
};

exports.authorizeUploadConversation = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.conversationId)) return res.status(400).json({ message: 'Invalid conversation id' });
    const conversation = await Conversation.findOne({ _id: req.params.conversationId, participants: req.user._id });
    if (!conversation) return res.status(404).json({ message: 'Conversation not found' });
    if (await directPairBlocked(conversation, req.user._id)) return res.status(403).json({ message: 'File sharing is unavailable because one of you has blocked the other.' });
    req.conversation = conversation; next();
  } catch (error) { next(error); }
};

exports.upload = async (req, res, next) => {
  let storageKey; let createdMessageId;
  try {
    if (!req.file) return res.status(400).json({ message: 'Choose a file to attach.' });
    const inspected = fileValidation.inspect(req.file);
    if (inspected.error) return res.status(415).json({ message: inspected.error });
    const text = String(req.body.text || '').trim();
    if (text.length > 4000) return res.status(400).json({ message: 'Message text must be 4000 characters or fewer.' });
    const rawDuration = req.body.duration;
    let duration;
    if (rawDuration !== undefined && rawDuration !== '') {
      const parsedDuration = Number(rawDuration);
      if (Number.isFinite(parsedDuration) && parsedDuration >= 0 && parsedDuration <= 3600) {
        duration = Math.round(parsedDuration * 10) / 10;
      }
    }
    const conversation = req.conversation || await Conversation.findOne({ _id: req.params.conversationId, participants: req.user._id });
    if (!conversation) return res.status(404).json({ message: 'Conversation not found' });
    if (await directPairBlocked(conversation, req.user._id)) return res.status(403).json({ message: 'File sharing is unavailable because one of you has blocked the other.' });
    storageKey = `${crypto.randomUUID()}${inspected.extension}`;
    await storage.put(storageKey, req.file.buffer);
    const message = await Message.create({ conversation: conversation._id, sender: req.user._id, text, attachments: [{ originalName: inspected.originalName, storageKey, mimeType: inspected.mimeType, size: inspected.size, ...(duration !== undefined ? { duration } : {}) }] });
    createdMessageId = message._id; await message.populate('sender', 'name avatar');
    conversation.lastMessage = message._id; conversation.updatedAt = new Date(); await conversation.save();
    req.app.get('io').to(`conversation:${conversation._id}`).emit('message:new', message);
    res.status(201).json({ message });
  } catch (error) {
    if (createdMessageId) await Message.deleteOne({ _id: createdMessageId }).catch(() => {});
    if (storageKey) await storage.remove(storageKey).catch(() => {});
    next(error);
  }
};

exports.downloadAttachment = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.attachmentId)) return res.status(404).json({ message: 'Attachment not found' });
    const message = await Message.findById(req.params.id).select('+attachments.storageKey');
    if (!message) return res.status(404).json({ message: 'Attachment not found' });
    const authorized = await Conversation.exists({ _id: message.conversation, participants: req.user._id });
    if (!authorized) return res.status(403).json({ message: 'You do not have access to this attachment.' });
    const attachment = message.attachments.id(req.params.attachmentId);
    if (!attachment) return res.status(404).json({ message: 'Attachment not found' });
    const stream = await storage.open(attachment.storageKey);
    res.set({ 'Content-Type': attachment.mimeType, 'Content-Length': String(attachment.size), 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' });
    stream.on('error', (error) => { if (!res.headersSent) next(error); else res.destroy(error); }); stream.pipe(res);
  } catch (error) { if (error.code === 'ENOENT') return res.status(404).json({ message: 'Attachment file is unavailable.' }); next(error); }
};

exports.remove = async (req, res, next) => {
  try {
    const message = await Message.findById(req.params.id);
    if (!message) return res.status(404).json({ message: 'Message not found' });
    if (String(message.sender) !== String(req.user._id)) return res.status(403).json({ message: 'You can only delete your own messages' });
    await message.deleteOne();
    req.app.get('io').to(`conversation:${message.conversation}`).emit('message:deleted', { id: String(message._id), conversationId: String(message.conversation) });
    res.json({ success: true });
  } catch (error) { next(error); }
};

exports.react = async (req, res, next) => {
  try {
    const message = await Message.findById(req.params.id).populate('sender', 'name avatar');
    if (!message) return res.status(404).json({ message: 'Message not found' });
    const authorized = await Conversation.exists({ _id: message.conversation, participants: req.user._id });
    if (!authorized) return res.status(403).json({ message: 'Not a member of this conversation' });
    const emoji = String(req.body.emoji || '');
    if (!emoji || emoji.length > 12) return res.status(400).json({ message: 'Choose a valid emoji' });
    let reaction = message.reactions.find((item) => item.emoji === emoji);
    if (!reaction) message.reactions.push({ emoji, users: [req.user._id] });
    else {
      const index = reaction.users.findIndex((id) => String(id) === String(req.user._id));
      if (index >= 0) reaction.users.splice(index, 1); else reaction.users.push(req.user._id);
      if (!reaction.users.length) message.reactions = message.reactions.filter((item) => item.emoji !== emoji);
    }
    await message.save(); req.app.get('io').to(`conversation:${message.conversation}`).emit('message:reaction', message); res.json({ message });
  } catch (error) { next(error); }
};

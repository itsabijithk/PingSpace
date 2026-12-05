const mongoose = require('mongoose');
const AIConversation = require('../models/AIConversation');
const AIMessage = require('../models/AIMessage');
const { generateReply, AIServiceError } = require('../services/geminiService');

function conversationView(c) {
  return { _id: c._id, title: c.title, preview: c.preview, createdAt: c.createdAt, updatedAt: c.updatedAt };
}
function messageView(m) { return { _id: m._id, role: m.role, content: m.content, createdAt: m.createdAt }; }

exports.list = async (req, res, next) => {
  try {
    const conversations = await AIConversation.find({ owner: req.user._id }).select('title preview createdAt updatedAt').sort({ updatedAt: -1 }).limit(100).lean();
    res.json({ conversations });
  } catch (error) { next(error); }
};
exports.create = async (req, res, next) => {
  try { const c = await AIConversation.create({ owner: req.user._id }); res.status(201).json({ conversation: conversationView(c) }); }
  catch (error) { next(error); }
};
exports.messages = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    if (!mongoose.isValidObjectId(conversationId)) return res.status(400).json({ message: 'Invalid conversation id' });
    if (!await AIConversation.exists({ _id: conversationId, owner: req.user._id })) return res.status(404).json({ message: 'AI conversation not found' });
    const messages = await AIMessage.find({ conversation: conversationId, owner: req.user._id }).select('role content createdAt').sort({ createdAt: -1 }).limit(100).lean();
    res.json({ messages: messages.reverse() });
  } catch (error) { next(error); }
};
exports.send = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    if (!mongoose.isValidObjectId(conversationId)) return res.status(400).json({ message: 'Invalid conversation id' });
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text || text.length > 4000) return res.status(400).json({ message: 'Message must be 1 to 4000 characters' });
    const conversation = await AIConversation.findOne({ _id: conversationId, owner: req.user._id });
    if (!conversation) return res.status(404).json({ message: 'AI conversation not found' });
    const previous = await AIMessage.find({ conversation: conversation._id, owner: req.user._id }).select('role content').sort({ createdAt: -1 }).limit(20).lean();
    const history = previous.reverse().map(({ role, content }) => ({ role, content }));
    history.push({ role: 'user', content: text });
    let reply;
    try { reply = await generateReply(history); }
    catch (error) {
      if (error instanceof AIServiceError) return res.status(error.status).json({ message: error.message, code: error.code });
      throw error;
    }
    const now = new Date();
    const [userMessage, assistantMessage] = await AIMessage.create([
      { conversation: conversation._id, owner: req.user._id, role: 'user', content: text, createdAt: now },
      { conversation: conversation._id, owner: req.user._id, role: 'assistant', content: reply.text, createdAt: new Date(now.getTime() + 1) },
    ]);
    if (conversation.title === 'New chat') conversation.title = text.replace(/\s+/g, ' ').slice(0, 80);
    conversation.preview = reply.text.replace(/\s+/g, ' ').slice(0, 200);
    conversation.updatedAt = new Date();
    await conversation.save();
    res.status(201).json({ conversation: conversationView(conversation), userMessage: messageView(userMessage), assistantMessage: messageView(assistantMessage) });
  } catch (error) { next(error); }
};

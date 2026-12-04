const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const User = require('../models/User');

exports.list = async (req, res, next) => {
  try {
    const conversations = await Conversation.find({ participants: req.user._id }).populate('participants', 'name email avatar').populate({ path: 'lastMessage', populate: { path: 'sender', select: 'name' } }).sort({ updatedAt: -1 });
    for (const conversation of conversations) {
      const cleared = conversation.clearedFor?.find((record) => String(record.user) === String(req.user._id));
      if (cleared?.clearedAt && conversation.lastMessage?.createdAt <= cleared.clearedAt) conversation.lastMessage = null;
    }
    res.json({ conversations });
  } catch (error) { next(error); }
};

exports.create = async (req, res, next) => {
  try {
    let conversation;
    if (req.body.participantId) {
      const participantId = String(req.body.participantId);
      if (!mongoose.isValidObjectId(participantId)) return res.status(400).json({ message: 'Invalid participant id' });
      if (participantId === String(req.user._id)) return res.status(400).json({ message: 'You cannot start a conversation with yourself' });
      const blocked = await User.exists({ $or: [{ _id: req.user._id, blockedUsers: participantId }, { _id: participantId, blockedUsers: req.user._id }] });
      if (blocked) return res.status(403).json({ message: 'A direct conversation is unavailable because one of you has blocked the other.' });
      if (!await User.exists({ _id: participantId })) return res.status(404).json({ message: 'User not found' });
      conversation = await Conversation.findOne({ isGroup: false, participants: { $all: [req.user._id, participantId], $size: 2 } });
      if (!conversation) conversation = await Conversation.create({ participants: [req.user._id, participantId], createdBy: req.user._id });
    } else {
      const name = String(req.body.name || '').trim();
      const ids = Array.isArray(req.body.participantIds) ? [...new Set(req.body.participantIds.map(String))] : [];
      if (name.length < 2 || name.length > 60) return res.status(400).json({ message: 'Group name must be 2–60 characters' });
      if (ids.length < 1 || ids.length > 49) return res.status(400).json({ message: 'Choose between 1 and 49 people for the group' });
      if (ids.some((id) => !mongoose.isValidObjectId(id))) return res.status(400).json({ message: 'One or more people could not be selected' });
      if (ids.includes(String(req.user._id))) return res.status(400).json({ message: 'You are already included in the group' });
      const users = await User.find({ _id: { $in: ids } }).select('_id');
      if (users.length !== ids.length) return res.status(400).json({ message: 'One or more users could not be found' });
      conversation = await Conversation.create({ participants: [req.user._id, ...ids], isGroup: true, name, createdBy: req.user._id });
    }
    conversation = await conversation.populate('participants', 'name email avatar');
    res.status(201).json({ conversation });
  } catch (error) { next(error); }
};

exports.clearForMe = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.conversationId)) return res.status(400).json({ message: 'Invalid conversation id' });
    const conversation = await Conversation.findOne({ _id: req.params.conversationId, participants: req.user._id });
    if (!conversation) return res.status(404).json({ message: 'Conversation not found' });
    const clearedAt = new Date();
    const entry = conversation.clearedFor?.find((record) => String(record.user) === String(req.user._id));
    if (entry) entry.clearedAt = clearedAt;
    else conversation.clearedFor.push({ user: req.user._id, clearedAt });
    await conversation.save();
    res.json({ success: true, clearedAt });
  } catch (error) { next(error); }
};

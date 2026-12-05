const mongoose = require('mongoose');
const User = require('../models/User');
const PHONE_PATTERN = /^\+[1-9]\d{7,14}$/;
function normalizePhone(value) { return String(value || '').trim().replace(/[\s().-]/g, ''); }

exports.search = async (req, res, next) => {
  try {
    const query = String(req.query.search || '').trim();
    if (query.length < 2) return res.json({ users: [] });
    const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const users = await User.find({ _id: { $ne: req.user._id }, $nor: [{ _id: { $in: req.user.blockedUsers || [] } }, { blockedUsers: req.user._id }], $or: [{ name: regex }, { email: regex }] }).select('name email avatar bio').limit(20);
    res.json({ users });
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  try {
    const updates = {};
    if (req.body.name !== undefined) { const name = String(req.body.name).trim(); if (name.length < 2 || name.length > 40) return res.status(400).json({ message: 'Name must be 2–40 characters' }); updates.name = name; }
    if (req.body.phone !== undefined) {
      const phone = normalizePhone(req.body.phone);
      if (phone && !PHONE_PATTERN.test(phone)) return res.status(400).json({ message: 'Enter a valid international phone number, such as +919876543210' });
      if (phone && await User.exists({ phone, _id: { $ne: req.user._id } })) return res.status(409).json({ message: 'An account with this phone number already exists' });
      updates.phone = phone || undefined;
    }
    if (req.body.bio !== undefined) updates.bio = String(req.body.bio).slice(0, 160);
    if (req.body.avatar !== undefined) { const avatar = String(req.body.avatar).trim(); if (avatar && (!/^https:\/\//i.test(avatar) || avatar.length > 500)) return res.status(400).json({ message: 'Avatar must be a valid HTTPS URL' }); updates.avatar = avatar; }
    const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true, runValidators: true }); res.json({ user });
  } catch (error) { next(error); }
};

exports.block = async (req, res, next) => {
  try {
    const targetId = req.params.userId;
    if (!mongoose.isValidObjectId(targetId)) return res.status(400).json({ message: 'Invalid user id' });
    if (String(targetId) === String(req.user._id)) return res.status(400).json({ message: 'You cannot block your own account' });
    if (!await User.exists({ _id: targetId })) return res.status(404).json({ message: 'User not found' });
    await User.updateOne({ _id: req.user._id }, { $addToSet: { blockedUsers: targetId } });
    res.json({ blocked: true, userId: String(targetId) });
  } catch (error) { next(error); }
};

exports.unblock = async (req, res, next) => {
  try {
    const targetId = req.params.userId;
    if (!mongoose.isValidObjectId(targetId)) return res.status(400).json({ message: 'Invalid user id' });
    await User.updateOne({ _id: req.user._id }, { $pull: { blockedUsers: targetId } });
    res.json({ blocked: false, userId: String(targetId) });
  } catch (error) { next(error); }
};

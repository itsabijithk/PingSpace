const mongoose = require('mongoose');

const aiConversationSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, trim: true, maxlength: 80, default: 'New chat' },
  preview: { type: String, trim: true, maxlength: 200, default: '' },
}, { timestamps: true });

aiConversationSchema.index({ owner: 1, updatedAt: -1 });

module.exports = mongoose.model('AIConversation', aiConversationSchema);

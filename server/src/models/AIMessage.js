const mongoose = require('mongoose');

const aiMessageSchema = new mongoose.Schema({
  conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'AIConversation', required: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['user', 'assistant'], required: true },
  content: { type: String, required: true, trim: true, maxlength: 32000 },
}, { timestamps: true });

aiMessageSchema.index({ conversation: 1, createdAt: 1 });

module.exports = mongoose.model('AIMessage', aiMessageSchema);

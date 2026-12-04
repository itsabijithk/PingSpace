const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const protect = require('../middleware/auth');
const controller = require('../controllers/messageController');
const parseUpload = require('../middleware/upload');

const sendLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, keyGenerator: (req) => String(req.user._id), standardHeaders: true, legacyHeaders: false, handler: (req, res) => res.status(429).json({ message: 'You are sending messages too quickly. Please try again shortly.' }) });
const uploadLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 30, keyGenerator: (req) => String(req.user._id), standardHeaders: true, legacyHeaders: false, handler: (req, res) => res.status(429).json({ message: 'You have reached the hourly file upload limit. Please try again later.' }) });

router.use(protect);
router.get('/:conversationId', controller.list);
router.post('/', sendLimit, controller.create);
router.post('/:conversationId/attachments', uploadLimit, controller.authorizeUploadConversation, parseUpload, controller.upload);
router.get('/:id/attachments/:attachmentId', controller.downloadAttachment);
router.delete('/:id', controller.remove);
router.post('/:id/reactions', controller.react);
module.exports = router;

const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const protect = require('../middleware/auth');
const controller = require('../controllers/aiController');

const apiLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ message: 'Too many PingSpace AI requests. Please try again later.' }),
});

const messageLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ message: 'You have reached the PingSpace AI message limit. Please try again later.' }),
});

router.use(protect);
router.use(apiLimit);
router.get('/conversations', controller.list);
router.post('/conversations', controller.create);
router.get('/conversations/:conversationId/messages', controller.messages);
router.post('/conversations/:conversationId/messages', messageLimit, controller.send);

module.exports = router;

const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const { register, login, me } = require('../controllers/authController');
const protect = require('../middleware/auth');

const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many sign-in attempts. Wait a few minutes and try again.' } });
const registrationLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many accounts were created from this connection. Try again later.' } });
router.post('/register', registrationLimit, register);
router.post('/login', loginLimit, login);
router.get('/me', protect, me);
module.exports = router;

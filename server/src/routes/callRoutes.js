const crypto = require('crypto');
const router = require('express').Router();
const protect = require('../middleware/auth');

router.use(protect);
router.get('/ice-servers', (req, res) => {
  const stunUrls = (process.env.STUN_URLS || 'stun:stun.l.google.com:19302').split(',').map((value) => value.trim()).filter(Boolean);
  const turnUrls = (process.env.TURN_URLS || '').split(',').map((value) => value.trim()).filter(Boolean);
  const iceServers = stunUrls.length ? [{ urls: stunUrls }] : [];
  if (turnUrls.length) {
    const secret = process.env.TURN_SHARED_SECRET;
    if (!secret) return res.status(503).json({ message: 'TURN calling is not configured on this server.' });
    const ttl = Math.min(86400, Math.max(300, Number(process.env.TURN_CREDENTIAL_TTL_SECONDS) || 3600));
    const username = `${Math.floor(Date.now() / 1000) + ttl}:${req.user._id}`;
    const credential = crypto.createHmac('sha1', secret).update(username).digest('base64');
    iceServers.push({ urls: turnUrls, username, credential });
  }
  res.set('Cache-Control', 'no-store').json({ iceServers });
});

module.exports = router;

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;
const PHONE_PATTERN = /^\+[1-9]\d{7,14}$/;

function tokenFor(user) {
  return jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

function normalizePhone(value) {
  return String(value || '').trim().replace(/[\s().-]/g, '');
}

exports.register = async (req, res, next) => {
  try {
    let { name, email, password } = req.body;
    const rawPhone = String(req.body.phone || '').trim();
    name = String(name || '').trim();
    email = String(email || '').trim().toLowerCase();
    const phone = rawPhone ? normalizePhone(rawPhone) : undefined;

    if (!name || !email || !password) return res.status(400).json({ message: 'Name, email and password are required' });
    if (name.length < 2 || name.length > 40) return res.status(400).json({ message: 'Name must be 2–40 characters' });
    if (!EMAIL_PATTERN.test(email)) return res.status(400).json({ message: 'Enter a valid email address' });
    if (phone && !PHONE_PATTERN.test(phone)) return res.status(400).json({ message: 'Enter a valid international phone number, such as +919876543210' });
    if (String(password).length < 8 || String(password).length > 72) return res.status(400).json({ message: 'Password must be 8–72 characters' });
    if (await User.exists({ email })) return res.status(409).json({ message: 'An account with this email already exists' });
    if (phone && await User.exists({ phone })) return res.status(409).json({ message: 'An account with this phone number already exists' });

    const hash = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email, ...(phone ? { phone } : {}), password: hash });
    res.status(201).json({ token: tokenFor(user), user });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: error.keyPattern?.phone ? 'An account with this phone number already exists' : 'Email already registered' });
    next(error);
  }
};

exports.login = async (req, res, next) => {
  try {
    const identifier = String(req.body.identifier ?? req.body.email ?? '').trim();
    const password = String(req.body.password || '');
    const isEmail = EMAIL_PATTERN.test(identifier);
    const phone = normalizePhone(identifier);
    if (!password || (!isEmail && !PHONE_PATTERN.test(phone))) {
      return res.status(400).json({ message: 'Enter a valid email address or international phone number and password' });
    }
    const user = await User.findOne(isEmail ? { email: identifier.toLowerCase() } : { phone }).select('+password');
    if (!user || !await bcrypt.compare(password, user.password)) return res.status(401).json({ message: 'Email/phone number or password is incorrect' });
    res.json({ token: tokenFor(user), user });
  } catch (error) { next(error); }
};

exports.me = async (req, res) => res.json({ user: req.user });

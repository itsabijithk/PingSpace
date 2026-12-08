const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'authentication-test-secret';
const User = require('../src/models/User');
const realExists = User.exists; const realCreate = User.create; const realFindOne = User.findOne; const realFindById = User.findById;
const userId = '64b000000000000000000001';
let savedUser;
let server; let baseUrl;

test.before(async () => {
  User.exists = async (query) => savedUser && ((query.email && savedUser.email === query.email) || (query.phone && savedUser.phone === query.phone)) ? { _id: userId } : null;
  User.create = async ({ name, email, phone, password }) => {
    savedUser = { _id: userId, name, email, phone, password, toJSON() { return { _id: this._id, name: this.name, email: this.email, phone: this.phone }; } };
    return savedUser;
  };
  User.findOne = (query) => ({ select: async () => savedUser && ((query.email && savedUser.email === query.email) || (query.phone && savedUser.phone === query.phone)) ? savedUser : null });
  User.findById = async (id) => String(id) === userId ? savedUser : null;
  const app = express(); app.use(express.json()); app.use('/api/auth', require('../src/routes/authRoutes'));
  app.get('/api/protected', require('../src/middleware/auth'), (req, res) => res.json({ user: req.user.toJSON() }));
  server = http.createServer(app); await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)); baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  User.exists = realExists; User.create = realCreate; User.findOne = realFindOne; User.findById = realFindById;
});

test('registration hashes the password and returns a signed session without password data', async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Test User', email: 'test@example.test', phone: '+919876543210', password: 'safe-test-password' }) });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(await bcrypt.compare('safe-test-password', savedUser.password), true);
  assert.equal(Object.hasOwn(body.user, 'password'), false);
  assert.equal(jwt.verify(body.token, process.env.JWT_SECRET).id, userId);
});

test('registration rejects invalid or duplicate emails and supports check-email', async () => {
  const requestRegistration = (payload) => fetch(`${baseUrl}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  for (const badEmail of ['not-an-email', 'user@localhost', 'user@@example.test', 'user@example..test', 'user@example.c', '.user@example.test']) {
    const invalid = await requestRegistration({ name: 'Other User', email: badEmail, password: 'safe-test-password' });
    assert.equal(invalid.status, 400, `Expected 400 for ${badEmail}`);
    const check = await (await fetch(`${baseUrl}/api/auth/check-email?email=${encodeURIComponent(badEmail)}`)).json();
    assert.equal(check.valid, false);
    assert.equal(check.available, false);
  }
  const duplicate = await requestRegistration({ name: 'Other User', email: 'TEST@example.test', password: 'safe-test-password' });
  assert.equal(duplicate.status, 409);
  const takenCheck = await (await fetch(`${baseUrl}/api/auth/check-email?email=${encodeURIComponent('TEST@example.test')}`)).json();
  assert.equal(takenCheck.valid, true);
  assert.equal(takenCheck.available, false);
  const freeCheck = await (await fetch(`${baseUrl}/api/auth/check-email?email=${encodeURIComponent('fresh@example.test')}`)).json();
  assert.equal(freeCheck.valid, true);
  assert.equal(freeCheck.available, true);
});

test('registration rejects invalid or duplicate phone numbers', async () => {
  const requestRegistration = (payload) => fetch(`${baseUrl}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const duplicate = await requestRegistration({ name: 'Other User', email: 'other@example.test', phone: '+919876543210', password: 'safe-test-password' });
  assert.equal(duplicate.status, 409);
  const invalid = await requestRegistration({ name: 'Other User', email: 'other@example.test', phone: '9876543210', password: 'safe-test-password' });
  assert.equal(invalid.status, 400);
});

test('login accepts the right password and rejects the wrong password', async () => {
  const login = (identifier, password) => fetch(`${baseUrl}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier, password }) });
  const emailSuccess = await login('TEST@example.test', 'safe-test-password'); assert.equal(emailSuccess.status, 200); assert.ok((await emailSuccess.json()).token);
  const phoneSuccess = await login('+91 98765-43210', 'safe-test-password'); assert.equal(phoneSuccess.status, 200); assert.ok((await phoneSuccess.json()).token);
  const failure = await login('test@example.test', 'wrong-password'); assert.equal(failure.status, 401);
  const invalidPhone = await login('9876543210', 'safe-test-password'); assert.equal(invalidPhone.status, 400);
});

test('protected routes reject missing sessions and accept valid sessions', async () => {
  const denied = await fetch(`${baseUrl}/api/protected`); assert.equal(denied.status, 401);
  const token = jwt.sign({ id: userId }, process.env.JWT_SECRET);
  const accepted = await fetch(`${baseUrl}/api/protected`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(accepted.status, 200); assert.equal((await accepted.json()).user.email, 'test@example.test');
});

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
  User.exists = async ({ email }) => savedUser?.email === email ? { _id: userId } : null;
  User.create = async ({ name, email, password }) => {
    savedUser = { _id: userId, name, email, password, toJSON() { return { _id: this._id, name: this.name, email: this.email }; } };
    return savedUser;
  };
  User.findOne = (query) => ({ select: async () => savedUser?.email === query.email ? savedUser : null });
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
  const response = await fetch(`${baseUrl}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Test User', email: 'test@example.test', password: 'safe-test-password' }) });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(await bcrypt.compare('safe-test-password', savedUser.password), true);
  assert.equal(Object.hasOwn(body.user, 'password'), false);
  assert.equal(jwt.verify(body.token, process.env.JWT_SECRET).id, userId);
});

test('login accepts the right password and rejects the wrong password', async () => {
  const login = (password) => fetch(`${baseUrl}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'test@example.test', password }) });
  const success = await login('safe-test-password'); assert.equal(success.status, 200); assert.ok((await success.json()).token);
  const failure = await login('wrong-password'); assert.equal(failure.status, 401);
});

test('protected routes reject missing sessions and accept valid sessions', async () => {
  const denied = await fetch(`${baseUrl}/api/protected`); assert.equal(denied.status, 401);
  const token = jwt.sign({ id: userId }, process.env.JWT_SECRET);
  const accepted = await fetch(`${baseUrl}/api/protected`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(accepted.status, 200); assert.equal((await accepted.json()).user.email, 'test@example.test');
});

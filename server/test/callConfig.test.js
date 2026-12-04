const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../src/models/User');

process.env.JWT_SECRET = 'call-config-test-secret';
const userId = '64b000000000000000000002';
const realFindById = User.findById;
const envSnapshot = {};
let server; let baseUrl;

test.before(async () => {
  for (const name of ['STUN_URLS','TURN_URLS','TURN_SHARED_SECRET','TURN_CREDENTIAL_TTL_SECONDS']) envSnapshot[name] = process.env[name];
  User.findById = async (id) => String(id) === userId ? { _id: userId } : null;
  const app = express(); app.use('/api/calls', require('../src/routes/callRoutes'));
  server = http.createServer(app); await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)); baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve)); User.findById = realFindById;
  for (const [name, value] of Object.entries(envSnapshot)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
});

test('authenticated ICE configuration uses ephemeral TURN credentials derived server-side', async () => {
  const secret = 'test-only-turn-shared-secret'; process.env.STUN_URLS = 'stun:test.invalid:3478'; process.env.TURN_URLS = 'turn:test.invalid:3478?transport=udp'; process.env.TURN_SHARED_SECRET = secret; process.env.TURN_CREDENTIAL_TTL_SECONDS = '3600';
  const token = jwt.sign({ id: userId }, process.env.JWT_SECRET);
  const response = await fetch(`${baseUrl}/api/calls/ice-servers`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json(); assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(body.iceServers[0].urls[0], 'stun:test.invalid:3478');
  const turn = body.iceServers[1]; assert.equal(turn.urls[0], 'turn:test.invalid:3478?transport=udp');
  assert.match(turn.username, /^\d+:64b000000000000000000002$/);
  assert.equal(turn.credential, crypto.createHmac('sha1', secret).update(turn.username).digest('base64'));
  assert.equal(JSON.stringify(body).includes(secret), false);
});

test('ICE configuration requires authentication', async () => {
  const response = await fetch(`${baseUrl}/api/calls/ice-servers`); assert.equal(response.status, 401);
});

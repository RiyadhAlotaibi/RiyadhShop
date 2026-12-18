/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, CUSTOMER } from './helpers.js';

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await srv.close(); });

test('sign up creates a session and stores a hashed password', async () => {
  const c = srv.client();
  const r = await c.post('/auth/register', { name: 'Test User', email: 'Test@Example.com', password: 'secret-pass-1' });
  assert.equal(r.status, 201);
  assert.equal(r.body.user.email, 'test@example.com');
  assert.equal(r.body.user.role, 'customer');
  assert.equal(r.body.user.password_hash, undefined);

  const me = await c.get('/auth/me');
  assert.equal(me.body.user.name, 'Test User');

  const row = srv.db.get('SELECT password_hash FROM users WHERE email = ?', ['test@example.com']);
  assert.match(row.password_hash, /^pbkdf2\$\d+\$/);
  assert.ok(!row.password_hash.includes('secret-pass-1'));
});

test('sign up rejects duplicates, bad emails and short passwords', async () => {
  const c = srv.client();
  assert.equal((await c.post('/auth/register', { name: 'Dup', email: CUSTOMER.email, password: 'longenough' })).status, 409);
  assert.equal((await c.post('/auth/register', { name: 'Bad', email: 'not-an-email', password: 'longenough' })).body.error, 'invalid_email');
  assert.equal((await c.post('/auth/register', { name: 'Short', email: 'short@example.com', password: '123' })).body.error, 'weak_password');
});

test('login works with the right password only, and logout ends the session', async () => {
  const c = srv.client();
  assert.equal((await c.post('/auth/login', { email: CUSTOMER.email, password: 'wrong-password' })).status, 401);
  const ok = await c.post('/auth/login', CUSTOMER);
  assert.equal(ok.status, 200);
  assert.equal((await c.get('/auth/me')).body.user.email, CUSTOMER.email);
  await c.post('/auth/logout');
  assert.equal((await c.get('/auth/me')).body.user, null);
});

test('state-changing requests must be JSON (CSRF guard)', async () => {
  const c = srv.client();
  const res = await c.raw('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'email=a&password=b' });
  assert.equal(res.status, 415);
});

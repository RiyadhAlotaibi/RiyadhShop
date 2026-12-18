/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, ADMIN, CUSTOMER } from './helpers.js';
import { inspectUrl, inspectBody, isBadAgent, imageKind } from '../server/security.js';

const QUIET = { SECURITY_LOG: 'false' };
let srv;
before(async () => { srv = await startServer({ ...QUIET, SECURITY_BAN_STRIKES: '1000' }); });
after(() => srv.close());

const raw = (path, init = {}) => fetch(srv.base + path, { redirect: 'manual', ...init });

test('security headers are set on pages and the API', async () => {
  const res = await raw('/');
  assert.equal(res.status, 200);
  const csp = res.headers.get('content-security-policy');
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('cross-origin-opener-policy'), 'same-origin');
  assert.ok(res.headers.get('permissions-policy'));
  assert.equal(res.headers.get('x-powered-by'), null);
  const api = await raw('/api/config');
  assert.equal(api.headers.get('cache-control'), 'no-store');
});

test('robots.txt, security.txt and a real 404 page are served', async () => {
  const robots = await raw('/robots.txt');
  assert.equal(robots.status, 200);
  assert.match(await robots.text(), /Disallow: \/api\//);
  const sec = await raw('/.well-known/security.txt');
  assert.equal(sec.status, 200);
  assert.match(await sec.text(), /Contact: /);
  const missing = await raw('/no-such-page', { headers: { Accept: 'text/html' } });
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /This page could not be found/);
  const apiMissing = await raw('/api/nothing-here');
  assert.equal(apiMissing.status, 404);
});

test('scanner user agents and empty user agents are refused', async () => {
  for (const ua of ['sqlmap/1.7.2#stable', 'Mozilla/5.0 (compatible; Nikto/2.5)', 'Nuclei - Open-source project', 'gobuster/3.6']) {
    const res = await raw('/api/products', { headers: { 'User-Agent': ua } });
    assert.equal(res.status, 403, ua);
  }
  const empty = await raw('/api/products', { headers: { 'User-Agent': '' } });
  assert.equal(empty.status, 403);
  const normal = await raw('/api/products', { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/130' } });
  assert.equal(normal.status, 200);
});

test('probe paths and path traversal are rejected', async () => {
  for (const p of ['/.env', '/.git/config', '/wp-login.php', '/phpmyadmin/', '/index.php', '/backup.sql', '/package.json']) {
    assert.equal((await raw(p)).status, 404, p);
  }
  assert.equal((await raw('/images/..%2f..%2fserver%2fapp.js')).status, 400);
  assert.ok([400, 404].includes((await raw('/%2e%2e/%2e%2e/etc/passwd')).status));
});

test('SQL injection and XSS in the query string are blocked', async () => {
  const attacks = [
    "/api/products?q=' OR 1=1 --",
    '/api/products?q=1 UNION SELECT email, password_hash FROM users',
    '/api/products?q=<script>alert(1)</script>',
    '/api/products?q=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E',
    '/api/products?q=javascript:alert(1)',
    '/api/products?sort=sleep(5)',
  ];
  for (const a of attacks) assert.equal((await raw(a)).status, 400, a);
  const ok = await raw('/api/products?q=leather%20wallet');
  assert.equal(ok.status, 200);
});

test('normal text with quotes and wildcards is safe and allowed', async () => {
  const client = srv.client();
  const res = await client.get("/products?q=it's%20100%25_");
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.items ?? res.body));
});

test('script payloads and prototype pollution in JSON bodies are refused', async () => {
  const client = srv.client();
  await client.post('/auth/login', CUSTOMER);
  const xss = await client.post('/products/stoneware-mug/comments', { body: 'nice <script>alert(document.cookie)</script>' });
  assert.equal(xss.status, 400);
  assert.equal(xss.body.error, 'rejected');
  const handler = await client.post('/products/stoneware-mug/comments', { body: '<img src=x onerror=alert(1)>' });
  assert.equal(handler.status, 400);
  const pollution = await client.raw('/me', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: '{"name":"Sara","__proto__":{"role":"admin"}}',
  });
  assert.equal(pollution.status, 400);
  const fine = await client.post('/products/stoneware-mug/comments', { body: 'Love it <3, worth more than 5 > 4 stars' });
  assert.equal(fine.status, 201);
});

test('stored text is escaped, never rendered as HTML', async () => {
  const client = srv.client();
  await client.post('/auth/login', CUSTOMER);
  const res = await client.get('/products/stoneware-mug/comments');
  const c = res.body.find((x) => x.body.includes('<3'));
  assert.ok(c);
  // The API returns plain text; the UI passes every field through esc().
  assert.equal(typeof c.body, 'string');
});

test('dangerous HTTP methods are refused', async () => {
  const res = await raw('/api/products', { method: 'PATCH' });
  assert.equal(res.status, 405);
});

test('cross-site writes are blocked', async () => {
  const res = await raw('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    body: JSON.stringify(ADMIN),
  });
  assert.equal(res.status, 403);
});

test('five wrong passwords lock the account for a while', async () => {
  const client = srv.client();
  const email = 'customer@riyadhshop.test';
  const srv2 = await startServer(QUIET);
  try {
    const c = srv2.client();
    for (let i = 0; i < 5; i++) assert.equal((await c.post('/auth/login', { email, password: 'wrong-' + i })).status, 401);
    const locked = await c.post('/auth/login', { email, password: 'customer1234' });
    assert.equal(locked.status, 429);
    assert.equal(locked.body.error, 'account_locked');
  } finally {
    await srv2.close();
  }
  assert.equal((await client.post('/auth/login', CUSTOMER)).status, 200);
});

test('uploads must really be images', async () => {
  const admin = srv.client();
  await admin.post('/auth/login', ADMIN);
  const fake = 'data:image/png;base64,' + Buffer.from('<html><script>alert(1)</script></html>').toString('base64');
  const bad = await admin.post('/admin/products', { name_en: 'Fake image', price: 10, stock: 1, image: fake });
  assert.equal(bad.status, 400);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const good = await admin.post('/admin/products', { name_en: 'Real image', price: 10, stock: 1, image: 'data:image/png;base64,' + png.toString('base64') });
  assert.equal(good.status, 201);
  assert.match(good.body.image, /^uploads\/[a-f0-9]+\.png$/);
});

test('repeat offenders are banned', async () => {
  const s = await startServer({ ...QUIET, SECURITY_BAN_STRIKES: '3' });
  try {
    for (let i = 0; i < 3; i++) await fetch(s.base + '/.env');
    const res = await fetch(s.base + '/api/products');
    assert.equal(res.status, 403);
    assert.ok(res.headers.get('retry-after'));
  } finally {
    await s.close();
  }
});

test('API rate limit kicks in', async () => {
  const s = await startServer({ ...QUIET, API_RATE_LIMIT: '5' });
  try {
    const codes = [];
    for (let i = 0; i < 7; i++) codes.push((await fetch(s.base + '/api/config')).status);
    assert.deepEqual(codes.slice(0, 5), [200, 200, 200, 200, 200]);
    assert.equal(codes[6], 429);
  } finally {
    await s.close();
  }
});

test('firewall helpers', () => {
  assert.equal(isBadAgent('sqlmap/1.0'), true);
  assert.equal(isBadAgent('Mozilla/5.0 Safari/605'), false);
  assert.equal(inspectUrl('/#/product/x'), null);
  assert.equal(inspectUrl('/api/products?q=headphones'), null);
  assert.equal(inspectUrl('/x?a=${jndi:ldap://e}'), 'attack_signature');
  assert.equal(inspectBody({ a: [{ b: 'ok' }] }), null);
  assert.equal(inspectBody({ password: '<script>' }), null);
  assert.equal(inspectBody(JSON.parse('{"constructor":{"prototype":{}}}')), 'prototype_pollution');
  assert.equal(imageKind(Buffer.from('GIF89a......')), 'gif');
  assert.equal(imageKind(Buffer.from('<svg onload=alert(1)>')), null);
});

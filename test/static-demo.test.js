/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// The GitHub Pages demo runs the shared API on sql.js. This runs that exact
// stack in Node to make sure the in-browser store works end to end.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import initSqlJs from 'sql.js';
import { createApi } from '../shared/api.js';
import { seedDatabase } from '../shared/seed.js';
import { sqlJsAdapter } from '../shared/sqljs-adapter.js';

test('static demo: seed, sign in, order, pay, review and admin on sql.js', async () => {
  const SQL = await initSqlJs();
  const raw = new SQL.Database();
  raw.exec('PRAGMA foreign_keys = ON');
  const db = sqlJsAdapter(raw);
  await seedDatabase(db);
  const api = createApi({ db, env: { mode: 'static' } });
  let token = null;
  const call = async (method, path, body) => {
    const out = await api.handle({ method, path, body, token });
    if (out.setToken !== undefined) token = out.setToken;
    return out;
  };

  assert.equal((await call('GET', '/products')).body.length, 26);
  assert.equal((await call('POST', '/auth/login', { email: 'customer@riyadhshop.test', password: 'customer1234' })).status, 200);
  const order = await call('POST', '/orders', {
    items: [{ slug: 'porcelain-teapot', qty: 1 }],
    shipping: { name: 'Sara', phone: '0500000000', city: 'Jeddah', address: 'Tahlia Street 5' },
  });
  assert.equal(order.status, 201);
  const paid = await call('POST', `/orders/${order.body.id}/pay-demo`, { cardNumber: '4242424242424242', expiry: '12/30', cvc: '123' });
  assert.equal(paid.body.status, 'paid');
  const review = await call('POST', '/products/porcelain-teapot/reviews', { rating: 5, body: 'Pours perfectly.' });
  assert.equal(review.body.verified, true);
  assert.equal((await call('GET', '/admin/stats')).status, 403);

  await call('POST', '/auth/logout');
  await call('POST', '/auth/login', { email: 'admin@riyadhshop.test', password: 'admin1234' });
  const stats = await call('GET', '/admin/stats');
  assert.equal(stats.status, 200);
  assert.ok(stats.body.revenue_cents > 0);

  // The database survives an export and re-import, which is how IndexedDB keeps it.
  const copy = sqlJsAdapter(new SQL.Database(raw.export()));
  assert.equal(copy.get('SELECT status FROM orders WHERE id = ?', [order.body.id]).status, 'paid');
});

/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, CUSTOMER } from './helpers.js';
import { luhnValid } from '../shared/api.js';

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await srv.close(); });

const shipping = { name: 'Sara Alharbi', phone: '+966500000000', city: 'Riyadh', address: 'King Fahd Road 12' };

test('guests cannot place orders', async () => {
  const r = await srv.client().post('/orders', { items: [{ slug: 'stoneware-mug', qty: 1 }], shipping });
  assert.equal(r.status, 401);
});

test('an order uses database prices, reduces stock and is paid with the demo card', async () => {
  const c = srv.client();
  await c.post('/auth/login', CUSTOMER);
  const before = srv.db.get('SELECT stock, price_cents FROM products WHERE slug = ?', ['stoneware-mug']);

  // The client sends a fake price; the server must ignore it.
  const r = await c.post('/orders', { items: [{ slug: 'stoneware-mug', qty: 2, price_cents: 1 }], shipping });
  assert.equal(r.status, 201);
  assert.equal(r.body.status, 'pending');
  assert.equal(r.body.subtotal_cents, before.price_cents * 2);
  assert.equal(r.body.shipping_cents, 2500);
  assert.equal(r.body.total_cents, before.price_cents * 2 + 2500);
  assert.equal(srv.db.get('SELECT stock FROM products WHERE slug = ?', ['stoneware-mug']).stock, before.stock - 2);

  const declined = await c.post(`/orders/${r.body.id}/pay-demo`, { cardNumber: '4000 0000 0000 0002', expiry: '12/30', cvc: '123' });
  assert.equal(declined.status, 402);
  const bad = await c.post(`/orders/${r.body.id}/pay-demo`, { cardNumber: '1234 5678 9012 3456', expiry: '12/30', cvc: '123' });
  assert.equal(bad.body.error, 'invalid_card');

  const paid = await c.post(`/orders/${r.body.id}/pay-demo`, { cardNumber: '4242 4242 4242 4242', expiry: '12/30', cvc: '123' });
  assert.equal(paid.status, 200);
  assert.equal(paid.body.status, 'paid');
  assert.match(paid.body.payment_ref, /^DEMO-/);

  const again = await c.post(`/orders/${r.body.id}/pay-demo`, { cardNumber: '4242 4242 4242 4242', expiry: '12/30', cvc: '123' });
  assert.equal(again.status, 409);
});

test('free shipping applies above the threshold and stock limits are enforced', async () => {
  const c = srv.client();
  await c.post('/auth/login', CUSTOMER);
  const big = await c.post('/orders', { items: [{ slug: 'home-espresso-machine', qty: 1 }], shipping });
  assert.equal(big.body.shipping_cents, 0);

  const stock = srv.db.get('SELECT stock FROM products WHERE slug = ?', ['weekender-duffel']).stock;
  const tooMany = await c.post('/orders', { items: [{ slug: 'weekender-duffel', qty: stock + 1 }], shipping });
  assert.equal(tooMany.status, 409);
  assert.equal(tooMany.body.error, 'out_of_stock');
});

test('cancelling an unpaid order puts the stock back', async () => {
  const c = srv.client();
  await c.post('/auth/login', CUSTOMER);
  const start = srv.db.get('SELECT stock FROM products WHERE slug = ?', ['market-canvas-tote']).stock;
  const o = await c.post('/orders', { items: [{ slug: 'market-canvas-tote', qty: 3 }], shipping });
  assert.equal(srv.db.get('SELECT stock FROM products WHERE slug = ?', ['market-canvas-tote']).stock, start - 3);
  const cancelled = await c.post(`/orders/${o.body.id}/cancel`);
  assert.equal(cancelled.body.status, 'cancelled');
  assert.equal(srv.db.get('SELECT stock FROM products WHERE slug = ?', ['market-canvas-tote']).stock, start);
});

test('customers cannot see other customers orders', async () => {
  const a = srv.client();
  await a.post('/auth/login', CUSTOMER);
  const o = await a.post('/orders', { items: [{ slug: 'stoneware-mug', qty: 1 }], shipping });
  const b = srv.client();
  await b.post('/auth/register', { name: 'Other', email: 'other@example.com', password: 'other-pass-1' });
  assert.equal((await b.get(`/orders/${o.body.id}`)).status, 404);
});

test('luhn check', () => {
  assert.ok(luhnValid('4242424242424242'));
  assert.ok(!luhnValid('4242424242424241'));
});

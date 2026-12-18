/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, ADMIN, CUSTOMER } from './helpers.js';

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await srv.close(); });

test('admin routes reject guests and customers', async () => {
  const guest = srv.client();
  assert.equal((await guest.get('/admin/stats')).status, 401);
  const customer = srv.client();
  await customer.post('/auth/login', CUSTOMER);
  for (const url of ['/admin/stats', '/admin/products', '/admin/orders', '/admin/users', '/admin/reviews']) {
    assert.equal((await customer.get(url)).status, 403, url);
  }
  assert.equal((await customer.post('/admin/products', { name_en: 'Hack', price: 1 })).status, 403);
});

test('admin can create, edit and delete a product', async () => {
  const c = srv.client();
  await c.post('/auth/login', ADMIN);
  const cat = (await c.get('/admin/categories')).body[0];
  const created = await c.post('/admin/products', { name_en: 'Desk Organiser', name_ar: 'منظم المكتب', price: '149.50', stock: 12, category_id: cat.id, image: 'images/products/stoneware-mug.jpg' });
  assert.equal(created.status, 201);
  assert.equal(created.body.slug, 'desk-organiser');
  assert.equal(created.body.price_cents, 14950);

  const edited = await c.put(`/admin/products/${created.body.id}`, { price: 129, stock: 3, featured: true });
  assert.equal(edited.body.price_cents, 12900);
  assert.equal(edited.body.featured, true);
  assert.equal((await srv.client().get('/products/desk-organiser')).body.stock, 3);

  assert.equal((await c.del(`/admin/products/${created.body.id}`)).status, 200);
  assert.equal((await srv.client().get('/products/desk-organiser')).status, 404);
});

test('uploaded images are written to disk', async () => {
  const c = srv.client();
  await c.post('/auth/login', ADMIN);
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const r = await c.post('/admin/products', { name_en: 'Upload Test', price: 10, stock: 1, image: png });
  assert.match(r.body.image, /^uploads\/[a-f0-9]+\.png$/);
  const file = await fetch(`${srv.base}/${r.body.image}`);
  assert.equal(file.status, 200);
});

test('admin can move an order through its statuses and sees it on the dashboard', async () => {
  const customer = srv.client();
  await customer.post('/auth/login', CUSTOMER);
  const o = await customer.post('/orders', { items: [{ slug: 'linen-throw-pillow', qty: 1 }], shipping: { name: 'Sara', phone: '0500000000', city: 'Riyadh', address: 'Olaya Street 1' } });
  const admin = srv.client();
  await admin.post('/auth/login', ADMIN);
  const before = (await admin.get('/admin/stats')).body;
  const shipped = await admin.put(`/admin/orders/${o.body.id}`, { status: 'shipped' });
  assert.equal(shipped.body.status, 'shipped');
  const after = (await admin.get('/admin/stats')).body;
  assert.equal(after.revenue_cents, before.revenue_cents + o.body.total_cents);
  assert.equal((await admin.put(`/admin/orders/${o.body.id}`, { status: 'lost' })).status, 400);
});

test('admins cannot demote themselves, reviews can be hidden', async () => {
  const c = srv.client();
  const { body } = await c.post('/auth/login', ADMIN);
  assert.equal((await c.put(`/admin/users/${body.user.id}`, { role: 'customer' })).body.error, 'cannot_demote_self');
  const review = (await c.get('/admin/reviews')).body[0];
  await c.put(`/admin/reviews/${review.id}`, { hidden: true });
  const visible = (await srv.client().get(`/products/${review.product_slug}/reviews`)).body;
  assert.ok(!visible.some((r) => r.id === review.id));
});

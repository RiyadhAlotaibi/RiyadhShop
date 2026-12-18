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

test('catalogue search, filters and the top 10 reviews', async () => {
  const c = srv.client();
  const all = (await c.get('/products')).body;
  assert.ok(all.length >= 20);
  const audio = (await c.get('/products?category=audio')).body;
  assert.ok(audio.length > 0 && audio.every((p) => p.category_slug === 'audio'));
  assert.ok((await c.get('/products?q=espresso')).body.some((p) => p.slug === 'home-espresso-machine'));
  const top = (await c.get('/reviews/top')).body;
  assert.equal(top.length, 10);
  for (let i = 1; i < top.length; i++) assert.ok(top[i - 1].like_count >= top[i].like_count);
});

test('likes toggle on products and reviews, one review per customer', async () => {
  const c = srv.client();
  await c.post('/auth/login', CUSTOMER);
  const first = await c.post('/products/orb-portable-speaker/like');
  const second = await c.post('/products/orb-portable-speaker/like');
  assert.equal(first.body.liked, !second.body.liked);

  const r1 = await c.post('/products/orb-portable-speaker/reviews', { rating: 4, title: 'Nice', body: 'Good sound for its size.' });
  assert.ok([200, 201].includes(r1.status));
  const r2 = await c.post('/products/orb-portable-speaker/reviews', { rating: 5, title: 'Even better', body: 'Grew on me.' });
  assert.equal(r2.status, 200);
  assert.equal(r2.body.id, r1.body.id);
  assert.equal((await c.post('/products/orb-portable-speaker/reviews', { rating: 9, body: 'nope' })).status, 400);

  const liked = await c.post(`/reviews/${r2.body.id}/like`);
  assert.equal(liked.body.liked, true);
  const comment = await c.post('/products/orb-portable-speaker/comments', { body: 'Is it waterproof?' });
  assert.equal(comment.status, 201);
  const comments = (await srv.client().get('/products/orb-portable-speaker/comments')).body;
  assert.ok(comments.some((m) => m.body === 'Is it waterproof?'));
});

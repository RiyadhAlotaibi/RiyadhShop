/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// Fills an empty database with the demo catalogue, accounts, reviews, likes,
// comments and a month of orders so the dashboard has something to show.

import { SCHEMA } from './schema.js';
import { hashPassword } from './crypto.js';
import { categories, products, demoCustomers, reviewTexts, commentTexts, DEMO_ADMIN, DEMO_CUSTOMER } from './seed-data.js';

// Small deterministic PRNG so every fresh install looks the same.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sqlDate = (msAgo) => new Date(Date.now() - msAgo).toISOString().slice(0, 19).replace('T', ' ');

export function applySchema(db) {
  db.exec(SCHEMA);
}

export function isSeeded(db) {
  return db.get('SELECT COUNT(*) AS n FROM products').n > 0;
}

export async function seedDatabase(db) {
  applySchema(db);
  const adminHash = await hashPassword(DEMO_ADMIN.password);
  const customerHash = await hashPassword(DEMO_CUSTOMER.password);
  const rand = rng(2026);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  db.tx(() => {
    db.run('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)',
      [DEMO_ADMIN.name, DEMO_ADMIN.email, adminHash, 'admin', sqlDate(60 * 864e5)]);

    const customerIds = demoCustomers.map((c, i) => db.run(
      'INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)',
      // Only the documented demo customer can sign in; the others are seed authors.
      [c.name, c.email, c.email === DEMO_CUSTOMER.email ? customerHash : '!', sqlDate((50 - i * 3) * 864e5)],
    ).lastInsertRowid);

    const catIds = {};
    categories.forEach((c, i) => {
      catIds[c.slug] = db.run('INSERT INTO categories (slug, name_en, name_ar, sort) VALUES (?, ?, ?, ?)',
        [c.slug, c.name_en, c.name_ar, i + 1]).lastInsertRowid;
    });

    const productIds = products.map((p, i) => db.run(`INSERT INTO products
        (slug, category_id, name_en, name_ar, desc_en, desc_ar, price_cents, compare_cents, stock, image, featured, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [p.slug, catIds[p.category], p.name_en, p.name_ar, p.desc_en, p.desc_ar, p.price * 100,
      p.compare ? p.compare * 100 : null, p.stock, `images/products/${p.slug}.jpg`, p.featured ? 1 : 0,
      sqlDate((products.length - i) * 864e5)]).lastInsertRowid);

    // Orders over the last 30 days. Each order gives its buyer a verified review.
    const statuses = ['delivered', 'delivered', 'delivered', 'shipped', 'paid', 'paid', 'pending'];
    const purchases = [];
    for (let n = 0; n < 46; n++) {
      const uid = pick(customerIds);
      const ago = Math.floor(rand() * 29 * 864e5) + 3600e3;
      const lines = new Map();
      const count = 1 + Math.floor(rand() * 3);
      for (let k = 0; k < count; k++) {
        const idx = Math.floor(rand() * products.length);
        lines.set(idx, (lines.get(idx) || 0) + 1);
      }
      let subtotal = 0;
      for (const [idx, qty] of lines) subtotal += products[idx].price * 100 * qty;
      const shipping = subtotal >= 30000 ? 0 : 2500;
      const status = pick(statuses);
      const paid = status !== 'pending';
      const orderId = db.run(`INSERT INTO orders (user_id, status, subtotal_cents, shipping_cents, total_cents, payment_method,
          payment_ref, ship_name, ship_phone, ship_city, ship_address, created_at, paid_at)
          VALUES (?, ?, ?, ?, ?, 'demo', ?, ?, ?, ?, ?, ?, ?)`,
      [uid, status, subtotal, shipping, subtotal + shipping, paid ? `DEMO-SEED-${1000 + n}` : null,
        demoCustomers[customerIds.indexOf(uid)].name, '+966 50 000 0000', pick(['Riyadh', 'Jeddah', 'Dammam', 'Khobar', 'Abha']),
        'King Fahd Road, Building 12', sqlDate(ago), paid ? sqlDate(ago - 60e3) : null]).lastInsertRowid;
      for (const [idx, qty] of lines) {
        const p = products[idx];
        db.run('INSERT INTO order_items (order_id, product_id, name, image, price_cents, qty) VALUES (?, ?, ?, ?, ?, ?)',
          [orderId, productIds[idx], p.name_en, `images/products/${p.slug}.jpg`, p.price * 100, qty]);
        if (paid) purchases.push([uid, productIds[idx]]);
      }
    }

    // Reviews: verified ones from purchases plus a few extra, one per user and product.
    const reviewed = new Set();
    const reviewIds = [];
    const addReview = (uid, pid) => {
      const key = `${uid}:${pid}`;
      if (reviewed.has(key)) return;
      reviewed.add(key);
      const t = pick(reviewTexts);
      reviewIds.push(db.run('INSERT INTO reviews (product_id, user_id, rating, title, body, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [pid, uid, t.rating, t.title, t.body, sqlDate(Math.floor(rand() * 25 * 864e5))]).lastInsertRowid);
    };
    purchases.forEach(([uid, pid]) => addReview(uid, pid));
    for (let n = 0; n < 30; n++) addReview(pick(customerIds), pick(productIds));

    // Likes on reviews (so the top 10 has a real ranking) and on products.
    for (const rid of reviewIds) {
      const likes = Math.floor(rand() * rand() * customerIds.length);
      const shuffled = [...customerIds].sort(() => rand() - 0.5).slice(0, likes);
      for (const uid of shuffled) db.run('INSERT OR IGNORE INTO review_likes (user_id, review_id) VALUES (?, ?)', [uid, rid]);
    }
    for (const pid of productIds) {
      const likes = Math.floor(rand() * customerIds.length);
      for (const uid of [...customerIds].sort(() => rand() - 0.5).slice(0, likes)) {
        db.run('INSERT OR IGNORE INTO product_likes (user_id, product_id) VALUES (?, ?)', [uid, pid]);
      }
    }

    for (let n = 0; n < 14; n++) {
      db.run('INSERT INTO comments (product_id, user_id, body, created_at) VALUES (?, ?, ?, ?)',
        [pick(productIds), pick(customerIds), pick(commentTexts), sqlDate(Math.floor(rand() * 20 * 864e5))]);
    }
  });
}

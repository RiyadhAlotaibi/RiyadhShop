/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// The store's whole JSON API as plain functions over a small SQLite adapter
// ({ all, get, run, tx }). The Express server and the in-browser demo both
// mount this same router, so the GitHub Pages demo behaves like the real app.

import { hashPassword, verifyPassword, randomToken } from './crypto.js';

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.status = status;
    this.code = code;
  }
}

const SESSION_DAYS = 30;
const RESPONSE = Symbol('response');
// Wraps a handler result that needs a status code or a session change.
const respond = (body, { status = 200, setToken } = {}) => ({ [RESPONSE]: true, body, status, setToken });
export const FREE_SHIPPING_CENTS = 30000;
export const SHIPPING_CENTS = 2500;
const ORDER_STATUSES = ['pending', 'paid', 'shipped', 'delivered', 'cancelled'];

// ---------------------------------------------------------------- helpers

const nowSql = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const daysFromNowSql = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 19).replace('T', ' ');

function str(value, field, { min = 0, max = 500, required = true } = {}) {
  const v = typeof value === 'string' ? value.trim() : '';
  if (required && v.length < Math.max(1, min)) throw new ApiError(400, 'invalid_' + field, `${field} is required`);
  if (v.length && v.length < min) throw new ApiError(400, 'invalid_' + field, `${field} is too short`);
  if (v.length > max) throw new ApiError(400, 'invalid_' + field, `${field} is too long`);
  return v;
}

function int(value, field, { min = -Infinity, max = Infinity } = {}) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new ApiError(400, 'invalid_' + field, `${field} is invalid`);
  return n;
}

const money = (value, field) => {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 1e7) throw new ApiError(400, 'invalid_' + field, `${field} is invalid`);
  return Math.round(n * 100);
};

const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '')
  .trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 80) || 'item';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const publicUser = (u) => u && ({ id: u.id, name: u.name, email: u.email, role: u.role, created_at: u.created_at });

export function luhnValid(number) {
  const digits = String(number).replace(/\D/g, '');
  if (digits.length < 12 || digits.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

// Product rows with rating and like aggregates. `uid` marks the caller's likes.
const PRODUCT_SELECT = `
  SELECT p.*, c.slug AS category_slug, c.name_en AS category_en, c.name_ar AS category_ar,
    (SELECT ROUND(AVG(r.rating), 2) FROM reviews r WHERE r.product_id = p.id AND r.hidden = 0) AS avg_rating,
    (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id AND r.hidden = 0) AS review_count,
    (SELECT COUNT(*) FROM product_likes l WHERE l.product_id = p.id) AS like_count,
    EXISTS (SELECT 1 FROM product_likes l WHERE l.product_id = p.id AND l.user_id = ?) AS liked
  FROM products p LEFT JOIN categories c ON c.id = p.category_id`;

const shapeProduct = (p) => p && ({ ...p, liked: !!p.liked, featured: !!p.featured, active: !!p.active, avg_rating: p.avg_rating ?? 0 });

const REVIEW_SELECT = `
  SELECT r.*, u.name AS author, p.slug AS product_slug, p.name_en AS product_en, p.name_ar AS product_ar, p.image AS product_image,
    (SELECT COUNT(*) FROM review_likes l WHERE l.review_id = r.id) AS like_count,
    EXISTS (SELECT 1 FROM review_likes l WHERE l.review_id = r.id AND l.user_id = ?) AS liked,
    EXISTS (SELECT 1 FROM orders o JOIN order_items i ON i.order_id = o.id
            WHERE o.user_id = r.user_id AND i.product_id = r.product_id
              AND o.status IN ('paid', 'shipped', 'delivered')) AS verified
  FROM reviews r JOIN users u ON u.id = r.user_id JOIN products p ON p.id = r.product_id`;

const shapeReview = (r) => r && ({ ...r, liked: !!r.liked, verified: !!r.verified, hidden: !!r.hidden });

// ---------------------------------------------------------------- router

export function createApi({ db, env = {} }) {
  const routes = [];
  const add = (method, pattern, access, handler) => {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
    routes.push({ method, re, keys, access, handler });
  };

  const settings = {
    stripeEnabled: !!env.stripeEnabled,
    demoPayments: env.demoPayments !== false,
    mode: env.mode || 'server',
    storeImage: env.storeImage || ((dataUrl) => dataUrl),
  };

  function findProduct(slugOrId) {
    const p = db.get('SELECT * FROM products WHERE slug = ? OR id = ?', [slugOrId, Number(slugOrId) || -1]);
    if (!p) throw new ApiError(404, 'product_not_found', 'Product not found');
    return p;
  }

  function loadOrder(id, user) {
    const order = db.get('SELECT * FROM orders WHERE id = ?', [Number(id)]);
    if (!order || (order.user_id !== user.id && user.role !== 'admin')) throw new ApiError(404, 'order_not_found', 'Order not found');
    order.items = db.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id', [order.id]);
    const customer = db.get('SELECT name, email FROM users WHERE id = ?', [order.user_id]);
    order.customer = customer || null;
    return order;
  }

  function startSession(userId) {
    const token = randomToken();
    db.run('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)', [token, userId, daysFromNowSql(SESSION_DAYS)]);
    return token;
  }

  function restoreStock(orderId) {
    for (const it of db.all('SELECT product_id, qty FROM order_items WHERE order_id = ?', [orderId])) {
      if (it.product_id) db.run('UPDATE products SET stock = stock + ? WHERE id = ?', [it.qty, it.product_id]);
    }
  }

  // -------------------------------------------------------------- public

  add('GET', '/config', null, () => ({
    stripe: settings.stripeEnabled, demoPayments: settings.demoPayments, mode: settings.mode,
    currency: 'SAR', freeShippingCents: FREE_SHIPPING_CENTS, shippingCents: SHIPPING_CENTS,
  }));

  add('GET', '/categories', null, () => db.all(`
    SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.active = 1) AS product_count,
      (SELECT p.image FROM products p WHERE p.category_id = c.id AND p.active = 1 ORDER BY p.featured DESC, p.id LIMIT 1) AS image
    FROM categories c ORDER BY c.sort, c.id`));

  add('GET', '/products', null, ({ query, user }) => {
    const where = ['p.active = 1'];
    const params = [user?.id ?? 0];
    if (query.category) { where.push('c.slug = ?'); params.push(String(query.category)); }
    if (query.featured) where.push('p.featured = 1');
    if (query.q) {
      const like = '%' + String(query.q).trim().slice(0, 80).replace(/[%_]/g, '') + '%';
      where.push('(p.name_en LIKE ? OR p.name_ar LIKE ? OR p.desc_en LIKE ? OR p.desc_ar LIKE ? OR c.name_en LIKE ?)');
      params.push(like, like, like, like, like);
    }
    if (query.min) { where.push('p.price_cents >= ?'); params.push(Math.round(Number(query.min) * 100) || 0); }
    if (query.max) { where.push('p.price_cents <= ?'); params.push(Math.round(Number(query.max) * 100) || 0); }
    const sorts = {
      featured: 'p.featured DESC, like_count DESC, p.id',
      new: 'p.created_at DESC, p.id DESC',
      'price-asc': 'p.price_cents ASC',
      'price-desc': 'p.price_cents DESC',
      rating: 'avg_rating DESC, review_count DESC',
      popular: 'like_count DESC, review_count DESC',
    };
    const order = sorts[query.sort] || sorts.featured;
    const limit = Math.min(Math.max(Number(query.limit) || 100, 1), 100);
    return db.all(`${PRODUCT_SELECT} WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${limit}`, params).map(shapeProduct);
  });

  add('GET', '/products/:slug', null, ({ params, user }) => {
    const p = shapeProduct(db.get(`${PRODUCT_SELECT} WHERE (p.slug = ? OR p.id = ?)`, [user?.id ?? 0, params.slug, Number(params.slug) || -1]));
    if (!p || (!p.active && user?.role !== 'admin')) throw new ApiError(404, 'product_not_found', 'Product not found');
    const breakdown = [5, 4, 3, 2, 1].map((stars) => ({
      stars, count: db.get('SELECT COUNT(*) AS n FROM reviews WHERE product_id = ? AND rating = ? AND hidden = 0', [p.id, stars]).n,
    }));
    const related = db.all(`${PRODUCT_SELECT} WHERE p.active = 1 AND p.category_id = ? AND p.id != ? ORDER BY p.featured DESC, p.id LIMIT 4`,
      [user?.id ?? 0, p.category_id, p.id]).map(shapeProduct);
    const myReview = user ? db.get('SELECT * FROM reviews WHERE product_id = ? AND user_id = ?', [p.id, user.id]) || null : null;
    return { ...p, breakdown, related, my_review: myReview };
  });

  add('GET', '/products/:slug/reviews', null, ({ params, query, user }) => {
    const p = findProduct(params.slug);
    const order = query.sort === 'new' ? 'r.created_at DESC, r.id DESC' : 'like_count DESC, r.rating DESC, r.id DESC';
    return db.all(`${REVIEW_SELECT} WHERE r.product_id = ? AND r.hidden = 0 ORDER BY ${order}`, [user?.id ?? 0, p.id]).map(shapeReview);
  });

  add('GET', '/products/:slug/comments', null, ({ params }) => {
    const p = findProduct(params.slug);
    return db.all(`SELECT m.id, m.body, m.created_at, m.user_id, u.name AS author, u.role AS author_role
      FROM comments m JOIN users u ON u.id = m.user_id WHERE m.product_id = ? ORDER BY m.created_at DESC, m.id DESC`, [p.id]);
  });

  // The ten most liked visible reviews in the whole store.
  add('GET', '/reviews/top', null, ({ user }) =>
    db.all(`${REVIEW_SELECT} WHERE r.hidden = 0 AND p.active = 1 ORDER BY like_count DESC, r.rating DESC, r.id DESC LIMIT 10`, [user?.id ?? 0]).map(shapeReview));

  // -------------------------------------------------------------- auth

  add('POST', '/auth/register', null, async ({ body }) => {
    const name = str(body.name, 'name', { min: 2, max: 80 });
    const email = str(body.email, 'email', { max: 160 }).toLowerCase();
    if (!EMAIL_RE.test(email)) throw new ApiError(400, 'invalid_email', 'Please enter a valid email');
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < 8) throw new ApiError(400, 'weak_password', 'Password must be at least 8 characters');
    if (password.length > 200) throw new ApiError(400, 'invalid_password', 'Password is too long');
    if (db.get('SELECT id FROM users WHERE email = ?', [email])) throw new ApiError(409, 'email_taken', 'An account with this email already exists');
    const hash = await hashPassword(password);
    const { lastInsertRowid } = db.run('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)', [name, email, hash]);
    const user = db.get('SELECT * FROM users WHERE id = ?', [lastInsertRowid]);
    return respond({ user: publicUser(user) }, { status: 201, setToken: startSession(user.id) });
  });

  // Account lockout: five wrong passwords lock the email for 15 minutes,
  // whatever address the attempts come from.
  const failedLogins = new Map();
  const LOCK_AFTER = 5;
  const LOCK_MS = 15 * 60e3;

  add('POST', '/auth/login', null, async ({ body }) => {
    const email = String(body.email || '').trim().toLowerCase().slice(0, 160);
    const password = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
    const fails = failedLogins.get(email);
    if (fails && fails.until > Date.now()) {
      throw new ApiError(429, 'account_locked', 'Too many failed attempts, this account is locked for 15 minutes');
    }
    const user = db.get('SELECT * FROM users WHERE email = ?', [email]);
    const ok = user ? await verifyPassword(password, user.password_hash) : false;
    if (!ok) {
      const fresh = !fails || (fails.until <= Date.now() && fails.first < Date.now() - LOCK_MS);
      const entry = fresh ? { count: 0, first: Date.now(), until: 0 } : fails;
      entry.count++;
      if (entry.count >= LOCK_AFTER) { entry.until = Date.now() + LOCK_MS; entry.count = 0; entry.first = Date.now(); }
      if (failedLogins.size > 50000) failedLogins.clear();
      failedLogins.set(email, entry);
      throw new ApiError(401, 'bad_credentials', 'Email or password is incorrect');
    }
    failedLogins.delete(email);
    db.run("DELETE FROM sessions WHERE expires_at < datetime('now')");
    return respond({ user: publicUser(user) }, { setToken: startSession(user.id) });
  });

  add('POST', '/auth/logout', null, ({ token }) => {
    if (token) db.run('DELETE FROM sessions WHERE token = ?', [token]);
    return respond({ ok: true }, { setToken: null });
  });

  add('GET', '/auth/me', null, ({ user }) => ({ user: publicUser(user) }));

  add('PUT', '/me', 'user', async ({ body, user }) => {
    const name = str(body.name ?? user.name, 'name', { min: 2, max: 80 });
    if (body.newPassword) {
      const full = db.get('SELECT password_hash FROM users WHERE id = ?', [user.id]);
      if (!(await verifyPassword(String(body.currentPassword || ''), full.password_hash))) {
        throw new ApiError(400, 'bad_current_password', 'Current password is incorrect');
      }
      if (String(body.newPassword).length < 8) throw new ApiError(400, 'weak_password', 'Password must be at least 8 characters');
      db.run('UPDATE users SET password_hash = ? WHERE id = ?', [await hashPassword(String(body.newPassword)), user.id]);
    }
    db.run('UPDATE users SET name = ? WHERE id = ?', [name, user.id]);
    return { user: publicUser(db.get('SELECT * FROM users WHERE id = ?', [user.id])) };
  });

  // -------------------------------------------------------------- likes, reviews, comments

  add('POST', '/products/:slug/like', 'user', ({ params, user }) => {
    const p = findProduct(params.slug);
    const existing = db.get('SELECT 1 AS x FROM product_likes WHERE user_id = ? AND product_id = ?', [user.id, p.id]);
    if (existing) db.run('DELETE FROM product_likes WHERE user_id = ? AND product_id = ?', [user.id, p.id]);
    else db.run('INSERT INTO product_likes (user_id, product_id) VALUES (?, ?)', [user.id, p.id]);
    const { n } = db.get('SELECT COUNT(*) AS n FROM product_likes WHERE product_id = ?', [p.id]);
    return { liked: !existing, like_count: n };
  });

  add('GET', '/me/likes', 'user', ({ user }) =>
    db.all(`${PRODUCT_SELECT} WHERE p.active = 1 AND p.id IN (SELECT product_id FROM product_likes WHERE user_id = ?) ORDER BY p.name_en`,
      [user.id, user.id]).map(shapeProduct));

  add('POST', '/products/:slug/reviews', 'user', ({ params, body, user }) => {
    const p = findProduct(params.slug);
    const rating = int(body.rating, 'rating', { min: 1, max: 5 });
    const title = str(body.title, 'title', { max: 120, required: false });
    const text = str(body.body, 'body', { min: 3, max: 2000 });
    const existing = db.get('SELECT id FROM reviews WHERE product_id = ? AND user_id = ?', [p.id, user.id]);
    let id;
    if (existing) {
      db.run("UPDATE reviews SET rating = ?, title = ?, body = ?, created_at = datetime('now') WHERE id = ?", [rating, title, text, existing.id]);
      id = existing.id;
    } else {
      id = db.run('INSERT INTO reviews (product_id, user_id, rating, title, body) VALUES (?, ?, ?, ?, ?)', [p.id, user.id, rating, title, text]).lastInsertRowid;
    }
    return respond(shapeReview(db.get(`${REVIEW_SELECT} WHERE r.id = ?`, [user.id, id])), { status: existing ? 200 : 201 });
  });

  add('DELETE', '/reviews/:id', 'user', ({ params, user }) => {
    const r = db.get('SELECT * FROM reviews WHERE id = ?', [Number(params.id)]);
    if (!r || (r.user_id !== user.id && user.role !== 'admin')) throw new ApiError(404, 'review_not_found', 'Review not found');
    db.run('DELETE FROM reviews WHERE id = ?', [r.id]);
    return { ok: true };
  });

  add('POST', '/reviews/:id/like', 'user', ({ params, user }) => {
    const r = db.get('SELECT id FROM reviews WHERE id = ? AND hidden = 0', [Number(params.id)]);
    if (!r) throw new ApiError(404, 'review_not_found', 'Review not found');
    const existing = db.get('SELECT 1 AS x FROM review_likes WHERE user_id = ? AND review_id = ?', [user.id, r.id]);
    if (existing) db.run('DELETE FROM review_likes WHERE user_id = ? AND review_id = ?', [user.id, r.id]);
    else db.run('INSERT INTO review_likes (user_id, review_id) VALUES (?, ?)', [user.id, r.id]);
    const { n } = db.get('SELECT COUNT(*) AS n FROM review_likes WHERE review_id = ?', [r.id]);
    return { liked: !existing, like_count: n };
  });

  add('POST', '/products/:slug/comments', 'user', ({ params, body, user }) => {
    const p = findProduct(params.slug);
    const text = str(body.body, 'body', { min: 2, max: 1000 });
    const id = db.run('INSERT INTO comments (product_id, user_id, body) VALUES (?, ?, ?)', [p.id, user.id, text]).lastInsertRowid;
    return respond({ id, body: text, created_at: nowSql(), user_id: user.id, author: user.name, author_role: user.role }, { status: 201 });
  });

  add('DELETE', '/comments/:id', 'user', ({ params, user }) => {
    const c = db.get('SELECT * FROM comments WHERE id = ?', [Number(params.id)]);
    if (!c || (c.user_id !== user.id && user.role !== 'admin')) throw new ApiError(404, 'comment_not_found', 'Comment not found');
    db.run('DELETE FROM comments WHERE id = ?', [c.id]);
    return { ok: true };
  });

  // -------------------------------------------------------------- orders

  add('POST', '/orders', 'user', ({ body, user }) => {
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length || items.length > 50) throw new ApiError(400, 'empty_cart', 'Your cart is empty');
    const ship = body.shipping || {};
    const shipping = {
      name: str(ship.name, 'ship_name', { min: 2, max: 80 }),
      phone: str(ship.phone, 'ship_phone', { min: 6, max: 30 }),
      city: str(ship.city, 'ship_city', { min: 2, max: 60 }),
      address: str(ship.address, 'ship_address', { min: 5, max: 300 }),
    };
    return db.tx(() => {
      const merged = new Map();
      for (const it of items) {
        const p = findProduct(it.slug ?? it.id);
        if (!p.active) throw new ApiError(400, 'product_unavailable', `${p.name_en} is no longer available`);
        const qty = int(it.qty, 'qty', { min: 1, max: 20 }) + (merged.get(p.id)?.qty || 0);
        merged.set(p.id, { p, qty });
      }
      let subtotal = 0;
      for (const { p, qty } of merged.values()) {
        if (p.stock < qty) throw new ApiError(409, 'out_of_stock', `Only ${p.stock} left of ${p.name_en}`);
        subtotal += p.price_cents * qty;
      }
      const shippingCents = subtotal >= FREE_SHIPPING_CENTS ? 0 : SHIPPING_CENTS;
      const orderId = db.run(`INSERT INTO orders (user_id, subtotal_cents, shipping_cents, total_cents, payment_method,
          ship_name, ship_phone, ship_city, ship_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [user.id, subtotal, shippingCents, subtotal + shippingCents, settings.stripeEnabled ? 'stripe' : 'demo',
        shipping.name, shipping.phone, shipping.city, shipping.address]).lastInsertRowid;
      for (const { p, qty } of merged.values()) {
        db.run('INSERT INTO order_items (order_id, product_id, name, image, price_cents, qty) VALUES (?, ?, ?, ?, ?, ?)',
          [orderId, p.id, p.name_en, p.image, p.price_cents, qty]);
        db.run('UPDATE products SET stock = stock - ? WHERE id = ?', [qty, p.id]);
      }
      return respond(loadOrder(orderId, user), { status: 201 });
    });
  });

  add('GET', '/orders', 'user', ({ user }) => db.all(`SELECT o.*, (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) AS item_count
    FROM orders o WHERE o.user_id = ? ORDER BY o.id DESC`, [user.id]));

  add('GET', '/orders/:id', 'user', ({ params, user }) => loadOrder(params.id, user));

  add('POST', '/orders/:id/pay-demo', 'user', ({ params, body, user }) => {
    if (!settings.demoPayments) throw new ApiError(400, 'demo_disabled', 'Demo payments are disabled on this store');
    const order = loadOrder(params.id, user);
    if (order.user_id !== user.id) throw new ApiError(403, 'forbidden', 'Not your order');
    if (order.status !== 'pending') throw new ApiError(409, 'not_pending', 'This order is already paid or closed');
    const card = String(body.cardNumber || '').replace(/\s+/g, '');
    if (!luhnValid(card)) throw new ApiError(400, 'invalid_card', 'Card number is invalid');
    const m = /^(\d{2})\s*\/\s*(\d{2})$/.exec(String(body.expiry || ''));
    const now = new Date();
    if (!m || Number(m[1]) < 1 || Number(m[1]) > 12 ||
        new Date(2000 + Number(m[2]), Number(m[1]), 1) <= new Date(now.getFullYear(), now.getMonth(), 1)) {
      throw new ApiError(400, 'invalid_expiry', 'Expiry date is invalid');
    }
    if (!/^\d{3,4}$/.test(String(body.cvc || ''))) throw new ApiError(400, 'invalid_cvc', 'CVC is invalid');
    if (card === '4000000000000002') throw new ApiError(402, 'card_declined', 'The card was declined');
    markPaid(db, order.id, 'demo', 'DEMO-' + randomToken(4).toUpperCase() + '-' + card.slice(-4));
    return loadOrder(order.id, user);
  });

  add('POST', '/orders/:id/cancel', 'user', ({ params, user }) => {
    const order = loadOrder(params.id, user);
    if (order.status !== 'pending') throw new ApiError(409, 'not_pending', 'Only unpaid orders can be cancelled');
    db.tx(() => {
      db.run("UPDATE orders SET status = 'cancelled' WHERE id = ?", [order.id]);
      restoreStock(order.id);
    });
    return loadOrder(order.id, user);
  });

  // -------------------------------------------------------------- admin

  add('GET', '/admin/stats', 'admin', () => {
    const PAID = "status IN ('paid', 'shipped', 'delivered')";
    const revenue = db.get(`SELECT COALESCE(SUM(total_cents), 0) AS cents, COUNT(*) AS n FROM orders WHERE ${PAID}`);
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
      const row = db.get(`SELECT COALESCE(SUM(total_cents), 0) AS cents, COUNT(*) AS n FROM orders WHERE ${PAID} AND substr(created_at, 1, 10) = ?`, [d]);
      days.push({ date: d, cents: row.cents, orders: row.n });
    }
    return {
      revenue_cents: revenue.cents,
      paid_orders: revenue.n,
      avg_order_cents: revenue.n ? Math.round(revenue.cents / revenue.n) : 0,
      orders_total: db.get('SELECT COUNT(*) AS n FROM orders').n,
      orders_pending: db.get("SELECT COUNT(*) AS n FROM orders WHERE status = 'pending'").n,
      to_ship: db.get("SELECT COUNT(*) AS n FROM orders WHERE status = 'paid'").n,
      customers: db.get("SELECT COUNT(*) AS n FROM users WHERE role = 'customer'").n,
      products: db.get('SELECT COUNT(*) AS n FROM products').n,
      reviews: db.get('SELECT COUNT(*) AS n FROM reviews').n,
      avg_rating: db.get('SELECT ROUND(AVG(rating), 2) AS a FROM reviews WHERE hidden = 0').a || 0,
      by_day: days,
      top_products: db.all(`SELECT i.name, i.image, SUM(i.qty) AS units, SUM(i.qty * i.price_cents) AS cents
        FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.${PAID}
        GROUP BY i.product_id, i.name ORDER BY units DESC LIMIT 5`),
      low_stock: db.all('SELECT id, slug, name_en, stock, image FROM products WHERE active = 1 AND stock <= 8 ORDER BY stock LIMIT 6'),
      recent_orders: db.all(`SELECT o.id, o.status, o.total_cents, o.created_at, u.name AS customer
        FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC LIMIT 6`),
    };
  });

  add('GET', '/admin/products', 'admin', () =>
    db.all(`${PRODUCT_SELECT} ORDER BY p.id DESC`, [0]).map(shapeProduct));

  const productFields = (body, existing = {}) => {
    const name_en = str(body.name_en ?? existing.name_en, 'name_en', { min: 2, max: 120 });
    let image = typeof body.image === 'string' ? body.image.trim() : existing.image || '';
    if (image.startsWith('data:image/')) {
      if (image.length > 3_000_000) throw new ApiError(413, 'image_too_large', 'Image is too large');
      image = settings.storeImage(image);
    } else if (image && !/^(https:\/\/|images\/|uploads\/)/.test(image)) {
      throw new ApiError(400, 'invalid_image', 'Image must be an upload, an https URL or a path under images/');
    }
    const category_id = body.category_id === '' || body.category_id == null ? (existing.category_id ?? null) : int(body.category_id, 'category_id', { min: 1 });
    if (category_id && !db.get('SELECT id FROM categories WHERE id = ?', [category_id])) throw new ApiError(400, 'invalid_category_id', 'Unknown category');
    return {
      name_en,
      name_ar: str(body.name_ar ?? existing.name_ar ?? '', 'name_ar', { max: 120, required: false }),
      desc_en: str(body.desc_en ?? existing.desc_en ?? '', 'desc_en', { max: 4000, required: false }),
      desc_ar: str(body.desc_ar ?? existing.desc_ar ?? '', 'desc_ar', { max: 4000, required: false }),
      price_cents: body.price != null ? money(body.price, 'price') : existing.price_cents ?? money(0, 'price'),
      compare_cents: body.compare_price === '' || body.compare_price === null ? null
        : body.compare_price != null ? money(body.compare_price, 'compare_price') : existing.compare_cents ?? null,
      stock: body.stock != null ? int(body.stock, 'stock', { min: 0, max: 100000 }) : existing.stock ?? 0,
      featured: body.featured != null ? (body.featured ? 1 : 0) : existing.featured ?? 0,
      active: body.active != null ? (body.active ? 1 : 0) : existing.active ?? 1,
      category_id,
      image,
    };
  };

  add('POST', '/admin/products', 'admin', ({ body }) => {
    const f = productFields(body);
    let slug = slugify(body.slug || f.name_en);
    for (let i = 2; db.get('SELECT id FROM products WHERE slug = ?', [slug]); i++) slug = `${slugify(body.slug || f.name_en)}-${i}`;
    const id = db.run(`INSERT INTO products (slug, category_id, name_en, name_ar, desc_en, desc_ar, price_cents, compare_cents, stock, image, featured, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [slug, f.category_id, f.name_en, f.name_ar, f.desc_en, f.desc_ar, f.price_cents, f.compare_cents, f.stock, f.image, f.featured, f.active]).lastInsertRowid;
    return respond(shapeProduct(db.get(`${PRODUCT_SELECT} WHERE p.id = ?`, [0, id])), { status: 201 });
  });

  add('PUT', '/admin/products/:id', 'admin', ({ params, body }) => {
    const existing = db.get('SELECT * FROM products WHERE id = ?', [Number(params.id)]);
    if (!existing) throw new ApiError(404, 'product_not_found', 'Product not found');
    const f = productFields(body, existing);
    db.run(`UPDATE products SET category_id = ?, name_en = ?, name_ar = ?, desc_en = ?, desc_ar = ?, price_cents = ?, compare_cents = ?,
      stock = ?, image = ?, featured = ?, active = ? WHERE id = ?`,
    [f.category_id, f.name_en, f.name_ar, f.desc_en, f.desc_ar, f.price_cents, f.compare_cents, f.stock, f.image, f.featured, f.active, existing.id]);
    return shapeProduct(db.get(`${PRODUCT_SELECT} WHERE p.id = ?`, [0, existing.id]));
  });

  add('DELETE', '/admin/products/:id', 'admin', ({ params }) => {
    const { changes } = db.run('DELETE FROM products WHERE id = ?', [Number(params.id)]);
    if (!changes) throw new ApiError(404, 'product_not_found', 'Product not found');
    return { ok: true };
  });

  add('GET', '/admin/categories', 'admin', () => db.all(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
    FROM categories c ORDER BY c.sort, c.id`));

  add('POST', '/admin/categories', 'admin', ({ body }) => {
    const name_en = str(body.name_en, 'name_en', { min: 2, max: 80 });
    const name_ar = str(body.name_ar, 'name_ar', { max: 80, required: false });
    const slug = slugify(body.slug || name_en);
    if (db.get('SELECT id FROM categories WHERE slug = ?', [slug])) throw new ApiError(409, 'slug_taken', 'A category with this slug exists');
    const sort = (db.get('SELECT MAX(sort) AS s FROM categories').s ?? 0) + 1;
    const id = db.run('INSERT INTO categories (slug, name_en, name_ar, sort) VALUES (?, ?, ?, ?)', [slug, name_en, name_ar, sort]).lastInsertRowid;
    return respond(db.get('SELECT * FROM categories WHERE id = ?', [id]), { status: 201 });
  });

  add('PUT', '/admin/categories/:id', 'admin', ({ params, body }) => {
    const c = db.get('SELECT * FROM categories WHERE id = ?', [Number(params.id)]);
    if (!c) throw new ApiError(404, 'category_not_found', 'Category not found');
    const name_en = str(body.name_en ?? c.name_en, 'name_en', { min: 2, max: 80 });
    const name_ar = str(body.name_ar ?? c.name_ar, 'name_ar', { max: 80, required: false });
    const sort = body.sort != null ? int(body.sort, 'sort', { min: 0, max: 9999 }) : c.sort;
    db.run('UPDATE categories SET name_en = ?, name_ar = ?, sort = ? WHERE id = ?', [name_en, name_ar, sort, c.id]);
    return db.get('SELECT * FROM categories WHERE id = ?', [c.id]);
  });

  add('DELETE', '/admin/categories/:id', 'admin', ({ params }) => {
    const { changes } = db.run('DELETE FROM categories WHERE id = ?', [Number(params.id)]);
    if (!changes) throw new ApiError(404, 'category_not_found', 'Category not found');
    return { ok: true };
  });

  add('GET', '/admin/orders', 'admin', ({ query }) => {
    const filter = ORDER_STATUSES.includes(query.status) ? 'WHERE o.status = ?' : '';
    return db.all(`SELECT o.*, u.name AS customer, u.email AS customer_email,
        (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) AS item_count
      FROM orders o JOIN users u ON u.id = o.user_id ${filter} ORDER BY o.id DESC LIMIT 500`, filter ? [query.status] : []);
  });

  add('GET', '/admin/orders/:id', 'admin', ({ params, user }) => loadOrder(params.id, user));

  add('PUT', '/admin/orders/:id', 'admin', ({ params, body, user }) => {
    const order = loadOrder(params.id, user);
    const status = String(body.status || '');
    if (!ORDER_STATUSES.includes(status)) throw new ApiError(400, 'invalid_status', 'Unknown status');
    if (order.status === 'cancelled' && status !== 'cancelled') throw new ApiError(409, 'order_cancelled', 'A cancelled order cannot be reopened');
    db.tx(() => {
      if (status === 'cancelled' && order.status !== 'cancelled') restoreStock(order.id);
      if (['paid', 'shipped', 'delivered'].includes(status) && !order.paid_at) {
        db.run('UPDATE orders SET paid_at = ?, payment_ref = COALESCE(payment_ref, ?) WHERE id = ?', [nowSql(), 'MANUAL', order.id]);
      }
      db.run('UPDATE orders SET status = ? WHERE id = ?', [status, order.id]);
    });
    return loadOrder(order.id, user);
  });

  add('GET', '/admin/users', 'admin', () => db.all(`SELECT u.id, u.name, u.email, u.role, u.created_at,
      (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS order_count,
      (SELECT COALESCE(SUM(total_cents), 0) FROM orders o WHERE o.user_id = u.id AND o.status IN ('paid', 'shipped', 'delivered')) AS spent_cents
    FROM users u ORDER BY u.id DESC`));

  add('PUT', '/admin/users/:id', 'admin', ({ params, body, user }) => {
    const target = db.get('SELECT * FROM users WHERE id = ?', [Number(params.id)]);
    if (!target) throw new ApiError(404, 'user_not_found', 'User not found');
    const role = String(body.role || '');
    if (!['customer', 'admin'].includes(role)) throw new ApiError(400, 'invalid_role', 'Unknown role');
    if (target.id === user.id && role !== 'admin') throw new ApiError(400, 'cannot_demote_self', 'You cannot remove your own admin role');
    db.run('UPDATE users SET role = ? WHERE id = ?', [role, target.id]);
    return publicUser(db.get('SELECT * FROM users WHERE id = ?', [target.id]));
  });

  add('DELETE', '/admin/users/:id', 'admin', ({ params, user }) => {
    const id = Number(params.id);
    if (id === user.id) throw new ApiError(400, 'cannot_delete_self', 'You cannot delete your own account');
    if (db.get('SELECT id FROM orders WHERE user_id = ? LIMIT 1', [id])) throw new ApiError(409, 'user_has_orders', 'Users with orders cannot be deleted');
    const { changes } = db.run('DELETE FROM users WHERE id = ?', [id]);
    if (!changes) throw new ApiError(404, 'user_not_found', 'User not found');
    return { ok: true };
  });

  add('GET', '/admin/reviews', 'admin', () => db.all(`${REVIEW_SELECT} ORDER BY r.id DESC LIMIT 500`, [0]).map(shapeReview));

  add('PUT', '/admin/reviews/:id', 'admin', ({ params, body }) => {
    const { changes } = db.run('UPDATE reviews SET hidden = ? WHERE id = ?', [body.hidden ? 1 : 0, Number(params.id)]);
    if (!changes) throw new ApiError(404, 'review_not_found', 'Review not found');
    return shapeReview(db.get(`${REVIEW_SELECT} WHERE r.id = ?`, [0, Number(params.id)]));
  });

  add('GET', '/admin/comments', 'admin', () => db.all(`SELECT m.*, u.name AS author, p.name_en AS product_en, p.slug AS product_slug
    FROM comments m JOIN users u ON u.id = m.user_id JOIN products p ON p.id = m.product_id ORDER BY m.id DESC LIMIT 500`));

  // -------------------------------------------------------------- dispatch

  function userForToken(token) {
    if (!token || typeof token !== 'string') return null;
    return db.get(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > datetime('now')`, [token]) || null;
  }

  async function handle({ method, path, query = {}, body = {}, token = null }) {
    try {
      const route = routes.find((r) => r.method === method && r.re.test(path));
      if (!route) throw new ApiError(404, 'not_found', 'Not found');
      const match = route.re.exec(path);
      const params = Object.fromEntries(route.keys.map((k, i) => [k, decodeURIComponent(match[i + 1])]));
      const user = userForToken(token);
      if (route.access && !user) throw new ApiError(401, 'login_required', 'Please sign in first');
      if (route.access === 'admin' && user.role !== 'admin') throw new ApiError(403, 'admin_only', 'Admins only');
      const out = await route.handler({ params, query, body: body || {}, user, token });
      if (out && out[RESPONSE]) {
        const res = { status: out.status, body: out.body };
        if (out.setToken !== undefined) res.setToken = out.setToken;
        return res;
      }
      return { status: 200, body: out };
    } catch (err) {
      if (err instanceof ApiError) return { status: err.status, body: { error: err.code, message: err.message } };
      if (/UNIQUE constraint failed/.test(String(err?.message))) return { status: 409, body: { error: 'conflict', message: 'Already exists' } };
      console.error(err);
      return { status: 500, body: { error: 'server_error', message: 'Something went wrong' } };
    }
  }

  return { handle, userForToken };
}

// Marks a pending order as paid. Used by demo payments and by Stripe.
export function markPaid(db, orderId, method, ref) {
  const { changes } = db.run(`UPDATE orders SET status = 'paid', payment_method = ?, payment_ref = ?, paid_at = ?
    WHERE id = ? AND status = 'pending'`, [method, ref, nowSql(), orderId]);
  return changes > 0;
}

/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// Express application: serves the storefront and mounts the shared JSON API
// on /api with cookie sessions, uploads and Stripe test-mode checkout.

import express from 'express';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './db.js';
import { createApi, ApiError } from '../shared/api.js';
import { applySchema, isSeeded, seedDatabase } from '../shared/seed.js';
import { randomToken } from '../shared/crypto.js';
import { createStripe } from './stripe.js';
import { createFirewall, imageKind, securityHeaders } from './security.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const COOKIE = 'rs_session';

function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').map((c) => c.trim().split('=')).filter((p) => p[0])
    .map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
}

// Fixed-window limiter for the sign-in and sign-up endpoints.
function rateLimiter({ windowMs, max }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip;
    const entry = hits.get(key);
    if (!entry || entry.reset < now) hits.set(key, { count: 1, reset: now + windowMs });
    else if (++entry.count > max) {
      return res.status(429).json({ error: 'too_many_requests', message: 'Too many attempts, try again in a few minutes' });
    }
    if (hits.size > 10000) hits.clear();
    next();
  };
}

export async function createApp(options = {}) {
  const env = { ...process.env, ...options.env };
  const dataDir = path.resolve(ROOT, env.DATA_DIR || 'data');
  const dbFile = options.dbFile || path.join(dataDir, 'riyadhshop.db');
  const uploadsDir = path.join(dataDir, 'uploads');
  mkdirSync(uploadsDir, { recursive: true });

  const db = openDatabase(dbFile);
  applySchema(db);
  if (!isSeeded(db) && env.SEED_ON_START !== 'false') await seedDatabase(db);

  const port = Number(env.PORT) || 3000;
  const publicUrl = (env.PUBLIC_URL || `http://localhost:${port}`).replace(/\/$/, '');
  const stripe = createStripe({ secretKey: env.STRIPE_SECRET_KEY, webhookSecret: env.STRIPE_WEBHOOK_SECRET, publicUrl });
  const demoPayments = !stripe || env.ALLOW_DEMO_PAYMENTS === 'true';

  const storeImage = (dataUrl) => {
    const m = /^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!m) throw new ApiError(400, 'invalid_image', 'Only PNG, JPEG, WebP or GIF images are allowed');
    const bytes = Buffer.from(m[2], 'base64');
    const kind = imageKind(bytes);
    if (!kind) throw new ApiError(400, 'invalid_image', 'Only PNG, JPEG, WebP or GIF images are allowed');
    const file = `${randomToken(12)}.${kind}`;
    writeFileSync(path.join(uploadsDir, file), bytes);
    return `uploads/${file}`;
  };

  const api = createApi({ db, env: { stripeEnabled: !!stripe, demoPayments, mode: 'server', storeImage } });
  const secureCookie = publicUrl.startsWith('https://');

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY === 'true' ? 1 : false);
  app.set('query parser', 'simple');
  app.set('etag', 'strong');

  const firewall = createFirewall(env);
  app.use(securityHeaders({ secure: secureCookie }));
  app.use(firewall.gate);

  const tokenOf = (req) => parseCookies(req.headers.cookie)[COOKIE] || null;
  const setSessionCookie = (res, token) => {
    if (token) {
      res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: secureCookie, maxAge: 30 * 864e5, path: '/' });
    } else {
      res.clearCookie(COOKIE, { path: '/' });
    }
  };

  // Stripe needs the raw body to verify the signature, so it comes first.
  app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), (req, res) => {
    if (!stripe) return res.status(404).json({ error: 'not_found' });
    try {
      res.json({ received: stripe.handleWebhook(db, req.body, req.headers['stripe-signature']) });
    } catch (err) {
      res.status(400).json({ error: 'bad_signature', message: err.message });
    }
  });

  app.use('/api', express.json({ limit: '4mb', strict: true }));
  app.use('/api', firewall.body);

  // CSRF: state-changing calls must be JSON and, if the browser sends an
  // Origin, it must be this site. Plain cross-site forms can do neither.
  app.use('/api', (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') return next();
    if (!req.is('application/json')) return res.status(415).json({ error: 'json_required', message: 'Send JSON' });
    const origin = req.headers.origin;
    let sameSite = true;
    if (origin) {
      try { sameSite = new URL(origin).host === req.headers.host; } catch { sameSite = false; }
    }
    if (!sameSite) {
      firewall.strike(req.ip, 'cross-site request');
      return res.status(403).json({ error: 'bad_origin', message: 'Cross-site request blocked' });
    }
    next();
  });

  app.use(['/api/auth/login', '/api/auth/register'], rateLimiter({ windowMs: 10 * 60e3, max: Number(env.AUTH_RATE_LIMIT) || 20 }));

  app.post('/api/orders/:id/stripe-session', async (req, res) => {
    const user = api.userForToken(tokenOf(req));
    if (!user) return res.status(401).json({ error: 'login_required', message: 'Please sign in first' });
    if (!stripe) return res.status(400).json({ error: 'stripe_disabled', message: 'Stripe is not configured' });
    const order = db.get('SELECT * FROM orders WHERE id = ? AND user_id = ?', [Number(req.params.id), user.id]);
    if (!order) return res.status(404).json({ error: 'order_not_found', message: 'Order not found' });
    if (order.status !== 'pending') return res.status(409).json({ error: 'not_pending', message: 'This order is already paid or closed' });
    try {
      res.json({ url: await stripe.createSession(db, order) });
    } catch (err) {
      console.error('[stripe]', err.message);
      res.status(502).json({ error: 'stripe_error', message: 'Could not start Stripe Checkout' });
    }
  });

  app.post('/api/orders/:id/confirm-stripe', async (req, res) => {
    const user = api.userForToken(tokenOf(req));
    if (!user || !stripe) return res.status(400).json({ error: 'stripe_disabled', message: 'Stripe is not configured' });
    const order = db.get('SELECT * FROM orders WHERE id = ? AND user_id = ?', [Number(req.params.id), user.id]);
    if (!order) return res.status(404).json({ error: 'order_not_found', message: 'Order not found' });
    try {
      const paid = order.status !== 'pending' || await stripe.confirm(db, order, req.body.sessionId);
      res.json({ paid });
    } catch (err) {
      console.error('[stripe]', err.message);
      res.status(502).json({ error: 'stripe_error', message: 'Could not verify the payment' });
    }
  });

  app.all('/api/*', async (req, res) => {
    const out = await api.handle({
      method: req.method,
      path: req.path.replace(/^\/api/, ''),
      query: req.query,
      body: req.body,
      token: tokenOf(req),
    });
    if (out.setToken !== undefined) setSessionCookie(res, out.setToken);
    res.status(out.status).json(out.body);
  });

  const staticOptions = { dotfiles: 'deny', index: false, redirect: false };
  app.use('/uploads', express.static(uploadsDir, { ...staticOptions, maxAge: '7d',
    setHeaders: (res) => res.set('Content-Disposition', 'inline') }));
  app.use('/shared', express.static(path.join(ROOT, 'shared'), staticOptions));
  app.get('/', (req, res) => res.sendFile(path.join(ROOT, 'public', 'index.html')));
  app.get('/.well-known/security.txt', (req, res) => res.type('text/plain').sendFile(path.join(ROOT, 'public', '.well-known', 'security.txt')));
  app.use(express.static(path.join(ROOT, 'public'), { ...staticOptions, extensions: ['html'] }));

  // Anything else is a real 404: the store itself uses #/ routes.
  const notFoundPage = path.join(ROOT, 'public', '404.html');
  app.use((req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'not_found', message: 'Not found' });
    if (req.accepts('html')) return res.status(404).sendFile(notFoundPage);
    res.status(404).type('text/plain').send('Not found');
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status === 413 ? 'too_large' : 'bad_request', message: status === 413 ? 'Upload is too large' : 'Bad request' });
  });

  return { app, db, port, publicUrl, stripeEnabled: !!stripe };
}

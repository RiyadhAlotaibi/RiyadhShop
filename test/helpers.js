/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';

// Starts the real Express app on a random port with a fresh, seeded database.
export async function startServer(env = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'riyadhshop-test-'));
  const { app, db } = await createApp({ env: { DATA_DIR: dir, AUTH_RATE_LIMIT: '1000', API_RATE_LIMIT: '100000', API_WRITE_RATE_LIMIT: '100000', SECURITY_LOG: 'false', STRIPE_SECRET_KEY: '', ...env } });
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    db,
    client: () => createClient(base),
    async close() {
      await new Promise((resolve) => server.close(resolve));
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

// A tiny cookie-keeping JSON client, one per simulated browser.
export function createClient(base) {
  let cookie = '';
  const call = async (method, url, body) => {
    const res = await fetch(base + '/api' + url, {
      method,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  return {
    get: (u) => call('GET', u),
    post: (u, b = {}) => call('POST', u, b),
    put: (u, b = {}) => call('PUT', u, b),
    del: (u) => call('DELETE', u, {}),
    raw: (u, init) => fetch(base + '/api' + u, { ...init, headers: { ...(init?.headers || {}), ...(cookie ? { Cookie: cookie } : {}) } }),
  };
}

export const ADMIN = { email: 'admin@riyadhshop.test', password: 'admin1234' };
export const CUSTOMER = { email: 'customer@riyadhshop.test', password: 'customer1234' };

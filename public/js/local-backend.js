/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// In-browser backend for the GitHub Pages demo. It runs the real SQLite
// schema, seed and API router (../shared) on top of sql.js and keeps the
// database in IndexedDB, so every visitor gets a private, persistent store.

import { createApi } from '../shared/api.js';
import { applySchema, isSeeded, seedDatabase } from '../shared/seed.js';
import { sqlJsAdapter } from '../shared/sqljs-adapter.js';

const DB_KEY = 'riyadhshop-db-v1';
const TOKEN_KEY = 'rs_token';

function idb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('riyadhshop', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const req = db.transaction('kv').objectStore('kv').get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key, value) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readwrite');
    if (value === undefined) tx.objectStore('kv').delete(key); else tx.objectStore('kv').put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function resetLocalDatabase() {
  await idbSet(DB_KEY, undefined);
  localStorage.removeItem(TOKEN_KEY);
}

function loadSqlJs() {
  if (window.initSqlJs) return Promise.resolve(window.initSqlJs);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'vendor/sql-wasm.js';
    s.onload = () => resolve(window.initSqlJs);
    s.onerror = () => reject(new Error('Could not load sql.js'));
    document.head.appendChild(s);
  });
}

export async function createLocalBackend() {
  const initSqlJs = await loadSqlJs();
  const SQL = await initSqlJs({ locateFile: (f) => `vendor/${f}` });
  const saved = await idbGet(DB_KEY).catch(() => null);
  const raw = saved ? new SQL.Database(saved) : new SQL.Database();
  raw.exec('PRAGMA foreign_keys = ON');
  const db = sqlJsAdapter(raw);
  applySchema(db);
  if (!isSeeded(db)) {
    await seedDatabase(db);
    await idbSet(DB_KEY, raw.export());
  }

  const api = createApi({ db, env: { stripeEnabled: false, demoPayments: true, mode: 'static' } });
  let saveTimer;
  const persist = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => idbSet(DB_KEY, raw.export()).catch((e) => console.warn('save failed', e)), 150);
  };

  return {
    async request(method, fullPath, body) {
      const [path, qs = ''] = fullPath.split('?');
      const query = Object.fromEntries(new URLSearchParams(qs));
      // Round-trip through JSON so handlers get the same shapes as over HTTP.
      const out = await api.handle({ method, path, query, body: body ? JSON.parse(JSON.stringify(body)) : {}, token: localStorage.getItem(TOKEN_KEY) });
      if (out.setToken !== undefined) {
        if (out.setToken) localStorage.setItem(TOKEN_KEY, out.setToken); else localStorage.removeItem(TOKEN_KEY);
      }
      if (method !== 'GET') persist();
      return { status: out.status, body: JSON.parse(JSON.stringify(out.body ?? null)) };
    },
  };
}

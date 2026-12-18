/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// Thin adapter that gives better-sqlite3 the same small interface
// ({ all, get, run, exec, tx }) as the sql.js adapter used in the browser.

import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

export function openDatabase(file) {
  if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true });
  const raw = new Database(file);
  raw.pragma('journal_mode = WAL');
  raw.pragma('foreign_keys = ON');
  const cache = new Map();
  const stmt = (sql) => {
    let s = cache.get(sql);
    if (!s) { s = raw.prepare(sql); cache.set(sql, s); }
    return s;
  };
  return {
    raw,
    all: (sql, params = []) => stmt(sql).all(...params),
    get: (sql, params = []) => stmt(sql).get(...params),
    run: (sql, params = []) => {
      const r = stmt(sql).run(...params);
      return { lastInsertRowid: Number(r.lastInsertRowid), changes: r.changes };
    },
    exec: (sql) => raw.exec(sql),
    tx: (fn) => raw.transaction(fn)(),
    close: () => raw.close(),
  };
}

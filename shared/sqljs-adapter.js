/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// Gives a sql.js database the same small interface as server/db.js, so the
// shared API runs unchanged in the browser demo.

export function sqlJsAdapter(raw) {
  const norm = (params) => params.map((v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v));
  let depth = 0;
  const all = (sql, params = []) => {
    const stmt = raw.prepare(sql);
    try {
      stmt.bind(norm(params));
      const rows = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      return rows;
    } finally {
      stmt.free();
    }
  };
  return {
    all,
    get: (sql, params = []) => all(sql, params)[0],
    run: (sql, params = []) => {
      raw.run(sql, norm(params));
      const changes = raw.getRowsModified();
      const id = raw.exec('SELECT last_insert_rowid() AS id')[0].values[0][0];
      return { lastInsertRowid: Number(id), changes };
    },
    exec: (sql) => raw.exec(sql),
    tx: (fn) => {
      if (depth > 0) return fn();
      depth++;
      raw.exec('BEGIN');
      try {
        const out = fn();
        raw.exec('COMMIT');
        return out;
      } catch (err) {
        raw.exec('ROLLBACK');
        throw err;
      } finally {
        depth--;
      }
    },
  };
}

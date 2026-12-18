/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// Builds dist/, a static version of the store for GitHub Pages. It is the
// same frontend, but the API runs in the browser on sql.js (SQLite compiled
// to WebAssembly) with the same schema, seed and router as the server.

import { cpSync, rmSync, mkdirSync, writeFileSync, copyFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dist = path.join(root, 'dist');
const require = createRequire(import.meta.url);
const sqlDir = path.dirname(require.resolve('sql.js/dist/sql-wasm.js'));

rmSync(dist, { recursive: true, force: true });
cpSync(path.join(root, 'public'), dist, { recursive: true });
cpSync(path.join(root, 'shared'), path.join(dist, 'shared'), { recursive: true });
mkdirSync(path.join(dist, 'vendor'), { recursive: true });
copyFileSync(path.join(sqlDir, 'sql-wasm.js'), path.join(dist, 'vendor', 'sql-wasm.js'));
copyFileSync(path.join(sqlDir, 'sql-wasm.wasm'), path.join(dist, 'vendor', 'sql-wasm.wasm'));

const configFile = path.join(dist, 'js', 'config.js');
writeFileSync(configFile, readFileSync(configFile, 'utf8').replace("export const MODE = 'server';", "export const MODE = 'static';"));
writeFileSync(path.join(dist, '.nojekyll'), '');

// GitHub Pages serves the site under /<repo>/, so point the 404 page links
// there and give the static build a CSP of its own (Pages sends no headers).
const base = process.env.PAGES_BASE || '/RiyadhShop/';
const notFound = path.join(dist, '404.html');
writeFileSync(notFound, readFileSync(notFound, 'utf8')
  .replaceAll('href="/" data-home', `href="${base}" data-home`)
  .replace('href="/#/shop" data-home-shop', `href="${base}#/shop" data-home-shop`));
const csp = [
  "default-src 'self'", "base-uri 'self'", "object-src 'none'", "img-src 'self' data: https:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' https://fonts.gstatic.com",
  "script-src 'self' 'wasm-unsafe-eval'", "connect-src 'self'", "form-action 'self'", "worker-src 'none'",
].join('; ');
const indexFile = path.join(dist, 'index.html');
writeFileSync(indexFile, readFileSync(indexFile, 'utf8').replace('<meta charset="utf-8">',
  `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${csp}">\n  <meta name="referrer" content="strict-origin-when-cross-origin">`));

console.log('Static demo built in dist/');

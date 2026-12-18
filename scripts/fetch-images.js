/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// Downloads the demo product photos from the Unsplash CDN into
// public/images/products. The photos are already in the repository, so this
// script is only needed if you change the catalogue in shared/seed-data.js.

import { mkdir, writeFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { products } from '../shared/seed-data.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(root, 'public', 'images', 'products');
await mkdir(outDir, { recursive: true });

for (const p of products) {
  const file = path.join(outDir, `${p.slug}.jpg`);
  try { await access(file); continue; } catch { /* not downloaded yet */ }
  const url = `https://images.unsplash.com/photo-${p.photo}?w=900&h=1000&fit=crop&crop=entropy&q=78&fm=jpg`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${p.slug}: HTTP ${res.status}`);
  await writeFile(file, Buffer.from(await res.arrayBuffer()));
  console.log('saved', p.slug);
}

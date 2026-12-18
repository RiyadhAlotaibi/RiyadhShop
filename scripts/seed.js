/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// Recreates the database with the demo data: npm run seed

import { rmSync, existsSync } from 'node:fs';
import path from 'node:path';
import { openDatabase } from '../server/db.js';
import { seedDatabase } from '../shared/seed.js';
import { DEMO_ADMIN, DEMO_CUSTOMER } from '../shared/seed-data.js';

if (existsSync('.env') && typeof process.loadEnvFile === 'function') process.loadEnvFile('.env');
const file = path.resolve(process.env.DATA_DIR || 'data', 'riyadhshop.db');
for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });

const db = openDatabase(file);
await seedDatabase(db);
const count = (t) => db.get(`SELECT COUNT(*) AS n FROM ${t}`).n;
console.log(`Seeded ${file}`);
console.log(`  ${count('products')} products, ${count('categories')} categories, ${count('orders')} orders, ${count('reviews')} reviews`);
console.log(`  Admin (demo only):    ${DEMO_ADMIN.email} / ${DEMO_ADMIN.password}`);
console.log(`  Customer (demo only): ${DEMO_CUSTOMER.email} / ${DEMO_CUSTOMER.password}`);
db.close();

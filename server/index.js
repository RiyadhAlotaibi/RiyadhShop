/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

import { existsSync } from 'node:fs';
import { createApp } from './app.js';

if (existsSync('.env') && typeof process.loadEnvFile === 'function') process.loadEnvFile('.env');

const { app, port, publicUrl, stripeEnabled } = await createApp();
const server = app.listen(port, () => {
  console.log(`RiyadhShop is running at ${publicUrl}`);
  console.log(stripeEnabled ? 'Payments: Stripe test mode' : 'Payments: built-in demo payment (no Stripe key set)');
});

// Drop slow or stalled connections (slowloris-style attacks).
server.headersTimeout = 15_000;
server.requestTimeout = 30_000;
server.keepAliveTimeout = 5_000;
server.maxHeadersCount = 60;

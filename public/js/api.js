/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

import { MODE } from './config.js';

export class RequestError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let localBackend = null;

export async function api(method, path, body) {
  let status;
  let data;
  if (MODE === 'static') {
    localBackend ||= import('./local-backend.js').then((m) => m.createLocalBackend());
    ({ status, body: data } = await (await localBackend).request(method, path, body));
  } else {
    const res = await fetch('api' + path, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    status = res.status;
    data = await res.json().catch(() => ({}));
  }
  if (status >= 400) throw new RequestError(status, data?.error || 'error', data?.message || 'Request failed');
  return data;
}

export const get = (path) => api('GET', path);
export const post = (path, body = {}) => api('POST', path, body);
export const put = (path, body = {}) => api('PUT', path, body);
export const del = (path) => api('DELETE', path, {});

export async function resetDemo() {
  if (MODE !== 'static') return;
  const m = await import('./local-backend.js');
  await m.resetLocalDatabase();
}

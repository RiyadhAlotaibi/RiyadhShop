/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// Client state: the signed-in user, store config and the cart. The cart lives
// in localStorage; prices are always recalculated by the API at checkout.

import { get } from './api.js';

const CART_KEY = 'rs_cart_v1';
const listeners = new Set();

export const state = {
  user: null,
  config: { stripe: false, demoPayments: true, mode: 'server', freeShippingCents: 30000, shippingCents: 2500 },
  cart: load(),
};

function load() {
  try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; }
}

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function emit() { listeners.forEach((fn) => fn(state)); }

function saveCart() {
  localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
  emit();
}

export async function bootstrap() {
  const [config, me] = await Promise.all([get('/config'), get('/auth/me')]);
  state.config = config;
  state.user = me.user;
}

export function setUser(user) { state.user = user; emit(); }

export const cartCount = () => state.cart.reduce((n, l) => n + l.qty, 0);
export const cartSubtotal = () => state.cart.reduce((n, l) => n + l.price_cents * l.qty, 0);
export const shippingFor = (subtotal) => (subtotal === 0 || subtotal >= state.config.freeShippingCents ? 0 : state.config.shippingCents);

export function addToCart(p, qty = 1) {
  const line = state.cart.find((l) => l.slug === p.slug);
  const max = Math.max(1, Math.min(20, p.stock ?? 20));
  if (line) line.qty = Math.min(max, line.qty + qty);
  else state.cart.push({ slug: p.slug, name_en: p.name_en, name_ar: p.name_ar, price_cents: p.price_cents, image: p.image, stock: p.stock, qty: Math.min(max, qty) });
  saveCart();
}

export function setQty(slug, qty) {
  const line = state.cart.find((l) => l.slug === slug);
  if (!line) return;
  line.qty = Math.max(1, Math.min(Math.min(20, line.stock ?? 20), qty));
  saveCart();
}

export function removeFromCart(slug) {
  state.cart = state.cart.filter((l) => l.slug !== slug);
  saveCart();
}

export function clearCart() {
  state.cart = [];
  saveCart();
}

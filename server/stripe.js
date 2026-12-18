/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// Stripe Checkout in test mode. Active only when STRIPE_SECRET_KEY is set in
// .env; without it the store falls back to the built-in demo payment.

import Stripe from 'stripe';
import { markPaid } from '../shared/api.js';

export function createStripe({ secretKey, webhookSecret, publicUrl }) {
  if (!secretKey) return null;
  if (!secretKey.startsWith('sk_test_')) {
    console.warn('[stripe] STRIPE_SECRET_KEY is not a test key. RiyadhShop is a demo store; use test keys only.');
  }
  const stripe = new Stripe(secretKey);

  async function createSession(db, order) {
    const items = db.all('SELECT name, price_cents, qty FROM order_items WHERE order_id = ?', [order.id]);
    const lineItems = items.map((it) => ({
      quantity: it.qty,
      price_data: { currency: 'sar', unit_amount: it.price_cents, product_data: { name: it.name } },
    }));
    if (order.shipping_cents > 0) {
      lineItems.push({ quantity: 1, price_data: { currency: 'sar', unit_amount: order.shipping_cents, product_data: { name: 'Shipping' } } });
    }
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: lineItems,
      client_reference_id: String(order.id),
      metadata: { order_id: String(order.id) },
      success_url: `${publicUrl}/#/order/${order.id}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${publicUrl}/#/order/${order.id}?cancelled=1`,
    });
    return session.url;
  }

  // Called when the customer comes back from Stripe Checkout.
  async function confirm(db, order, sessionId) {
    const session = await stripe.checkout.sessions.retrieve(String(sessionId));
    if (session.metadata?.order_id !== String(order.id)) return false;
    if (session.payment_status !== 'paid') return false;
    markPaid(db, order.id, 'stripe', String(session.payment_intent || session.id));
    return true;
  }

  // Optional webhook, for when the customer closes the tab before returning.
  function handleWebhook(db, rawBody, signature) {
    if (!webhookSecret) throw new Error('STRIPE_WEBHOOK_SECRET is not set');
    const event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    if (event.type === 'checkout.session.completed' && event.data.object.payment_status === 'paid') {
      const s = event.data.object;
      markPaid(db, Number(s.metadata?.order_id), 'stripe', String(s.payment_intent || s.id));
    }
    return event.type;
  }

  return { createSession, confirm, handleWebhook };
}

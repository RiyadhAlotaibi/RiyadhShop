/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// Cart drawer, cart page, checkout and order confirmation with payment.

import { get, post } from '../api.js';
import { state, cartSubtotal, shippingFor, setQty, removeFromCart, clearCart } from '../state.js';
import { t } from '../i18n.js';
import { esc, money, local, imgSrc, icon, date, toast, formData, setBusy, showError, $ } from '../ui.js';
import { navigate, requireLogin, closeCart } from '../app.js';

function lines(editable = true) {
  return state.cart.map((l) => `<div class="line">
    <a href="#/product/${esc(l.slug)}"><img src="${imgSrc(l.image)}" alt=""></a>
    <div><a class="name" href="#/product/${esc(l.slug)}">${esc(local(l, 'name'))}</a>
      <div class="small muted">${money(l.price_cents)}</div>
      ${editable ? `<div class="row" style="margin-top:8px;gap:10px"><div class="qty sm"><button data-q="${esc(l.slug)}" data-d="-1" aria-label="${esc(t('Decrease'))}">-</button><input value="${l.qty}" readonly aria-label="${esc(t('Quantity'))}"><button data-q="${esc(l.slug)}" data-d="1" aria-label="${esc(t('Increase'))}">+</button></div>
      <button class="remove" data-remove="${esc(l.slug)}">${esc(t('Remove'))}</button></div>` : `<div class="small muted">${esc(t('Qty'))}: ${l.qty}</div>`}
    </div>
    <b class="price">${money(l.price_cents * l.qty)}</b>
  </div>`).join('');
}

function totals() {
  const sub = cartSubtotal();
  const ship = shippingFor(sub);
  return `<div class="totals">
    <div><span>${esc(t('Subtotal'))}</span><span>${money(sub)}</span></div>
    <div><span>${esc(t('Shipping'))}</span><span>${ship ? money(ship) : esc(t('Free'))}</span></div>
    <div class="grand"><span>${esc(t('Total'))}</span><span>${money(sub + ship)}</span></div>
  </div>`;
}

function shipProgress() {
  const sub = cartSubtotal();
  const goal = state.config.freeShippingCents;
  const left = goal - sub;
  return `<div class="ship-progress">${left > 0 ? t('Add {amount} more for free shipping', { amount: money(left) }) : t('You have unlocked free shipping')}
    <i><b style="width:${Math.min(100, (sub / goal) * 100)}%"></b></i></div>`;
}

function bindLines(root, rerender) {
  root.addEventListener('click', (e) => {
    const q = e.target.closest('[data-q]');
    if (q) {
      const line = state.cart.find((l) => l.slug === q.dataset.q);
      if (line) setQty(line.slug, line.qty + Number(q.dataset.d));
      rerender();
    }
    const r = e.target.closest('[data-remove]');
    if (r) { removeFromCart(r.dataset.remove); rerender(); }
  });
}

// ------------------------------------------------------------ drawer

export function renderDrawer(drawer) {
  const empty = !state.cart.length;
  drawer.innerHTML = `<div class="drawer-head"><h3>${esc(t('Your cart'))}</h3><button class="icon-btn" data-close-cart aria-label="${esc(t('Close'))}">${icon('close')}</button></div>
    <div class="drawer-body">${empty
    ? `<div class="empty" style="margin-top:24px;border:0">${icon('bag')}<b>${esc(t('Your cart is empty'))}</b>${esc(t('Find something you love in the shop.'))}</div>`
    : shipProgress() + lines()}</div>
    ${empty ? `<div class="drawer-foot"><a class="btn block" href="#/shop" data-close-cart>${esc(t('Start shopping'))}</a></div>`
    : `<div class="drawer-foot">${totals()}<div class="stack" style="margin-top:18px">
      <a class="btn block lg" href="#/checkout" data-close-cart>${esc(t('Checkout'))}</a>
      <a class="btn block ghost" href="#/cart" data-close-cart>${esc(t('View cart'))}</a></div></div>`}`;
}

export function bindDrawer(drawer) {
  bindLines(drawer, () => renderDrawer(drawer));
  drawer.addEventListener('click', (e) => { if (e.target.closest('[data-close-cart]')) closeCart(); });
}

// ------------------------------------------------------------ cart page

export function viewCart(main) {
  const render = () => {
    main.innerHTML = `<div class="container">
      <div class="page-head"><h1>${esc(t('Shopping cart'))}</h1></div>
      ${state.cart.length ? `<div class="checkout-layout">
        <div>${shipProgress()}<div id="lines">${lines()}</div></div>
        <aside class="summary"><h3>${esc(t('Order summary'))}</h3>${totals()}
          <a class="btn block lg" style="margin-top:20px" href="#/checkout">${esc(t('Checkout'))}</a>
          <a class="btn block ghost" style="margin-top:10px" href="#/shop">${esc(t('Continue shopping'))}</a></aside>
      </div>` : `<div class="empty" style="margin-bottom:80px">${icon('bag')}<b>${esc(t('Your cart is empty'))}</b>${esc(t('Find something you love in the shop.'))}
        <div style="margin-top:16px"><a class="btn" href="#/shop">${esc(t('Start shopping'))}</a></div></div>`}
    </div>`;
  };
  render();
  bindLines(main, render);
}

// ------------------------------------------------------------ checkout

export function viewCheckout(main) {
  if (!requireLogin('/checkout')) return;
  if (!state.cart.length) { navigate('#/cart'); return; }
  main.innerHTML = `<div class="container">
    <div class="page-head"><h1>${esc(t('Checkout'))}</h1></div>
    <div class="checkout-layout">
      <div>
        <div class="steps"><span class="on"><i>1</i>${esc(t('Shipping'))}</span><hr><span><i>2</i>${esc(t('Payment'))}</span><hr><span><i>3</i>${esc(t('Done'))}</span></div>
        <form id="ship-form" class="form-grid">
          <div class="field"><label for="f-name">${esc(t('Full name'))}</label><input class="input" id="f-name" name="name" required minlength="2" value="${esc(state.user.name)}" autocomplete="name"></div>
          <div class="field"><label for="f-phone">${esc(t('Phone'))}</label><input class="input" id="f-phone" name="phone" required minlength="6" placeholder="+966 5X XXX XXXX" autocomplete="tel"></div>
          <div class="field"><label for="f-city">${esc(t('City'))}</label><input class="input" id="f-city" name="city" required minlength="2" placeholder="${esc(t('Riyadh'))}" autocomplete="address-level2"></div>
          <div class="field"><label for="f-country">${esc(t('Country'))}</label><input class="input" id="f-country" value="${esc(t('Saudi Arabia'))}" disabled></div>
          <div class="field full"><label for="f-address">${esc(t('Address'))}</label><input class="input" id="f-address" name="address" required minlength="5" placeholder="${esc(t('Street, building, district'))}" autocomplete="street-address"></div>
          <div class="full"><button class="btn lg block">${esc(t('Continue to payment'))} ${icon('arrow')}</button></div>
        </form>
      </div>
      <aside class="summary"><h3>${esc(t('Order summary'))}</h3>${lines(false)}<div style="margin-top:12px">${totals()}</div></aside>
    </div></div>`;
  $('#ship-form', main).addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter || e.target.querySelector('button');
    setBusy(btn, true);
    try {
      const order = await post('/orders', { items: state.cart.map((l) => ({ slug: l.slug, qty: l.qty })), shipping: formData(e.target) });
      clearCart();
      navigate(`#/order/${order.id}`);
    } catch (err) { showError(e.target, err); setBusy(btn, false); }
  });
}

// ------------------------------------------------------------ order + payment

const FLOW = ['paid', 'shipped', 'delivered'];

export async function viewOrder(main, { params, query }) {
  if (!requireLogin(`/order/${params[0]}`)) return;
  if (query.session_id) {
    main.innerHTML = `<div class="container order-hero"><p class="muted">${esc(t('Confirming your payment'))}...</p></div>`;
    try { await post(`/orders/${params[0]}/confirm-stripe`, { sessionId: query.session_id }); } catch (err) { toast(t(err.message), 'error'); }
    navigate(`#/order/${params[0]}`, { replace: true });
    return;
  }
  if (query.cancelled) toast(t('Payment was cancelled. You can try again.'), 'error');
  const o = await get(`/orders/${params[0]}`);
  const pending = o.status === 'pending';
  const step = FLOW.indexOf(o.status);

  main.innerHTML = `<div class="container" style="padding-bottom:80px">
    <div class="order-hero">
      ${pending ? `<div class="steps" style="justify-content:center"><span><i>${icon('check')}</i>${esc(t('Shipping'))}</span><hr><span class="on"><i>2</i>${esc(t('Payment'))}</span><hr><span><i>3</i>${esc(t('Done'))}</span></div>
        <h1>${esc(t('Complete your payment'))}</h1><p class="muted" style="margin-top:8px">${esc(t('Order #{id} is reserved for you.', { id: o.id }))}</p>`
    : o.status === 'cancelled' ? `<h1>${esc(t('Order cancelled'))}</h1><p class="muted" style="margin-top:8px">${esc(t('Order #{id}', { id: o.id }))}</p>`
      : `<div class="ok">${icon('check')}</div><h1>${esc(t('Thank you for your order'))}</h1><p class="muted" style="margin-top:8px">${esc(t('Order #{id} was placed on {date}.', { id: o.id, date: date(o.created_at) }))}</p>`}
    </div>
    ${!pending && o.status !== 'cancelled' ? `<div class="timeline">
      ${[['paid', t('Paid')], ['shipped', t('Shipped')], ['delivered', t('Delivered')]].map(([, l], i) => `<div class="${i <= step ? 'done' : ''}"><i>${i <= step ? icon('check') : ''}</i>${esc(l)}</div>`).join('')}
    </div>` : ''}
    <div class="checkout-layout">
      <div id="pay-area">${pending ? paymentArea(o) : `<div class="box stack">
        <b>${esc(t('Delivery details'))}</b>
        <div class="muted">${esc(o.ship_name)}<br>${esc(o.ship_address)}, ${esc(o.ship_city)}<br>${esc(o.ship_phone)}</div>
        <div class="row small muted">${icon('card')} ${esc(o.payment_method === 'stripe' ? 'Stripe' : t('Demo payment'))} - ${esc(o.payment_ref || '')}</div>
        <div class="row wrap"><a class="btn ghost" href="#/account/orders">${esc(t('View my orders'))}</a><a class="btn" href="#/shop">${esc(t('Continue shopping'))}</a></div>
      </div>`}</div>
      <aside class="summary"><div class="row"><h3>${esc(t('Order #{id}', { id: o.id }))}</h3><span class="spacer"></span><span class="status ${o.status}">${esc(t(o.status))}</span></div>
        ${o.items.map((it) => `<div class="line"><img src="${imgSrc(it.image)}" alt=""><div><div class="name">${esc(it.name)}</div><div class="small muted">${esc(t('Qty'))}: ${it.qty}</div></div><b class="price">${money(it.price_cents * it.qty)}</b></div>`).join('')}
        <div class="totals" style="margin-top:12px">
          <div><span>${esc(t('Subtotal'))}</span><span>${money(o.subtotal_cents)}</span></div>
          <div><span>${esc(t('Shipping'))}</span><span>${o.shipping_cents ? money(o.shipping_cents) : esc(t('Free'))}</span></div>
          <div class="grand"><span>${esc(t('Total'))}</span><span>${money(o.total_cents)}</span></div>
        </div></aside>
    </div></div>`;

  if (pending) bindPayment(main, o, params);
}

function paymentArea(o) {
  const { stripe, demoPayments } = state.config;
  return `<div class="stack">
    ${stripe ? `<div class="box stack"><b>${esc(t('Pay securely with Stripe'))}</b>
      <p class="small muted">${esc(t('You will be redirected to Stripe Checkout (test mode) and brought back here after paying.'))}</p>
      <button class="btn lg block" id="pay-stripe">${icon('card')}${esc(t('Pay {amount} with Stripe', { amount: money(o.total_cents) }))}</button></div>` : ''}
    ${demoPayments ? `<form class="box stack" id="demo-pay">
      <b>${esc(t('Card payment'))}</b>
      <div class="form-note">${t('Demo payment: no real money is charged. Use <code>4242 4242 4242 4242</code> to succeed or <code>4000 0000 0000 0002</code> to see a declined card.')}</div>
      <div class="pay-card"><div class="row"><span>RiyadhShop</span>${icon('card')}</div><div class="num" id="card-preview">4242 4242 4242 4242</div><div class="row"><span>${esc(o.ship_name)}</span><span id="exp-preview">12/30</span></div></div>
      <div class="form-grid">
        <div class="field full"><label for="c-num">${esc(t('Card number'))}</label><input class="input" id="c-num" name="cardNumber" inputmode="numeric" autocomplete="off" value="4242 4242 4242 4242" required dir="ltr"></div>
        <div class="field"><label for="c-exp">${esc(t('Expiry (MM/YY)'))}</label><input class="input" id="c-exp" name="expiry" value="12/30" required dir="ltr" autocomplete="off"></div>
        <div class="field"><label for="c-cvc">${esc(t('CVC'))}</label><input class="input" id="c-cvc" name="cvc" value="123" required inputmode="numeric" dir="ltr" autocomplete="off"></div>
      </div>
      <button class="btn lg block">${esc(t('Pay {amount}', { amount: money(o.total_cents) }))}</button>
    </form>` : ''}
    <button class="link small muted" style="border:0;background:none;align-self:flex-start" id="cancel-order">${esc(t('Cancel this order'))}</button>
  </div>`;
}

function bindPayment(main, o, params) {
  $('#pay-stripe', main)?.addEventListener('click', async (e) => {
    setBusy(e.currentTarget, true);
    try {
      const { url } = await post(`/orders/${o.id}/stripe-session`);
      window.location.href = url;
    } catch (err) { toast(t(err.message), 'error'); setBusy(e.currentTarget, false); }
  });
  const form = $('#demo-pay', main);
  if (form) {
    const num = $('#c-num', form);
    num.addEventListener('input', () => {
      num.value = num.value.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
      $('#card-preview', main).textContent = num.value || '0000 0000 0000 0000';
    });
    $('#c-exp', form).addEventListener('input', (e) => { $('#exp-preview', main).textContent = e.target.value; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button.btn');
      setBusy(btn, true);
      try {
        await post(`/orders/${o.id}/pay-demo`, formData(form));
        toast(t('Payment successful'));
        window.scrollTo({ top: 0, behavior: 'smooth' });
        viewOrder(main, { params, query: {} });
      } catch (err) { showError(form, err); setBusy(btn, false); }
    });
  }
  $('#cancel-order', main).addEventListener('click', async () => {
    await post(`/orders/${o.id}/cancel`);
    toast(t('Order cancelled'));
    viewOrder(main, { params, query: {} });
  });
}

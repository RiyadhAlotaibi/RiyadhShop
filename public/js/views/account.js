/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// Sign in, sign up and the customer account area.

import { get, post, put } from '../api.js';
import { state, setUser } from '../state.js';
import { t } from '../i18n.js';
import { esc, money, icon, date, toast, formData, setBusy, showError, $ } from '../ui.js';
import { navigate, requireLogin, logout } from '../app.js';
import { productCard, bindCards } from './store.js';

const safeNext = (next) => (typeof next === 'string' && /^\/[\w\-/]*$/.test(next) ? next : '/');

export function viewLogin(main, { query }) {
  if (state.user) { navigate('#' + safeNext(query.next)); return; }
  main.innerHTML = `<div class="container auth-wrap"><div class="auth-card">
    <h1>${esc(t('Welcome back'))}</h1><p class="muted">${esc(t('Sign in to track orders, like products and write reviews.'))}</p>
    <form id="login-form" class="stack">
      <div class="field"><label for="l-email">${esc(t('Email'))}</label><input class="input" id="l-email" name="email" type="email" required autocomplete="email"></div>
      <div class="field"><label for="l-pass">${esc(t('Password'))}</label><input class="input" id="l-pass" name="password" type="password" required autocomplete="current-password"></div>
      <button class="btn lg block">${esc(t('Sign in'))}</button>
      <div class="form-note">${t('Demo accounts: admin <code>admin@riyadhshop.test</code> / <code>admin1234</code>, customer <code>customer@riyadhshop.test</code> / <code>customer1234</code>.')}
        <div class="row wrap" style="margin-top:10px"><button type="button" class="btn sm ghost" data-demo="admin">${esc(t('Use admin demo'))}</button><button type="button" class="btn sm ghost" data-demo="customer">${esc(t('Use customer demo'))}</button></div></div>
      <p class="center muted small">${esc(t('New here?'))} <a class="link" href="#/register${query.next ? '?next=' + encodeURIComponent(query.next) : ''}">${esc(t('Create an account'))}</a></p>
    </form></div></div>`;
  const form = $('#login-form', main);
  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-demo]');
    if (!b) return;
    form.email.value = b.dataset.demo === 'admin' ? 'admin@riyadhshop.test' : 'customer@riyadhshop.test';
    form.password.value = b.dataset.demo === 'admin' ? 'admin1234' : 'customer1234';
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button.btn.lg');
    setBusy(btn, true);
    try {
      const { user } = await post('/auth/login', formData(form));
      setUser(user);
      toast(t('Welcome, {name}', { name: user.name }));
      navigate('#' + (query.next ? safeNext(query.next) : user.role === 'admin' ? '/admin' : '/'));
    } catch (err) { showError(form, err); setBusy(btn, false); }
  });
}

export function viewRegister(main, { query }) {
  if (state.user) { navigate('#/'); return; }
  main.innerHTML = `<div class="container auth-wrap"><div class="auth-card">
    <h1>${esc(t('Create your account'))}</h1><p class="muted">${esc(t('It takes less than a minute.'))}</p>
    <form id="reg-form" class="stack">
      <div class="field"><label for="r-name">${esc(t('Full name'))}</label><input class="input" id="r-name" name="name" required minlength="2" maxlength="80" autocomplete="name"></div>
      <div class="field"><label for="r-email">${esc(t('Email'))}</label><input class="input" id="r-email" name="email" type="email" required autocomplete="email"></div>
      <div class="field"><label for="r-pass">${esc(t('Password'))}</label><input class="input" id="r-pass" name="password" type="password" required minlength="8" autocomplete="new-password">
        <span class="small muted">${esc(t('At least 8 characters.'))}</span></div>
      <button class="btn lg block">${esc(t('Create account'))}</button>
      <p class="center muted small">${esc(t('Already have an account?'))} <a class="link" href="#/login${query.next ? '?next=' + encodeURIComponent(query.next) : ''}">${esc(t('Sign in'))}</a></p>
    </form></div></div>`;
  const form = $('#reg-form', main);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button.btn');
    setBusy(btn, true);
    try {
      const { user } = await post('/auth/register', formData(form));
      setUser(user);
      toast(t('Your account is ready'));
      navigate('#' + safeNext(query.next));
    } catch (err) { showError(form, err); setBusy(btn, false); }
  });
}

export async function viewAccount(main, { params }) {
  if (!requireLogin('/account')) return;
  const tab = params[0] || 'orders';
  const nav = [['orders', t('My orders'), 'receipt'], ['likes', t('Liked products'), 'heart'], ['profile', t('Profile'), 'user']];
  main.innerHTML = `<div class="container">
    <div class="page-head"><h1>${esc(t('Hello, {name}', { name: state.user.name.split(' ')[0] }))}</h1><p class="muted" style="margin-top:6px">${esc(state.user.email)}</p></div>
    <div class="account-layout">
      <nav class="side-nav">${nav.map(([k, l, i]) => `<a href="#/account/${k}" class="${tab === k ? 'active' : ''}">${icon(i)}${esc(l)}</a>`).join('')}
        ${state.user.role === 'admin' ? `<a href="#/admin">${icon('grid')}${esc(t('Admin panel'))}</a>` : ''}
        <button id="logout">${icon('logout')}${esc(t('Sign out'))}</button></nav>
      <div id="account-body"></div>
    </div></div>`;
  $('#logout', main).addEventListener('click', logout);
  const body = $('#account-body', main);

  if (tab === 'orders') {
    const orders = await get('/orders');
    body.innerHTML = orders.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>${esc(t('Order'))}</th><th>${esc(t('Date'))}</th><th>${esc(t('Items'))}</th><th>${esc(t('Status'))}</th><th>${esc(t('Total'))}</th></tr></thead>
      <tbody>${orders.map((o) => `<tr class="clickable" data-href="#/order/${o.id}"><td><a class="link" href="#/order/${o.id}">#${o.id}</a></td><td>${date(o.created_at)}</td><td>${o.item_count}</td>
        <td><span class="status ${o.status}">${esc(t(o.status))}</span></td><td class="num">${money(o.total_cents)}</td></tr>`).join('')}</tbody></table></div>`
      : `<div class="empty">${icon('receipt')}<b>${esc(t('No orders yet'))}</b>${esc(t('When you place an order it will appear here.'))}<div style="margin-top:16px"><a class="btn" href="#/shop">${esc(t('Start shopping'))}</a></div></div>`;
    body.addEventListener('click', (e) => { const tr = e.target.closest('[data-href]'); if (tr && !e.target.closest('a')) navigate(tr.dataset.href); });
  } else if (tab === 'likes') {
    const products = await get('/me/likes');
    body.innerHTML = products.length ? `<div class="grid cols-3">${products.map(productCard).join('')}</div>`
      : `<div class="empty">${icon('heart')}<b>${esc(t('No liked products yet'))}</b>${esc(t('Tap the heart on any product to save it here.'))}</div>`;
    bindCards(body, products);
  } else {
    body.innerHTML = `<form id="profile-form" class="stack" style="max-width:520px">
      <div class="field"><label for="p-name">${esc(t('Full name'))}</label><input class="input" id="p-name" name="name" required minlength="2" value="${esc(state.user.name)}"></div>
      <div class="field"><label>${esc(t('Email'))}</label><input class="input" value="${esc(state.user.email)}" disabled></div>
      <h3 style="margin-top:24px;font-size:16px">${esc(t('Change password'))}</h3>
      <div class="field"><label for="p-cur">${esc(t('Current password'))}</label><input class="input" id="p-cur" name="currentPassword" type="password" autocomplete="current-password"></div>
      <div class="field"><label for="p-new">${esc(t('New password'))}</label><input class="input" id="p-new" name="newPassword" type="password" minlength="8" autocomplete="new-password"></div>
      <div><button class="btn">${esc(t('Save changes'))}</button></div>
    </form>`;
    const form = $('#profile-form', body);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const { user } = await put('/me', formData(form));
        setUser(user);
        toast(t('Profile updated'));
        form.currentPassword.value = '';
        form.newPassword.value = '';
      } catch (err) { showError(form, err); }
    });
  }
}

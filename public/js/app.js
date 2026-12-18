/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// App shell: header, footer, cart drawer and a small hash router.

import { post, resetDemo } from './api.js';
import { state, bootstrap, onChange, cartCount, setUser } from './state.js';
import { t, lang, setLang, applyDir } from './i18n.js';
import { esc, icon, toast, $ } from './ui.js';
import { viewHome, viewShop, viewProduct } from './views/store.js';
import { viewCart, viewCheckout, viewOrder, renderDrawer, bindDrawer } from './views/checkout.js';
import { viewLogin, viewRegister, viewAccount } from './views/account.js';
import { viewAdmin } from './views/admin.js';

const routes = [
  [/^\/$/, viewHome],
  [/^\/shop$/, viewShop],
  [/^\/product\/([^/]+)$/, viewProduct],
  [/^\/cart$/, viewCart],
  [/^\/checkout$/, viewCheckout],
  [/^\/order\/(\d+)$/, viewOrder],
  [/^\/login$/, viewLogin],
  [/^\/register$/, viewRegister],
  [/^\/account(?:\/(\w+))?$/, viewAccount],
  [/^\/admin(?:\/(\w+))?$/, viewAdmin, 'admin'],
];

function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  return { path: path || '/', query: Object.fromEntries(new URLSearchParams(qs)) };
}

export function navigate(hash, { replace = false } = {}) {
  if (replace) { history.replaceState(null, '', hash); render(); return; }
  if (location.hash === hash) render(); else location.hash = hash;
}

// Sends guests to the sign-in page and remembers where they were going.
export function requireLogin(next) {
  if (state.user) return true;
  const target = next || parseHash().path;
  navigate(`#/login?next=${encodeURIComponent(target)}`);
  toast(t('Please sign in first'));
  return false;
}

export async function logout() {
  await post('/auth/logout');
  setUser(null);
  toast(t('You have been signed out'));
  navigate('#/');
}

export function toggleLang() {
  setLang(lang() === 'ar' ? 'en' : 'ar');
  shell = null;
  render();
}

export function openCart() {
  renderDrawer($('#drawer'));
  $('#drawer').classList.add('open');
  $('#overlay').classList.add('open');
  $('#drawer').setAttribute('aria-hidden', 'false');
}

export function closeCart() {
  $('#drawer')?.classList.remove('open');
  $('#overlay')?.classList.remove('open');
  $('#drawer')?.setAttribute('aria-hidden', 'true');
}

// ------------------------------------------------------------ shell

let shell = null; // 'store' | 'admin' | null

function storeShell(app) {
  const demo = state.config.mode === 'static';
  app.innerHTML = `
    ${demo ? `<div class="demo-ribbon">${esc(t('Live demo running fully in your browser. Data is saved on this device only.'))} <button class="link" id="reset-demo" style="border:0;background:none;color:inherit;cursor:pointer">${esc(t('Reset demo'))}</button></div>` : ''}
    <div class="announce">${esc(t('Free shipping across Saudi Arabia on orders over SAR 300'))}</div>
    <header class="header" id="header"><div class="container header-inner">
      <a class="logo" href="#/" aria-label="RiyadhShop"><span class="logo-mark">R</span>RiyadhShop</a>
      <nav class="nav" id="nav">
        <a href="#/shop" data-nav="/shop">${esc(t('Shop'))}</a>
        <a href="#/shop?category=audio" data-cat="audio">${esc(t('Audio'))}</a>
        <a href="#/shop?category=watches-eyewear" data-cat="watches-eyewear">${esc(t('Watches'))}</a>
        <a href="#/shop?category=home-living" data-cat="home-living">${esc(t('Home'))}</a>
        <a href="#/shop?category=kitchen-coffee" data-cat="kitchen-coffee">${esc(t('Coffee'))}</a>
      </nav>
      <div class="header-actions">
        <form class="search-box" id="search" role="search"><span>${icon('search')}</span><input name="q" placeholder="${esc(t('Search'))}" aria-label="${esc(t('Search products'))}"></form>
        <button class="icon-btn lang-btn" id="lang" aria-label="${esc(t('Change language'))}">${lang() === 'ar' ? 'EN' : 'عربي'}</button>
        <a class="icon-btn hide-sm" id="likes-link" href="#/account/likes" aria-label="${esc(t('Liked products'))}">${icon('heart')}</a>
        <a class="icon-btn" id="account-link" href="#/account" aria-label="${esc(t('Account'))}">${icon('user')}</a>
        <button class="icon-btn" id="cart-btn" aria-label="${esc(t('Cart'))}">${icon('bag')}<span class="badge-count hidden" id="cart-count">0</span></button>
        <button class="icon-btn menu-btn" id="menu-btn" aria-label="${esc(t('Menu'))}" aria-expanded="false">${icon('menu')}</button>
      </div>
    </div>
    <nav class="mobile-nav" id="mobile-nav">
      <form id="m-search"><input class="input" name="q" placeholder="${esc(t('Search products'))}" aria-label="${esc(t('Search products'))}"></form>
      <a href="#/shop">${esc(t('Shop all'))}</a><a href="#/shop?category=audio">${esc(t('Audio'))}</a><a href="#/shop?category=watches-eyewear">${esc(t('Watches & Eyewear'))}</a>
      <a href="#/shop?category=home-living">${esc(t('Home & Living'))}</a><a href="#/shop?category=bags-travel">${esc(t('Bags & Travel'))}</a><a href="#/shop?category=kitchen-coffee">${esc(t('Kitchen & Coffee'))}</a>
      <a href="#/account/likes">${esc(t('Liked products'))}</a><a href="#/account" id="m-account">${esc(t('Account'))}</a>
    </nav></header>
    <main id="main"></main>
    <footer class="footer"><div class="container">
      <div class="footer-grid">
        <div><a class="logo" href="#/"><span class="logo-mark">R</span>RiyadhShop</a>
          <p class="muted" style="margin-top:14px;max-width:340px">${esc(t('Thoughtful objects for everyday living. An open-source store you can download, run and make your own.'))}</p>
          <form class="newsletter" id="newsletter"><input class="input" type="email" required placeholder="${esc(t('Your email'))}" aria-label="${esc(t('Your email'))}"><button class="btn">${esc(t('Join'))}</button></form></div>
        <div><h5>${esc(t('Shop'))}</h5><ul><li><a href="#/shop">${esc(t('All products'))}</a></li><li><a href="#/shop?sort=new">${esc(t('New arrivals'))}</a></li><li><a href="#/shop?sort=rating">${esc(t('Top rated'))}</a></li><li><a href="#/shop?sort=popular">${esc(t('Most liked'))}</a></li></ul></div>
        <div><h5>${esc(t('Account'))}</h5><ul><li><a href="#/account/orders">${esc(t('My orders'))}</a></li><li><a href="#/account/likes">${esc(t('Liked products'))}</a></li><li><a href="#/cart">${esc(t('Cart'))}</a></li><li><a href="#/admin">${esc(t('Admin panel'))}</a></li></ul></div>
        <div><h5>${esc(t('Project'))}</h5><ul><li><a href="https://github.com/RiyadhAlotaibi/RiyadhShop" target="_blank" rel="noopener">${esc(t('Source code'))}</a></li><li><a href="https://github.com/RiyadhAlotaibi" target="_blank" rel="noopener">Riyadh Alotaibi</a></li><li><a href="https://unsplash.com" target="_blank" rel="noopener">${esc(t('Photos from Unsplash'))}</a></li></ul></div>
      </div>
      <div class="bottom"><span>${esc(t('© 2026 RiyadhShop. Open source under the MIT License.'))}</span><span>${esc(t('Demo store, no real orders are shipped.'))}</span></div>
    </div></footer>
    <div class="overlay" id="overlay"></div>
    <aside class="drawer" id="drawer" aria-hidden="true" aria-label="${esc(t('Your cart'))}"></aside>`;

  const header = $('#header');
  window.addEventListener('scroll', () => header.classList.toggle('scrolled', window.scrollY > 8), { passive: true });
  $('#lang').addEventListener('click', toggleLang);
  $('#cart-btn').addEventListener('click', openCart);
  $('#overlay').addEventListener('click', closeCart);
  bindDrawer($('#drawer'));
  $('#menu-btn').addEventListener('click', (e) => {
    const open = $('#mobile-nav').classList.toggle('open');
    e.currentTarget.setAttribute('aria-expanded', open);
  });
  $('#mobile-nav').addEventListener('click', (e) => { if (e.target.closest('a')) $('#mobile-nav').classList.remove('open'); });
  const search = (e) => {
    e.preventDefault();
    const q = new FormData(e.target).get('q').trim();
    $('#mobile-nav').classList.remove('open');
    navigate('#/shop' + (q ? '?q=' + encodeURIComponent(q) : ''));
  };
  $('#search').addEventListener('submit', search);
  $('#m-search').addEventListener('submit', search);
  $('#newsletter').addEventListener('submit', (e) => { e.preventDefault(); e.target.reset(); toast(t('Thanks for subscribing')); });
  $('#reset-demo')?.addEventListener('click', async () => {
    await resetDemo();
    localStorage.removeItem('rs_cart_v1');
    location.hash = '#/';
    location.reload();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCart(); });
}

function updateHeader() {
  const count = cartCount();
  const badge = $('#cart-count');
  if (badge) { badge.textContent = count; badge.classList.toggle('hidden', !count); }
  const account = $('#account-link');
  if (account) account.href = state.user ? '#/account' : '#/login';
  const { path, query } = parseHash();
  document.querySelectorAll('#nav a').forEach((a) => {
    a.classList.toggle('active', a.dataset.cat ? query.category === a.dataset.cat : (a.dataset.nav === path && !query.category));
  });
}

// ------------------------------------------------------------ render

let renderId = 0;

async function render() {
  const id = ++renderId;
  const app = $('#app');
  const { path, query } = parseHash();
  const match = routes.map(([re, view, kind]) => ({ m: re.exec(path), view, kind })).find((r) => r.m);
  closeCart();
  document.title = 'RiyadhShop - ' + t('Thoughtful objects for everyday living');

  if (match?.kind === 'admin') {
    if (!state.user) { requireLogin(path); return; }
    if (state.user.role !== 'admin') {
      if (shell !== 'store') { storeShell(app); shell = 'store'; }
      $('#main').innerHTML = `<div class="container"><div class="empty" style="margin:60px 0">${icon('shield')}<b>${esc(t('Admins only'))}</b>${esc(t('This area is for store staff. Sign in with an admin account to continue.'))}</div></div>`;
      updateHeader();
      return;
    }
    shell = 'admin';
    try { await match.view(app, { params: match.m.slice(1), query }); } catch (err) { showFailure(app, err); }
    window.scrollTo(0, 0);
    return;
  }

  if (shell !== 'store') { storeShell(app); shell = 'store'; }
  updateHeader();
  // A fresh <main> per page, so listeners from the previous page are dropped.
  const old = $('#main');
  const main = document.createElement('main');
  main.id = 'main';
  main.className = 'page-enter';
  old.replaceWith(main);
  window.scrollTo(0, 0);
  if (!match) {
    main.innerHTML = `<div class="container"><div class="empty" style="margin:60px 0"><b>${esc(t('Page not found'))}</b><div style="margin-top:16px"><a class="btn" href="#/">${esc(t('Back to home'))}</a></div></div></div>`;
    return;
  }
  try {
    await match.view(main, { params: match.m.slice(1), query });
  } catch (err) {
    if (id === renderId) showFailure(main, err);
  }
}

function showFailure(el, err) {
  console.error(err);
  const notFound = err?.status === 404;
  el.innerHTML = `<div class="container"><div class="empty" style="margin:60px 0"><b>${esc(notFound ? t('Page not found') : t('Something went wrong'))}</b>${esc(t(err?.message || ''))}
    <div style="margin-top:16px"><a class="btn" href="#/">${esc(t('Back to home'))}</a></div></div></div>`;
}

async function start() {
  applyDir();
  try {
    await bootstrap();
  } catch (err) {
    console.error(err);
    $('#app').innerHTML = `<div class="container"><div class="empty" style="margin:80px 0"><b>${esc(t('The store could not start'))}</b>${esc(err.message)}</div></div>`;
    return;
  }
  onChange(updateHeader);
  window.addEventListener('hashchange', render);
  render();
}

start();

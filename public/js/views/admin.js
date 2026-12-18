/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// Admin panel: dashboard, products, categories, orders, customers, reviews
// and comments. Every call is also protected by the API's admin guard.

import { get, post, put, del } from '../api.js';
import { state } from '../state.js';
import { t, lang } from '../i18n.js';
import { esc, money, local, imgSrc, icon, stars, date, toast, modal, confirmDialog, formData, setBusy, showError, readImage, $ } from '../ui.js';
import { logout, toggleLang } from '../app.js';

const SECTIONS = [
  ['dashboard', 'Dashboard', 'chart'],
  ['products', 'Products', 'box'],
  ['categories', 'Categories', 'tag'],
  ['orders', 'Orders', 'receipt'],
  ['customers', 'Customers', 'users'],
  ['reviews', 'Reviews', 'star'],
  ['comments', 'Comments', 'chat'],
];
const STATUSES = ['pending', 'paid', 'shipped', 'delivered', 'cancelled'];

export async function viewAdmin(root, { params, query }) {
  const section = SECTIONS.some(([k]) => k === params[0]) ? params[0] : 'dashboard';
  root.innerHTML = `<div class="admin-shell">
    <aside class="admin-side" id="admin-side">
      <a class="logo" href="#/"><span class="logo-mark">R</span>RiyadhShop<span class="light">${esc(t('Admin'))}</span></a>
      <nav class="side-nav">${SECTIONS.map(([k, l, i]) => `<a href="#/admin/${k}" class="${k === section ? 'active' : ''}">${icon(i)}${esc(t(l))}</a>`).join('')}</nav>
      <div class="foot side-nav">
        <a href="#/">${icon('store')}${esc(t('View store'))}</a>
        <button id="admin-lang">${icon('globe')}${lang() === 'ar' ? 'English' : 'العربية'}</button>
        <button id="admin-logout">${icon('logout')}${esc(t('Sign out'))}</button>
      </div>
    </aside>
    <div>
      <div class="admin-mobile-bar"><button class="icon-btn" id="admin-menu" aria-label="${esc(t('Menu'))}">${icon('menu')}</button><b>${esc(t(SECTIONS.find(([k]) => k === section)[1]))}</b></div>
      <main class="admin-main page-enter" id="admin-main"></main>
    </div>
  </div>`;
  $('#admin-logout', root).addEventListener('click', logout);
  $('#admin-lang', root).addEventListener('click', toggleLang);
  $('#admin-menu', root).addEventListener('click', () => $('#admin-side', root).classList.toggle('open'));
  const main = $('#admin-main', root);
  const views = { dashboard, products, categories, orders, customers, reviews, comments };
  await views[section](main, query);
}

// Replaces the element with an empty clone so re-renders never stack listeners.
function fresh(el) {
  const n = el.cloneNode(false);
  el.replaceWith(n);
  return n;
}

const head = (title, actions = '') => `<div class="admin-top"><h1>${esc(t(title))}</h1><span class="spacer"></span>${actions}</div>`;

// ------------------------------------------------------------ dashboard

async function dashboard(main) {
  main = fresh(main);
  const s = await get('/admin/stats');
  const max = Math.max(1, ...s.by_day.map((d) => d.cents));
  const W = 700; const H = 200; const bw = W / s.by_day.length;
  const fmtDay = (d) => new Date(d).toLocaleDateString(lang() === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short' });
  const bars = s.by_day.map((d, i) => {
    const h = Math.max(2, (d.cents / max) * (H - 10));
    return `<rect class="bar-rect" x="${i * bw + 6}" y="${H - h}" width="${bw - 12}" height="${h}" rx="5"><title>${esc(fmtDay(d.date))}: ${esc(money(d.cents))} (${d.orders})</title></rect>`;
  }).join('');
  const labels = s.by_day.map((d, i) => `<span>${i % 2 === 0 ? esc(fmtDay(d.date)) : ''}</span>`).join('');
  const last14 = s.by_day.reduce((n, d) => n + d.cents, 0);

  main.innerHTML = `${head('Dashboard', `<a class="btn sm ghost" href="#/admin/orders?status=paid">${esc(t('{n} orders to ship', { n: s.to_ship }))}</a><a class="btn sm" href="#/admin/products?new=1">${icon('plus')}${esc(t('New product'))}</a>`)}
    <div class="kpis">
      <div class="kpi"><span>${esc(t('Revenue'))}</span><b>${money(s.revenue_cents)}</b><small>${esc(t('{n} paid orders', { n: s.paid_orders }))}</small></div>
      <div class="kpi"><span>${esc(t('Average order'))}</span><b>${money(s.avg_order_cents)}</b><small>${esc(t('Last 14 days: {amount}', { amount: money(last14) }))}</small></div>
      <div class="kpi"><span>${esc(t('Orders'))}</span><b>${s.orders_total}</b><small>${esc(t('{n} awaiting payment', { n: s.orders_pending }))}</small></div>
      <div class="kpi"><span>${esc(t('Customers'))}</span><b>${s.customers}</b><small>${esc(t('{n} reviews, {r} average', { n: s.reviews, r: Number(s.avg_rating).toFixed(1) }))}</small></div>
    </div>
    <div class="dash-grid">
      <div class="panel chart"><h3>${esc(t('Sales, last 14 days'))}<span class="small muted">${money(last14)}</span></h3><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(t('Sales, last 14 days'))}">${bars}</svg><div class="chart-labels">${labels}</div></div>
      <div class="panel"><h3>${esc(t('Top products'))}</h3>${s.top_products.map((p) => `<div class="list-row"><img src="${imgSrc(p.image)}" alt=""><div class="grow"><b>${esc(p.name)}</b><span class="small muted">${esc(t('{n} sold', { n: p.units }))}</span></div><span class="num small">${money(p.cents)}</span></div>`).join('')}</div>
    </div>
    <div class="dash-grid">
      <div class="panel"><h3>${esc(t('Recent orders'))}<a class="small link" href="#/admin/orders">${esc(t('View all'))}</a></h3>
        <div class="table-wrap" style="border:0"><table class="table"><tbody>${s.recent_orders.map((o) => `<tr class="clickable" data-order="${o.id}"><td>#${o.id}</td><td>${esc(o.customer)}</td><td class="small muted">${date(o.created_at)}</td><td><span class="status ${o.status}">${esc(t(o.status))}</span></td><td class="num">${money(o.total_cents)}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="panel"><h3>${esc(t('Low stock'))}</h3>${s.low_stock.length ? s.low_stock.map((p) => `<div class="list-row"><img src="${imgSrc(p.image)}" alt=""><div class="grow"><b>${esc(p.name_en)}</b></div><span class="status ${p.stock <= 3 ? 'pending' : 'cancelled'}">${esc(t('{n} left', { n: p.stock }))}</span></div>`).join('') : `<p class="muted small">${esc(t('Everything is well stocked.'))}</p>`}</div>
    </div>`;
  main.addEventListener('click', (e) => { const tr = e.target.closest('[data-order]'); if (tr) orderModal(tr.dataset.order, () => dashboard(main)); });
}

// ------------------------------------------------------------ products

async function products(main, query) {
  main = fresh(main);
  const [list, cats] = await Promise.all([get('/admin/products'), get('/admin/categories')]);
  const render = (filter = '') => {
    const rows = list.filter((p) => !filter || (p.name_en + ' ' + p.name_ar).toLowerCase().includes(filter.toLowerCase()));
    $('#rows', main).innerHTML = rows.map((p) => `<tr>
      <td><img class="thumb" src="${imgSrc(p.image)}" alt=""></td>
      <td><b style="font-weight:500">${esc(p.name_en)}</b><div class="small muted">${esc(p.name_ar)}</div></td>
      <td class="small">${esc(local({ name_en: p.category_en, name_ar: p.category_ar }, 'name') || '-')}</td>
      <td class="num">${money(p.price_cents)}</td>
      <td class="num">${p.stock <= 8 ? `<span class="status ${p.stock <= 3 ? 'pending' : 'cancelled'}">${p.stock}</span>` : p.stock}</td>
      <td class="small">${p.review_count ? `${Number(p.avg_rating).toFixed(1)} (${p.review_count})` : '-'}</td>
      <td>${p.active ? `<span class="status delivered">${esc(t('Active'))}</span>` : `<span class="status cancelled">${esc(t('Hidden'))}</span>`}${p.featured ? ` <span class="status paid">${esc(t('Featured'))}</span>` : ''}</td>
      <td><div class="row" style="gap:4px;justify-content:flex-end"><a class="icon-btn" href="#/product/${esc(p.slug)}" aria-label="${esc(t('View'))}">${icon('eye')}</a>
        <button class="icon-btn" data-edit="${p.id}" aria-label="${esc(t('Edit'))}">${icon('edit')}</button><button class="icon-btn" data-delete="${p.id}" aria-label="${esc(t('Delete'))}">${icon('trash')}</button></div></td>
    </tr>`).join('') || `<tr><td colspan="8" class="center muted">${esc(t('Nothing found'))}</td></tr>`;
  };
  main.innerHTML = `${head('Products', `<input class="input sm" id="filter" placeholder="${esc(t('Search products'))}" style="width:220px"><button class="btn sm" id="new">${icon('plus')}${esc(t('New product'))}</button>`)}
    <div class="table-wrap"><table class="table"><thead><tr><th></th><th>${esc(t('Name'))}</th><th>${esc(t('Category'))}</th><th>${esc(t('Price'))}</th><th>${esc(t('Stock'))}</th><th>${esc(t('Rating'))}</th><th>${esc(t('Status'))}</th><th></th></tr></thead><tbody id="rows"></tbody></table></div>`;
  render();
  const reload = () => products(main, {});
  $('#filter', main).addEventListener('input', (e) => render(e.target.value));
  $('#new', main).addEventListener('click', () => productModal(null, cats, reload));
  main.addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-edit]');
    if (ed) productModal(list.find((p) => p.id === Number(ed.dataset.edit)), cats, reload);
    const dl = e.target.closest('[data-delete]');
    if (dl) {
      const p = list.find((x) => x.id === Number(dl.dataset.delete));
      if (await confirmDialog(t('Delete "{name}"? Its reviews and likes are removed too.', { name: p.name_en }))) {
        await del(`/admin/products/${p.id}`);
        toast(t('Product deleted'));
        reload();
      }
    }
  });
  if (query.new) { history.replaceState(null, '', '#/admin/products'); productModal(null, cats, reload); }
}

function productModal(p, cats, onSaved) {
  let image = p?.image || '';
  modal({
    title: p ? t('Edit product') : t('New product'),
    body: `<form id="product-form" class="form-grid">
      <div class="field full"><label>${esc(t('Image'))}</label><div class="img-drop"><img id="img-preview" src="${imgSrc(image)}" alt="">
        <div class="stack" style="flex:1"><input type="file" id="img-file" accept="image/*" class="input" style="padding-top:10px">
        <input class="input sm" id="img-url" placeholder="${esc(t('or paste an https image URL'))}" value="${esc(/^https:/.test(image) ? image : '')}"></div></div></div>
      <div class="field"><label for="pf-en">${esc(t('Name (English)'))}</label><input class="input" id="pf-en" name="name_en" required minlength="2" value="${esc(p?.name_en || '')}"></div>
      <div class="field"><label for="pf-ar">${esc(t('Name (Arabic)'))}</label><input class="input" id="pf-ar" name="name_ar" dir="rtl" value="${esc(p?.name_ar || '')}"></div>
      <div class="field"><label for="pf-price">${esc(t('Price (SAR)'))}</label><input class="input" id="pf-price" name="price" type="number" step="0.01" min="0" required value="${p ? p.price_cents / 100 : ''}"></div>
      <div class="field"><label for="pf-compare">${esc(t('Compare at price (optional)'))}</label><input class="input" id="pf-compare" name="compare_price" type="number" step="0.01" min="0" value="${p?.compare_cents ? p.compare_cents / 100 : ''}"></div>
      <div class="field"><label for="pf-stock">${esc(t('Stock'))}</label><input class="input" id="pf-stock" name="stock" type="number" min="0" required value="${p?.stock ?? 10}"></div>
      <div class="field"><label for="pf-cat">${esc(t('Category'))}</label><select class="input" id="pf-cat" name="category_id">${cats.map((c) => `<option value="${c.id}" ${p?.category_id === c.id ? 'selected' : ''}>${esc(local(c, 'name'))}</option>`).join('')}</select></div>
      <div class="field full"><label for="pf-den">${esc(t('Description (English)'))}</label><textarea class="input" id="pf-den" name="desc_en">${esc(p?.desc_en || '')}</textarea></div>
      <div class="field full"><label for="pf-dar">${esc(t('Description (Arabic)'))}</label><textarea class="input" id="pf-dar" name="desc_ar" dir="rtl">${esc(p?.desc_ar || '')}</textarea></div>
      <div class="full row wrap"><label class="check"><input type="checkbox" name="active" ${!p || p.active ? 'checked' : ''}>${esc(t('Visible in store'))}</label>
        <label class="check"><input type="checkbox" name="featured" ${p?.featured ? 'checked' : ''}>${esc(t('Featured on home page'))}</label></div>
    </form>`,
    foot: `<button class="btn ghost" data-close>${esc(t('Cancel'))}</button><button class="btn" id="save-product">${esc(p ? t('Save changes') : t('Create product'))}</button>`,
    onMount: (el, close) => {
      const form = $('#product-form', el);
      $('#img-file', el).addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        image = await readImage(file);
        $('#img-preview', el).src = image;
        $('#img-url', el).value = '';
      });
      $('#img-url', el).addEventListener('change', (e) => { if (e.target.value) { image = e.target.value.trim(); $('#img-preview', el).src = image; } });
      $('#save-product', el).addEventListener('click', async (e) => {
        if (!form.reportValidity()) return;
        const f = formData(form);
        const body = { ...f, active: !!f.active, featured: !!f.featured, compare_price: f.compare_price === '' ? null : f.compare_price, image };
        setBusy(e.currentTarget, true);
        try {
          if (p) await put(`/admin/products/${p.id}`, body); else await post('/admin/products', body);
          toast(p ? t('Product updated') : t('Product created'));
          close();
          onSaved();
        } catch (err) { showError(form, err); setBusy(e.currentTarget, false); }
      });
    },
  });
}

// ------------------------------------------------------------ categories

async function categories(main) {
  main = fresh(main);
  const cats = await get('/admin/categories');
  main.innerHTML = `${head('Categories')}
    <form class="panel row wrap" id="cat-new" style="margin-bottom:16px">
      <input class="input sm" name="name_en" placeholder="${esc(t('Name (English)'))}" required style="flex:1;min-width:160px">
      <input class="input sm" name="name_ar" placeholder="${esc(t('Name (Arabic)'))}" dir="rtl" style="flex:1;min-width:160px">
      <button class="btn sm">${icon('plus')}${esc(t('Add category'))}</button></form>
    <div class="table-wrap"><table class="table"><thead><tr><th>${esc(t('Order'))}</th><th>${esc(t('Name (English)'))}</th><th>${esc(t('Name (Arabic)'))}</th><th>${esc(t('Products'))}</th><th></th></tr></thead>
    <tbody>${cats.map((c) => `<tr data-id="${c.id}"><td style="width:90px"><input class="input sm" name="sort" type="number" min="0" value="${c.sort}"></td>
      <td><input class="input sm" name="name_en" value="${esc(c.name_en)}"></td><td><input class="input sm" name="name_ar" dir="rtl" value="${esc(c.name_ar)}"></td>
      <td class="num">${c.product_count}</td><td><div class="row" style="gap:4px;justify-content:flex-end"><button class="btn sm ghost" data-save>${esc(t('Save'))}</button><button class="icon-btn" data-remove aria-label="${esc(t('Delete'))}">${icon('trash')}</button></div></td></tr>`).join('')}</tbody></table></div>`;
  $('#cat-new', main).addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await post('/admin/categories', formData(e.target)); toast(t('Category added')); categories(main); } catch (err) { showError(e.target, err); }
  });
  main.addEventListener('click', async (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (!tr) return;
    const val = (n) => tr.querySelector(`[name=${n}]`).value;
    if (e.target.closest('[data-save]')) {
      try { await put(`/admin/categories/${tr.dataset.id}`, { name_en: val('name_en'), name_ar: val('name_ar'), sort: Number(val('sort')) }); toast(t('Category saved')); } catch (err) { toast(t(err.message), 'error'); }
    }
    if (e.target.closest('[data-remove]') && await confirmDialog(t('Delete this category? Its products stay in the store without a category.'))) {
      await del(`/admin/categories/${tr.dataset.id}`);
      toast(t('Category deleted'));
      categories(main);
    }
  });
}

// ------------------------------------------------------------ orders

async function orders(main, query) {
  main = fresh(main);
  const status = STATUSES.includes(query.status) ? query.status : '';
  const list = await get('/admin/orders' + (status ? `?status=${status}` : ''));
  main.innerHTML = `${head('Orders')}
    <div class="filter-chips" style="margin-bottom:16px"><a href="#/admin/orders" class="${!status ? 'active' : ''}">${esc(t('All'))}</a>
      ${STATUSES.map((s) => `<a href="#/admin/orders?status=${s}" class="${status === s ? 'active' : ''}">${esc(t(s))}</a>`).join('')}</div>
    <div class="table-wrap"><table class="table"><thead><tr><th>${esc(t('Order'))}</th><th>${esc(t('Customer'))}</th><th>${esc(t('Date'))}</th><th>${esc(t('Items'))}</th><th>${esc(t('Payment'))}</th><th>${esc(t('Status'))}</th><th>${esc(t('Total'))}</th></tr></thead>
    <tbody>${list.map((o) => `<tr class="clickable" data-order="${o.id}"><td><b style="font-weight:500">#${o.id}</b></td><td>${esc(o.customer)}<div class="small muted">${esc(o.customer_email)}</div></td>
      <td class="small">${date(o.created_at)}</td><td class="num">${o.item_count}</td><td class="small">${esc(o.payment_method === 'stripe' ? 'Stripe' : t('Demo'))}</td>
      <td><span class="status ${o.status}">${esc(t(o.status))}</span></td><td class="num">${money(o.total_cents)}</td></tr>`).join('') || `<tr><td colspan="7" class="center muted">${esc(t('No orders'))}</td></tr>`}</tbody></table></div>`;
  main.addEventListener('click', (e) => { const tr = e.target.closest('[data-order]'); if (tr) orderModal(tr.dataset.order, () => orders(main, query)); });
}

async function orderModal(id, onChange) {
  const o = await get(`/admin/orders/${id}`);
  modal({
    title: t('Order #{id}', { id: o.id }),
    body: `<div class="form-grid">
      <div class="stack"><b>${esc(t('Customer'))}</b><div class="small muted">${esc(o.customer?.name)}<br>${esc(o.customer?.email)}</div></div>
      <div class="stack"><b>${esc(t('Ship to'))}</b><div class="small muted">${esc(o.ship_name)}, ${esc(o.ship_phone)}<br>${esc(o.ship_address)}, ${esc(o.ship_city)}</div></div>
      <div class="full">${o.items.map((it) => `<div class="list-row"><img src="${imgSrc(it.image)}" alt=""><div class="grow"><b>${esc(it.name)}</b><span class="small muted">${it.qty} x ${money(it.price_cents)}</span></div><span class="num">${money(it.qty * it.price_cents)}</span></div>`).join('')}</div>
      <div class="full totals"><div><span>${esc(t('Shipping'))}</span><span>${o.shipping_cents ? money(o.shipping_cents) : esc(t('Free'))}</span></div><div class="grand"><span>${esc(t('Total'))}</span><span>${money(o.total_cents)}</span></div></div>
      <div class="small muted full">${esc(t('Payment'))}: ${esc(o.payment_method)} ${o.payment_ref ? '- ' + esc(o.payment_ref) : ''} ${o.paid_at ? '- ' + date(o.paid_at) : ''}</div>
      <div class="field full"><label for="o-status">${esc(t('Status'))}</label><select class="input" id="o-status">${STATUSES.map((s) => `<option value="${s}" ${o.status === s ? 'selected' : ''} ${o.status === 'cancelled' && s !== 'cancelled' ? 'disabled' : ''}>${esc(t(s))}</option>`).join('')}</select></div>
    </div>`,
    foot: `<button class="btn ghost" data-close>${esc(t('Close'))}</button><button class="btn" id="save-status">${esc(t('Update status'))}</button>`,
    onMount: (el, close) => {
      $('#save-status', el).addEventListener('click', async () => {
        try {
          await put(`/admin/orders/${o.id}`, { status: $('#o-status', el).value });
          toast(t('Order updated'));
          close();
          onChange();
        } catch (err) { toast(t(err.message), 'error'); }
      });
    },
  });
}

// ------------------------------------------------------------ customers

async function customers(main) {
  main = fresh(main);
  const users = await get('/admin/users');
  main.innerHTML = `${head('Customers')}
    <div class="table-wrap"><table class="table"><thead><tr><th>${esc(t('Name'))}</th><th>${esc(t('Email'))}</th><th>${esc(t('Joined'))}</th><th>${esc(t('Orders'))}</th><th>${esc(t('Spent'))}</th><th>${esc(t('Role'))}</th><th></th></tr></thead>
    <tbody>${users.map((u) => `<tr data-id="${u.id}"><td><b style="font-weight:500">${esc(u.name)}</b></td><td class="small">${esc(u.email)}</td><td class="small">${date(u.created_at)}</td>
      <td class="num">${u.order_count}</td><td class="num">${money(u.spent_cents)}</td>
      <td><select class="input sm" data-role style="width:130px" ${u.id === state.user.id ? 'disabled' : ''}><option value="customer" ${u.role === 'customer' ? 'selected' : ''}>${esc(t('Customer'))}</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>${esc(t('Admin'))}</option></select></td>
      <td>${u.id !== state.user.id && !u.order_count ? `<button class="icon-btn" data-remove aria-label="${esc(t('Delete'))}">${icon('trash')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  main.addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-role]');
    if (!sel) return;
    try { await put(`/admin/users/${sel.closest('tr').dataset.id}`, { role: sel.value }); toast(t('Role updated')); } catch (err) { toast(t(err.message), 'error'); }
  });
  main.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-remove]');
    if (b && await confirmDialog(t('Delete this account? This cannot be undone.'))) {
      try { await del(`/admin/users/${b.closest('tr').dataset.id}`); toast(t('Account deleted')); customers(main); } catch (err) { toast(t(err.message), 'error'); }
    }
  });
}

// ------------------------------------------------------------ reviews and comments

async function reviews(main) {
  main = fresh(main);
  const list = await get('/admin/reviews');
  main.innerHTML = `${head('Reviews')}
    <div class="table-wrap"><table class="table"><thead><tr><th>${esc(t('Product'))}</th><th>${esc(t('Review'))}</th><th>${esc(t('Rating'))}</th><th>${esc(t('Likes'))}</th><th>${esc(t('Status'))}</th><th></th></tr></thead>
    <tbody>${list.map((r) => `<tr data-id="${r.id}"><td style="min-width:160px"><a class="link small" href="#/product/${esc(r.product_slug)}">${esc(r.product_en)}</a><div class="small muted">${esc(r.author)} - ${date(r.created_at)}</div></td>
      <td><b style="font-weight:500">${esc(r.title)}</b><div class="small muted" style="max-width:420px">${esc(r.body)}</div></td><td>${stars(r.rating)}</td><td class="num">${r.like_count}</td>
      <td>${r.hidden ? `<span class="status hidden-review">${esc(t('Hidden'))}</span>` : `<span class="status delivered">${esc(t('Visible'))}</span>`}</td>
      <td><div class="row" style="gap:4px"><button class="icon-btn" data-toggle="${r.hidden ? 0 : 1}" aria-label="${esc(r.hidden ? t('Show') : t('Hide'))}" title="${esc(r.hidden ? t('Show') : t('Hide'))}">${icon(r.hidden ? 'eye' : 'eyeOff')}</button>
        <button class="icon-btn" data-remove aria-label="${esc(t('Delete'))}">${icon('trash')}</button></div></td></tr>`).join('')}</tbody></table></div>`;
  main.addEventListener('click', async (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (!tr) return;
    const tg = e.target.closest('[data-toggle]');
    if (tg) { await put(`/admin/reviews/${tr.dataset.id}`, { hidden: tg.dataset.toggle === '1' }); toast(t('Review updated')); reviews(main); }
    if (e.target.closest('[data-remove]') && await confirmDialog(t('Delete this review?'))) { await del(`/reviews/${tr.dataset.id}`); toast(t('Review deleted')); reviews(main); }
  });
}

async function comments(main) {
  main = fresh(main);
  const list = await get('/admin/comments');
  main.innerHTML = `${head('Comments')}
    <div class="table-wrap"><table class="table"><thead><tr><th>${esc(t('Product'))}</th><th>${esc(t('Author'))}</th><th>${esc(t('Comment'))}</th><th>${esc(t('Date'))}</th><th></th></tr></thead>
    <tbody>${list.map((c) => `<tr data-id="${c.id}"><td><a class="link small" href="#/product/${esc(c.product_slug)}">${esc(c.product_en)}</a></td><td class="small">${esc(c.author)}</td>
      <td>${esc(c.body)}</td><td class="small">${date(c.created_at)}</td><td><button class="icon-btn" data-remove aria-label="${esc(t('Delete'))}">${icon('trash')}</button></td></tr>`).join('')
      || `<tr><td colspan="5" class="center muted">${esc(t('No comments yet'))}</td></tr>`}</tbody></table></div>`;
  main.addEventListener('click', async (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (tr && e.target.closest('[data-remove]') && await confirmDialog(t('Delete this comment?'))) {
      await del(`/comments/${tr.dataset.id}`);
      toast(t('Comment deleted'));
      comments(main);
    }
  });
}


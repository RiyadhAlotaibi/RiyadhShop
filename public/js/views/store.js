/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// Storefront views: home, shop and product pages.

import { get, post, del } from '../api.js';
import { state, addToCart } from '../state.js';
import { t } from '../i18n.js';
import { esc, money, local, imgSrc, icon, stars, date, initials, toast, formData, setBusy, showError, $, $$ } from '../ui.js';
import { navigate, requireLogin, openCart } from '../app.js';

// ------------------------------------------------------------ shared pieces

export function productCard(p) {
  const sale = p.compare_cents && p.compare_cents > p.price_cents;
  return `<article class="card">
    <a class="card-media" href="#/product/${esc(p.slug)}" aria-label="${esc(local(p, 'name'))}">
      ${sale ? `<span class="tag sale">-${Math.round(100 - (p.price_cents / p.compare_cents) * 100)}%</span>` : p.stock <= 0 ? `<span class="tag">${esc(t('Sold out'))}</span>` : ''}
      <img src="${imgSrc(p.image)}" alt="${esc(local(p, 'name'))}" loading="lazy">
    </a>
    <button class="card-like ${p.liked ? 'liked' : ''}" data-like="${esc(p.slug)}" aria-pressed="${p.liked}" aria-label="${esc(t('Like'))}">${icon('heart')}</button>
    ${p.stock > 0 ? `<div class="card-add"><button class="btn" data-add="${esc(p.slug)}">${icon('bag')}${esc(t('Add to cart'))}</button></div>` : ''}
    <div class="card-body">
      <div class="card-cat">${esc(local({ name_en: p.category_en, name_ar: p.category_ar }, 'name'))}</div>
      <h3 class="card-title"><a href="#/product/${esc(p.slug)}">${esc(local(p, 'name'))}</a></h3>
      <div class="card-meta">
        <span class="price">${money(p.price_cents)}${sale ? `<s>${money(p.compare_cents)}</s>` : ''}</span>
        ${p.review_count ? `<span class="rating-mini">${icon('star')}${Number(p.avg_rating).toFixed(1)} <span>(${p.review_count})</span></span>` : ''}
      </div>
    </div>
  </article>`;
}

// Wires "add to cart" and "like" buttons inside a rendered list.
export function bindCards(root, products) {
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  root.addEventListener('click', async (e) => {
    const add = e.target.closest('[data-add]');
    if (add) {
      e.preventDefault();
      addToCart(bySlug.get(add.dataset.add));
      openCart();
      return;
    }
    const like = e.target.closest('[data-like]');
    if (like) {
      e.preventDefault();
      if (!requireLogin()) return;
      try {
        const r = await post(`/products/${encodeURIComponent(like.dataset.like)}/like`);
        like.classList.toggle('liked', r.liked);
        like.setAttribute('aria-pressed', r.liked);
        toast(r.liked ? t('Added to your likes') : t('Removed from your likes'));
      } catch (err) { toast(t(err.message), 'error'); }
    }
  });
}

function reviewCard(r, rank) {
  return `<article class="review-card">
    <div class="row"><span class="rank">${String(rank).padStart(2, '0')}</span><span class="spacer"></span>${stars(r.rating)}</div>
    <h4 dir="auto">${esc(r.title || t('Customer review'))}</h4>
    <p dir="auto">${esc(r.body)}</p>
    <div class="row"><span class="small muted">${esc(r.author)}</span>${r.verified ? `<span class="verified">${icon('check')}${esc(t('Verified'))}</span>` : ''}</div>
    <div class="foot">
      <img src="${imgSrc(r.product_image)}" alt="" loading="lazy">
      <div><b><a href="#/product/${esc(r.product_slug)}">${esc(local({ name_en: r.product_en, name_ar: r.product_ar }, 'name'))}</a></b><span class="muted">${esc(t('{n} found this helpful', { n: r.like_count }))}</span></div>
      <button class="like-pill ${r.liked ? 'liked' : ''}" data-review-like="${r.id}" aria-label="${esc(t('Helpful'))}">${icon('thumb')}<span>${r.like_count}</span></button>
    </div>
  </article>`;
}

export function bindReviewLikes(root) {
  root.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-review-like]');
    if (!btn) return;
    if (!requireLogin()) return;
    try {
      const r = await post(`/reviews/${btn.dataset.reviewLike}/like`);
      btn.classList.toggle('liked', r.liked);
      btn.querySelector('span').textContent = r.like_count;
    } catch (err) { toast(t(err.message), 'error'); }
  });
}

const skeletonGrid = (n = 8) => `<div class="grid">${Array.from({ length: n }, () => '<div><div class="skeleton" style="aspect-ratio:9/10"></div><div class="skeleton" style="height:14px;margin-top:14px;width:70%"></div></div>').join('')}</div>`;

// ------------------------------------------------------------ home

export async function viewHome(main) {
  main.innerHTML = `<section class="hero"><div class="container hero-grid"><div class="skeleton" style="height:420px"></div><div class="skeleton" style="height:560px"></div></div></section>`;
  const [featured, cats, top] = await Promise.all([get('/products?featured=1&limit=8'), get('/categories'), get('/reviews/top')]);
  const all = await get('/products?limit=100');
  // Bright, airy shots for the hero; falls back to featured products.
  const heroSlugs = ['white-ceramic-vase', 'studio-monitor-headphones', 'solstice-sunglasses'];
  const art = heroSlugs.map((s) => all.find((p) => p.slug === s)).filter(Boolean);
  if (art.length < 3) art.splice(0, 3, ...featured.slice(0, 3));
  const reviewsTotal = all.reduce((n, p) => n + p.review_count, 0);
  const avg = reviewsTotal ? (all.reduce((n, p) => n + p.avg_rating * p.review_count, 0) / reviewsTotal).toFixed(1) : '5.0';

  main.innerHTML = `
  <section class="hero"><div class="container hero-grid">
    <div>
      <span class="eyebrow">${esc(t('New season collection'))}</span>
      <h1>${t('Thoughtful objects for <em>everyday</em> living')}</h1>
      <p class="lead">${esc(t('A curated store of audio, watches, home pieces, bags and coffee tools. Designed to last, priced fairly and shipped fast across the Kingdom.'))}</p>
      <div class="row wrap">
        <a class="btn lg" href="#/shop">${esc(t('Shop the collection'))} ${icon('arrow')}</a>
        <a class="btn lg ghost" href="#/shop?sort=rating">${esc(t('Top rated'))}</a>
      </div>
      <div class="hero-stats">
        <div><b>${all.length}+</b><span>${esc(t('Curated products'))}</span></div>
        <div><b>${avg} / 5</b><span>${esc(t('Average rating'))}</span></div>
        <div><b>${reviewsTotal}</b><span>${esc(t('Customer reviews'))}</span></div>
      </div>
    </div>
    <div class="hero-art">
      ${art.map((p) => `<a href="#/product/${esc(p.slug)}"><img src="${imgSrc(p.image)}" alt="${esc(local(p, 'name'))}"><span class="hero-tag"><b>${esc(local(p, 'name'))}</b><span>${money(p.price_cents)}</span></span></a>`).join('')}
    </div>
  </div></section>

  <section class="section" style="padding-top:24px"><div class="container">
    <div class="section-head"><div><h2>${esc(t('Shop by category'))}</h2><p>${esc(t('Five small collections, each one chosen with care.'))}</p></div>
      <a class="link" href="#/shop">${esc(t('View all products'))}</a></div>
    <div class="cat-grid">${cats.map((c) => `<a class="cat-card" href="#/shop?category=${esc(c.slug)}">
      <img src="${imgSrc(c.image)}" alt="" loading="lazy"><div><b>${esc(local(c, 'name'))}</b><span>${esc(t('{n} products', { n: c.product_count }))}</span></div></a>`).join('')}</div>
  </div></section>

  <section class="section" style="padding-top:24px"><div class="container">
    <div class="section-head"><div><h2>${esc(t('Featured pieces'))}</h2><p>${esc(t('The products our customers love the most right now.'))}</p></div>
      <a class="link" href="#/shop">${esc(t('Browse the shop'))}</a></div>
    <div class="grid" id="featured">${featured.map(productCard).join('')}</div>
  </div></section>

  <section class="section alt"><div class="container">
    <div class="section-head"><div><span class="eyebrow">${esc(t('Real customers'))}</span><h2 style="margin-top:10px">${esc(t('Top 10 reviews'))}</h2>
      <p>${esc(t('The most helpful reviews in the store, ranked by likes from other shoppers.'))}</p></div></div>
    <div class="top-reviews" id="top-reviews">${top.map((r, i) => reviewCard(r, i + 1)).join('') || `<div class="empty">${esc(t('No reviews yet'))}</div>`}</div>
  </div></section>

  <section class="section"><div class="container perks">
    <div class="perk"><span class="ic">${icon('truck')}</span><div><b>${esc(t('Free shipping'))}</b><span>${esc(t('On every order over {amount}', { amount: money(state.config.freeShippingCents) }))}</span></div></div>
    <div class="perk"><span class="ic">${icon('shield')}</span><div><b>${esc(t('Secure checkout'))}</b><span>${esc(t('Payments handled by Stripe'))}</span></div></div>
    <div class="perk"><span class="ic">${icon('refresh')}</span><div><b>${esc(t('30 day returns'))}</b><span>${esc(t('Changed your mind? No problem.'))}</span></div></div>
    <div class="perk"><span class="ic">${icon('chat')}</span><div><b>${esc(t('Real support'))}</b><span>${esc(t('Answers from people, within a day'))}</span></div></div>
  </div></section>`;

  bindCards($('#featured', main), featured);
  bindReviewLikes($('#top-reviews', main));
}

// ------------------------------------------------------------ shop

export async function viewShop(main, { query }) {
  const cats = await get('/categories');
  const current = cats.find((c) => c.slug === query.category);
  const sorts = [['featured', t('Featured')], ['new', t('Newest')], ['rating', t('Top rated')], ['popular', t('Most liked')], ['price-asc', t('Price: low to high')], ['price-desc', t('Price: high to low')]];
  const qs = (patch) => {
    const q = { ...query, ...patch };
    Object.keys(q).forEach((k) => (q[k] === '' || q[k] == null) && delete q[k]);
    const s = new URLSearchParams(q).toString();
    return '#/shop' + (s ? '?' + s : '');
  };

  main.innerHTML = `<div class="container">
    <div class="page-head">
      <div class="crumbs"><a href="#/">${esc(t('Home'))}</a><span>/</span><a href="#/shop">${esc(t('Shop'))}</a>${current ? `<span>/</span><span>${esc(local(current, 'name'))}</span>` : ''}</div>
      <h1>${esc(query.q ? t('Results for "{q}"', { q: query.q }) : current ? local(current, 'name') : t('All products'))}</h1>
    </div>
    <div class="shop-layout">
      <aside class="filters">
        <div class="group"><h4>${esc(t('Categories'))}</h4><div class="chip-list">
          <a href="${qs({ category: '' })}" class="${!current ? 'active' : ''}">${esc(t('All'))}<span>${cats.reduce((n, c) => n + c.product_count, 0)}</span></a>
          ${cats.map((c) => `<a href="${qs({ category: c.slug })}" class="${current?.slug === c.slug ? 'active' : ''}">${esc(local(c, 'name'))}<span>${c.product_count}</span></a>`).join('')}
        </div></div>
        <form class="group" id="price-form"><h4>${esc(t('Price (SAR)'))}</h4>
          <div class="price-range"><input class="input sm" name="min" type="number" min="0" placeholder="${esc(t('Min'))}" value="${esc(query.min || '')}">
          <input class="input sm" name="max" type="number" min="0" placeholder="${esc(t('Max'))}" value="${esc(query.max || '')}"></div>
          <button class="btn sm ghost block" style="margin-top:10px">${esc(t('Apply'))}</button>
        </form>
      </aside>
      <div>
        <div class="toolbar">
          <span class="count" id="count"></span><span class="spacer"></span>
          <form id="shop-search" class="search-box" style="margin:0"><span>${icon('search')}</span><input name="q" placeholder="${esc(t('Search products'))}" value="${esc(query.q || '')}" aria-label="${esc(t('Search products'))}"></form>
          <select class="input sm" id="sort" style="width:auto" aria-label="${esc(t('Sort by'))}">${sorts.map(([v, l]) => `<option value="${v}" ${query.sort === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
        </div>
        <div id="results">${skeletonGrid(6)}</div>
      </div>
    </div></div>`;

  $('#sort', main).addEventListener('change', (e) => navigate(qs({ sort: e.target.value })));
  $('#shop-search', main).addEventListener('submit', (e) => { e.preventDefault(); navigate(qs({ q: formData(e.target).q.trim() })); });
  $('#price-form', main).addEventListener('submit', (e) => { e.preventDefault(); const f = formData(e.target); navigate(qs({ min: f.min, max: f.max })); });

  const params = new URLSearchParams();
  for (const k of ['category', 'q', 'sort', 'min', 'max']) if (query[k]) params.set(k, query[k]);
  const products = await get('/products?' + params.toString());
  $('#count', main).textContent = t('{n} products', { n: products.length });
  const results = $('#results', main);
  results.innerHTML = products.length
    ? `<div class="grid cols-3">${products.map(productCard).join('')}</div>`
    : `<div class="empty">${icon('search')}<b>${esc(t('Nothing found'))}</b>${esc(t('Try another search or clear the filters.'))}<div style="margin-top:16px"><a class="btn sm ghost" href="#/shop">${esc(t('Clear filters'))}</a></div></div>`;
  bindCards(results, products);
}

// ------------------------------------------------------------ product

export async function viewProduct(main, { params }) {
  main.innerHTML = `<div class="container product-layout"><div class="skeleton" style="aspect-ratio:9/10"></div><div class="skeleton" style="height:420px"></div></div>`;
  const p = await get(`/products/${encodeURIComponent(params[0])}`);
  document.title = `${local(p, 'name')} - RiyadhShop`;
  const sale = p.compare_cents && p.compare_cents > p.price_cents;
  const stockCls = p.stock <= 0 ? 'out' : p.stock <= 8 ? 'low' : '';
  const stockText = p.stock <= 0 ? t('Out of stock') : p.stock <= 8 ? t('Only {n} left', { n: p.stock }) : t('In stock, ready to ship');
  const maxQty = Math.max(1, Math.min(20, p.stock));

  main.innerHTML = `<div class="container">
    <div class="crumbs" style="padding-top:28px"><a href="#/">${esc(t('Home'))}</a><span>/</span><a href="#/shop?category=${esc(p.category_slug)}">${esc(local({ name_en: p.category_en, name_ar: p.category_ar }, 'name'))}</a><span>/</span><span>${esc(local(p, 'name'))}</span></div>
    <div class="product-layout">
      <div class="product-media"><img src="${imgSrc(p.image)}" alt="${esc(local(p, 'name'))}"></div>
      <div class="product-info">
        <span class="eyebrow">${esc(local({ name_en: p.category_en, name_ar: p.category_ar }, 'name'))}</span>
        <h1>${esc(local(p, 'name'))}</h1>
        <div class="row wrap">
          ${stars(p.avg_rating)}<a class="small muted link" href="#reviews" data-scroll="reviews">${esc(p.review_count === 1 ? t('1 review') : t('{n} reviews', { n: p.review_count }))}</a>
          <span class="muted small">-</span><span class="small muted">${esc(p.like_count === 1 ? t('1 like') : t('{n} likes', { n: p.like_count }))}</span>
        </div>
        <div class="price" style="margin-top:18px">${money(p.price_cents)}${sale ? `<s>${money(p.compare_cents)}</s>` : ''}</div>
        <p class="desc">${esc(local(p, 'desc'))}</p>
        <span class="stock ${stockCls}">${esc(stockText)}</span>
        <div class="buy-row">
          <div class="qty"><button type="button" data-step="-1" aria-label="${esc(t('Decrease'))}">-</button><input id="qty" value="1" inputmode="numeric" aria-label="${esc(t('Quantity'))}"><button type="button" data-step="1" aria-label="${esc(t('Increase'))}">+</button></div>
          <button class="btn lg" id="add" ${p.stock <= 0 ? 'disabled' : ''} style="flex:1">${icon('bag')}${esc(t('Add to cart'))}</button>
          <button class="btn lg ghost ${p.liked ? 'liked' : ''}" id="like" aria-pressed="${p.liked}" aria-label="${esc(t('Like'))}">${icon('heart')}<span>${p.like_count}</span></button>
        </div>
        <div class="product-perks">
          <div>${icon('truck')}${esc(t('Free shipping on orders over {amount}', { amount: money(state.config.freeShippingCents) }))}</div>
          <div>${icon('refresh')}${esc(t('Free returns within 30 days'))}</div>
          <div>${icon('shield')}${esc(t('Two year warranty on every product'))}</div>
        </div>
      </div>
    </div>

    <section class="section" id="reviews" style="padding-top:24px">
      <div class="tabs" role="tablist"><button class="active" data-tab="reviews">${esc(t('Reviews'))} (${p.review_count})</button><button data-tab="comments">${esc(t('Questions and comments'))}</button></div>
      <div id="tab-reviews"><div class="reviews-layout">
        <div class="rating-summary">
          <div class="row"><span class="big">${Number(p.avg_rating || 0).toFixed(1)}</span><div>${stars(p.avg_rating)}<div class="small muted">${esc(p.review_count === 1 ? t('Based on 1 review') : t('Based on {n} reviews', { n: p.review_count }))}</div></div></div>
          <div class="bars">${p.breakdown.map((b) => `<div class="bar"><span class="rating-mini">${b.stars}${icon('star')}</span><i><b style="width:${p.review_count ? (b.count / p.review_count) * 100 : 0}%"></b></i><span>${b.count}</span></div>`).join('')}</div>
          <div id="review-form-box"></div>
        </div>
        <div>
          <div class="row" style="margin-bottom:18px"><b>${esc(t('What customers say'))}</b><span class="spacer"></span>
            <select class="input sm" id="review-sort" style="width:auto" aria-label="${esc(t('Sort reviews'))}"><option value="top">${esc(t('Most helpful'))}</option><option value="new">${esc(t('Newest'))}</option></select></div>
          <div id="review-list"></div>
        </div>
      </div></div>
      <div id="tab-comments" class="hidden" style="max-width:760px"></div>
    </section>

    ${p.related.length ? `<section class="section" style="padding-top:0"><div class="section-head"><h2>${esc(t('You may also like'))}</h2></div>
      <div class="grid" id="related">${p.related.map(productCard).join('')}</div></section>` : ''}
  </div>`;

  const qtyInput = $('#qty', main);
  $$('[data-step]', main).forEach((b) => b.addEventListener('click', () => {
    qtyInput.value = Math.max(1, Math.min(maxQty, (Number(qtyInput.value) || 1) + Number(b.dataset.step)));
  }));
  $('#add', main).addEventListener('click', () => { addToCart(p, Math.max(1, Math.min(maxQty, Number(qtyInput.value) || 1))); openCart(); });
  $('#like', main).addEventListener('click', async (e) => {
    if (!requireLogin()) return;
    const btn = e.currentTarget;
    try {
      const r = await post(`/products/${p.slug}/like`);
      btn.classList.toggle('liked', r.liked);
      btn.setAttribute('aria-pressed', r.liked);
      btn.querySelector('span').textContent = r.like_count;
    } catch (err) { toast(t(err.message), 'error'); }
  });
  $('[data-scroll]', main).addEventListener('click', (e) => { e.preventDefault(); $('#reviews', main).scrollIntoView({ behavior: 'smooth' }); });
  $$('[data-tab]', main).forEach((b) => b.addEventListener('click', () => {
    $$('[data-tab]', main).forEach((x) => x.classList.toggle('active', x === b));
    $('#tab-reviews', main).classList.toggle('hidden', b.dataset.tab !== 'reviews');
    $('#tab-comments', main).classList.toggle('hidden', b.dataset.tab !== 'comments');
  }));
  if ($('#related', main)) bindCards($('#related', main), p.related);

  renderReviewForm(main, p);
  const loadReviews = async () => {
    const list = await get(`/products/${p.slug}/reviews?sort=${$('#review-sort', main).value}`);
    const box = $('#review-list', main);
    box.innerHTML = list.length ? list.map((r) => `<article class="review">
      <div class="review-head"><span class="avatar">${initials(r.author)}</span><div><b>${esc(r.author)}</b>${r.verified ? `<span class="verified">${icon('check')}${esc(t('Verified buyer'))}</span>` : ''}
        <div class="small muted">${date(r.created_at)}</div></div><span class="spacer"></span>${stars(r.rating)}</div>
      ${r.title ? `<h4 dir="auto">${esc(r.title)}</h4>` : ''}<p dir="auto">${esc(r.body)}</p>
      <div class="actions"><button class="like-pill ${r.liked ? 'liked' : ''}" data-review-like="${r.id}">${icon('thumb')}${esc(t('Helpful'))} <span>${r.like_count}</span></button>
      ${state.user && (state.user.id === r.user_id || state.user.role === 'admin') ? `<button class="link small muted" style="border:0;background:none" data-del-review="${r.id}">${esc(t('Delete'))}</button>` : ''}</div>
    </article>`).join('') : `<div class="empty">${icon('star')}<b>${esc(t('No reviews yet'))}</b>${esc(t('Be the first to share your thoughts.'))}</div>`;
  };
  bindReviewLikes($('#review-list', main));
  $('#review-list', main).addEventListener('click', async (e) => {
    const b = e.target.closest('[data-del-review]');
    if (!b) return;
    await del(`/reviews/${b.dataset.delReview}`);
    toast(t('Review deleted'));
    viewProduct(main, { params });
  });
  $('#review-sort', main).addEventListener('change', loadReviews);
  $('#tab-comments', main).addEventListener('click', async (e) => {
    const b = e.target.closest('[data-del-comment]');
    if (!b) return;
    await del(`/comments/${b.dataset.delComment}`);
    toast(t('Comment deleted'));
    renderComments(main, p);
  });
  await loadReviews();
  renderComments(main, p);
}

function renderReviewForm(main, p) {
  const box = $('#review-form-box', main);
  if (!state.user) {
    box.innerHTML = `<div class="box"><b>${esc(t('Share your thoughts'))}</b><p class="small muted" style="margin:6px 0 14px">${esc(t('Sign in to rate this product and write a review.'))}</p>
      <a class="btn block" href="#/login?next=${encodeURIComponent('/product/' + p.slug)}">${esc(t('Sign in to review'))}</a></div>`;
    return;
  }
  const mine = p.my_review;
  let rating = mine?.rating || 0;
  box.innerHTML = `<form class="box stack" id="review-form">
    <b>${esc(mine ? t('Update your review') : t('Write a review'))}</b>
    <div class="star-input" role="radiogroup" aria-label="${esc(t('Your rating'))}">${[1, 2, 3, 4, 5].map((i) => `<button type="button" data-star="${i}" aria-label="${i}">${icon('star')}</button>`).join('')}</div>
    <input class="input" name="title" maxlength="120" placeholder="${esc(t('Title (optional)'))}" value="${esc(mine?.title || '')}">
    <textarea class="input" name="body" required minlength="3" maxlength="2000" placeholder="${esc(t('What did you like or dislike?'))}">${esc(mine?.body || '')}</textarea>
    <button class="btn block">${esc(mine ? t('Update review') : t('Post review'))}</button>
  </form>`;
  const paint = () => $$('[data-star]', box).forEach((b) => b.classList.toggle('on', Number(b.dataset.star) <= rating));
  paint();
  $$('[data-star]', box).forEach((b) => b.addEventListener('click', () => { rating = Number(b.dataset.star); paint(); }));
  $('#review-form', box).addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    if (!rating) { showError(form, { message: 'Please choose a star rating' }); return; }
    const btn = form.querySelector('button.btn');
    setBusy(btn, true);
    try {
      await post(`/products/${p.slug}/reviews`, { ...formData(form), rating });
      toast(t('Thank you for your review'));
      viewProduct(main, { params: [p.slug] });
    } catch (err) { showError(form, err); setBusy(btn, false); }
  });
}

async function renderComments(main, p) {
  const box = $('#tab-comments', main);
  const list = await get(`/products/${p.slug}/comments`);
  box.innerHTML = `${state.user ? `<form id="comment-form" class="stack" style="margin-bottom:12px">
      <textarea class="input" name="body" required minlength="2" maxlength="1000" placeholder="${esc(t('Ask a question or leave a comment'))}"></textarea>
      <div><button class="btn">${esc(t('Post comment'))}</button></div></form>`
    : `<div class="box row wrap" style="margin-bottom:12px"><span>${esc(t('Sign in to join the conversation.'))}</span><span class="spacer"></span><a class="btn sm" href="#/login?next=${encodeURIComponent('/product/' + p.slug)}">${esc(t('Sign in'))}</a></div>`}
    <div>${list.map((c) => `<div class="comment"><span class="avatar">${initials(c.author)}</span><div class="body">
      <div class="who">${esc(c.author)}${c.author_role === 'admin' ? `<span class="staff">${esc(t('Staff'))}</span>` : ''}<span class="muted">${date(c.created_at)}</span></div>
      <p dir="auto">${esc(c.body)}</p></div>
      ${state.user && (state.user.id === c.user_id || state.user.role === 'admin') ? `<button class="icon-btn" data-del-comment="${c.id}" aria-label="${esc(t('Delete'))}">${icon('trash')}</button>` : ''}</div>`).join('')
      || `<div class="empty">${icon('chat')}<b>${esc(t('No comments yet'))}</b>${esc(t('Questions about this product? Ask here.'))}</div>`}</div>`;
  $('#comment-form', box)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await post(`/products/${p.slug}/comments`, formData(e.target));
      toast(t('Comment posted'));
      renderComments(main, p);
    } catch (err) { showError(e.target, err); }
  });
}

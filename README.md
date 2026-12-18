<!--
  RiyadhShop - a complete open-source e-commerce store
  Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
  Licensed under the MIT License. See LICENSE in the project root.
-->

<h1 align="center">RiyadhShop</h1>

<p align="center">
  A complete open-source e-commerce store with a premium, airy design, full Arabic and English support,<br>
  Stripe test-mode checkout, reviews and likes, a real admin panel and a hardened security layer.
</p>

<p align="center">
  <a href="https://riyadhalotaibi.github.io/RiyadhShop/"><b>Live demo</b></a>
  &nbsp;|&nbsp;
  <a href="#quick-start">Quick start</a>
  &nbsp;|&nbsp;
  <a href="#features">Features</a>
  &nbsp;|&nbsp;
  <a href="SECURITY.md">Security</a>
</p>

<p align="center">
  <a href="https://github.com/RiyadhAlotaibi/RiyadhShop/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/RiyadhAlotaibi/RiyadhShop/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/RiyadhAlotaibi/RiyadhShop/actions/workflows/pages.yml"><img alt="Pages" src="https://github.com/RiyadhAlotaibi/RiyadhShop/actions/workflows/pages.yml/badge.svg"></a>
  <img alt="Node" src="https://img.shields.io/badge/node-%3E%3D20-3c873a">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-a47e4f">
</p>

![RiyadhShop home page](docs/screenshots/home.png)

## Live demo

**[riyadhalotaibi.github.io/RiyadhShop](https://riyadhalotaibi.github.io/RiyadhShop/)** runs the whole store in your browser:
the same API and database schema run on SQLite compiled to WebAssembly (sql.js), and your data stays in your
browser (IndexedDB). Sign up, buy, review, like and open the admin panel. Use **Reset demo** in the top bar to
start over.

> **Demo accounts (demo only, never use these in production):**
> admin `admin@riyadhshop.test` / `admin1234`, customer `customer@riyadhshop.test` / `customer1234`.
> The sign-in page has one-click buttons for both.

## Screenshots

| Product page | Checkout and payment |
| --- | --- |
| ![Product page](docs/screenshots/product.png) | ![Checkout](docs/screenshots/checkout.png) |

| Admin dashboard | Admin products |
| --- | --- |
| ![Admin dashboard](docs/screenshots/admin-dashboard.png) | ![Admin products](docs/screenshots/admin-products.png) |

| Top 10 reviews | Shop with filters |
| --- | --- |
| ![Top reviews](docs/screenshots/top-reviews.png) | ![Shop](docs/screenshots/shop.png) |

<p align="center">
  <img src="docs/screenshots/mobile-ar-home.png" width="250" alt="Arabic home on mobile">
  &nbsp;
  <img src="docs/screenshots/mobile-ar-product.png" width="250" alt="Arabic product page on mobile">
  &nbsp;
  <img src="docs/screenshots/mobile-en-home.png" width="250" alt="English home on mobile">
</p>

## Features

**Storefront**
- Catalogue of 26 products in 5 categories with real photography
- Search, category filter, price range and sorting (featured, newest, price, rating, popularity)
- Product pages with stock status, related products, reviews and comments
- Slide-out cart and a full cart page, free shipping over SAR 300
- Arabic and English with a full right-to-left layout, switchable at any time
- Responsive from phones to wide screens

**Accounts and checkout**
- Sign up and sign in with hashed passwords (PBKDF2-SHA256) and HttpOnly session cookies
- Checkout with shipping details that creates a real order in the database
- Prices, stock and totals are always computed on the server, stock is reserved in a transaction
- Stripe Checkout in **test mode** when a key is set in `.env`, with a webhook and return-page confirmation
- Built-in demo payment when no key is set (card `4242 4242 4242 4242` pays, `4000 0000 0000 0002` is declined)
- Order history, order timeline, cancel a pending order (stock is restored)

**Community**
- 1 to 5 star ratings with a written review, one per customer per product, editable
- Verified buyer badge on reviews from real orders
- Likes on products and on reviews, a saved list of liked products
- Comments on products
- **Top 10 reviews** section on the home page, ranked by likes

**Admin panel** (role protected on the server)
- Dashboard: revenue, orders, average order, customers, 14 day sales chart, top products, low stock, recent orders
- Products: create, edit, delete, image upload or URL, English and Arabic fields, stock, featured, active
- Categories, orders with status changes (pending, paid, shipped, delivered, cancelled), customers and roles
- Review moderation (hide, show, delete) and comment moderation

**Security** (details in [SECURITY.md](SECURITY.md))
- Request firewall: blocks scanner and attack tools by user agent, probe paths (`/.env`, `/.git`, `wp-login.php`, ...),
  path traversal, SQL injection and XSS signatures, prototype pollution and script payloads in JSON
- Rate limits for the API, for writes and for sign-in, account lockout after five wrong passwords,
  automatic bans for repeat offenders
- Parameterised SQL everywhere, escaped output, strict Content Security Policy, CSRF checks,
  HSTS and modern security headers, image uploads checked by file signature
- `robots.txt`, `/.well-known/security.txt` and a designed 404 page

## Quick start

Requires Node.js 20 or newer.

```bash
git clone https://github.com/RiyadhAlotaibi/RiyadhShop.git
cd RiyadhShop
npm install
npm start
```

Open <http://localhost:3000>. On first start the database (`data/riyadhshop.db`) is created and filled with
demo products, customers, orders, reviews and likes.

| Command | What it does |
| --- | --- |
| `npm start` | Start the store |
| `npm run dev` | Start with auto reload |
| `npm run seed` | Delete the database and seed it again |
| `npm test` | Run the test suite |
| `npm run lint` | Lint with ESLint |
| `npm run build:static` | Build the browser-only demo into `dist/` |
| `npm run preview:static` | Build and serve the static demo locally |

### Stripe test mode

Copy `.env.example` to `.env` and add your **test** keys from the Stripe dashboard:

```bash
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...   # optional, from "stripe listen"
PUBLIC_URL=http://localhost:3000
```

With a key set, the order page shows **Pay with Stripe** and redirects to Stripe Checkout. Use the Stripe test
card `4242 4242 4242 4242`. Without a key, the built-in demo payment is used. Keys are read only from `.env`,
which is ignored by git.

## Tech stack

| Layer | Choice |
| --- | --- |
| Server | Node.js, Express 4 |
| Database | SQLite (better-sqlite3 on the server, sql.js in the browser demo) |
| Payments | Stripe Checkout (test mode), built-in demo payment |
| Frontend | Vanilla JavaScript modules, hash router, no build step |
| Styling | Hand-written CSS, Inter, Instrument Serif and IBM Plex Sans Arabic |
| Tests | node:test against the real server and the sql.js backend |
| CI | GitHub Actions: lint, test, static build, Pages deploy |

## Project structure

```
server/       Express app, SQLite adapter, Stripe, security firewall
shared/       API router, schema, seed data, password hashing (used by server and browser)
public/       Storefront, admin panel, styles, product images, 404 page, robots.txt
scripts/      Seeding, image download, static demo build
test/         Auth, orders, admin guard, reviews and likes, security, static demo
docs/         Screenshots
```

The API router in `shared/api.js` is written once and runs in two places: behind Express on the server and
inside the browser for the GitHub Pages demo, on top of the same database interface.

## Image credits

All product photos are from [Unsplash](https://unsplash.com) and used under the
[Unsplash License](https://unsplash.com/license). Thank you to the photographers.

| Product | Photo |
| --- | --- |
| Aura Wireless Headphones | [C D-X](https://unsplash.com/photos/PDX_a_82obo) |
| Studio Monitor Headphones | [Kiran CK](https://unsplash.com/photos/LSNJ-pltdu8) |
| Pulse True Wireless Earbuds | [Roger Cai](https://unsplash.com/photos/HuTUDQqr88c) |
| Orb Portable Speaker | [Lynda Sanchez](https://unsplash.com/photos/-WB52caEpmI) |
| Vinyl Record Player | [Immo Wegmann](https://unsplash.com/photos/u4_qppSL2hM) |
| Meridian Minimal Watch | [François Hurtaud](https://unsplash.com/photos/qSwy78OAUgo) |
| Heritage Leather Watch | [Ricky Kharawala](https://unsplash.com/photos/Yka2yhGJwjc) |
| Pulse Smartwatch | [Auguras Pipiras](https://unsplash.com/photos/O43D6CYzxqM) |
| Solstice Round Sunglasses | [charlesdeluvio](https://unsplash.com/photos/1-nx1QR5dTE) |
| Noir Classic Sunglasses | [Lucas George Wendt](https://unsplash.com/photos/3xtCeUhqZWE) |
| Terra Clay Vase Set | [Yana Hurska](https://unsplash.com/photos/zeGT9j4ltRA) |
| Sculpted White Vase | [Jocelyn Morales](https://unsplash.com/photos/giRMqme_f-Q) |
| Eucalyptus Pillar Candles | [Claudio Schwarz](https://unsplash.com/photos/e7cDMN6f0gs) |
| Lumen Table Lamp | [Joel Henry](https://unsplash.com/photos/pdIwPL3HU2s) |
| Linen Throw Pillow | [Mediamodifier](https://unsplash.com/photos/zTY9OwAfOrg) |
| Aloe in Stone Planter | [Stephanie Harvey](https://unsplash.com/photos/T0inbt7nRME) |
| Atlas Leather Backpack | [Wiser by the Mile](https://unsplash.com/photos/3o-X8WJOP5E) |
| Market Canvas Tote | [Kelly Sikkema](https://unsplash.com/photos/1Pgq9ZpIatI) |
| Bifold Leather Wallet | [Emil Kalibradov](https://unsplash.com/photos/Zf80cYcxSFA) |
| Weekender Duffel | [Erol Ahmed](https://unsplash.com/photos/9XiN0r2NWSM) |
| Slim Card Holder | [Emil Kalibradov](https://unsplash.com/photos/wL8sz3Graj4) |
| Stoneware Mug | [Samantha Ram](https://unsplash.com/photos/Ha5_JcYArf0) |
| Pour-Over Coffee Set | [Karl Fredrickson](https://unsplash.com/photos/TYIzeCiZ_60) |
| Glass French Press | [Sorin Gheorghita](https://unsplash.com/photos/flrcFG0rvZU) |
| Porcelain Teapot | [AMAL MK](https://unsplash.com/photos/IFPMKh8C02I) |
| Home Espresso Machine | [Kevin Schmid](https://unsplash.com/photos/ftA71vetxuo) |

## License

[MIT](LICENSE) - Copyright (c) 2026 Riyadh Alotaibi

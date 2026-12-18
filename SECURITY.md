<!--
  RiyadhShop - a complete open-source e-commerce store
  Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
  Licensed under the MIT License. See LICENSE in the project root.
-->

# Security

## Reporting a vulnerability

Please report security issues privately through
[GitHub security advisories](https://github.com/RiyadhAlotaibi/RiyadhShop/security/advisories/new),
not in public issues. You will get a reply within a few days.

## How RiyadhShop protects itself

Defence in depth: every layer below works on its own, and the firewall in front
is an extra layer, never the only one.

**Firewall** (`server/security.js`, runs before any route)

- Blocks known attack and scanner tools by user agent (sqlmap, Nikto, Nmap,
  Nuclei, Acunetix, WPScan, gobuster, ffuf, Hydra and more) and requests with
  no user agent at all.
- Returns 404 for probe paths such as `/.env`, `/.git`, `wp-login.php`,
  `phpmyadmin`, `*.php`, `*.sql`, backup and config files.
- Rejects path traversal (`../`, `%2e%2e`, null bytes) and URLs that carry
  SQL injection, XSS, template or command injection signatures.
- Rejects JSON bodies with `<script>`, inline event handlers, `javascript:`
  URLs or prototype pollution keys (`__proto__`, `constructor`).
- Allows only GET, HEAD, POST, PUT, DELETE and OPTIONS.
- Rate limits the whole API and, more tightly, every write.
- Counts strikes per client and bans repeat offenders for an hour.

**Application**

- SQL injection: every query is parameterised, no SQL is ever built from input.
- XSS: all user text is escaped before it reaches the page, and a strict
  Content Security Policy (`script-src 'self'`, `object-src 'none'`,
  `frame-ancestors 'none'`) blocks inline and third-party scripts.
- CSRF: writes must be JSON and same-origin; the session cookie is
  `HttpOnly`, `SameSite=Lax` and `Secure` behind HTTPS.
- Passwords: PBKDF2-SHA256 with 210,000 iterations and a random salt,
  compared in constant time.
- Brute force: sign-in is rate limited per client and an account is locked
  for 15 minutes after five wrong passwords.
- Uploads: images are checked by file signature (PNG, JPEG, WebP, GIF), get a
  random name and can never be HTML or SVG.
- Orders: prices, stock and totals always come from the database, never from
  the browser.
- Admin: every admin route checks the role on the server.
- Headers: HSTS (over HTTPS), `X-Frame-Options`, `X-Content-Type-Options`,
  `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`,
  `Cross-Origin-Resource-Policy`; `X-Powered-By` is removed.
- Slow clients: header and request timeouts drop stalled connections.

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `API_RATE_LIMIT` | `240` | API requests per client per minute |
| `API_WRITE_RATE_LIMIT` | `60` | Writes per client per minute |
| `AUTH_RATE_LIMIT` | `20` | Sign-in and sign-up attempts per client per 10 minutes |
| `SECURITY_BAN_STRIKES` | `6` | Blocked requests before a client is banned |
| `SECURITY_BAN_MINUTES` | `60` | Length of a ban |
| `SECURITY_ALLOW_EMPTY_UA` | `false` | Allow requests with no user agent |
| `TRUST_PROXY` | `false` | Set to `true` behind one reverse proxy so client IPs are correct |

## Before going live

- Serve over HTTPS and set `PUBLIC_URL` to the `https://` address.
- Set `TRUST_PROXY=true` only when a reverse proxy sits in front.
- Change or delete the demo accounts from the seed.
- Use your own Stripe keys and set `STRIPE_WEBHOOK_SECRET`.

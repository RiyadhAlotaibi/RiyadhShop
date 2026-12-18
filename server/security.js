/*
 * RiyadhShop - a complete open-source e-commerce store
 * Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
 * Licensed under the MIT License. See LICENSE in the project root.
 */

// Request firewall. Layers, in order:
//   1. temporary bans for clients that keep tripping the rules below
//   2. method allowlist (no TRACE, CONNECT, ...)
//   3. user-agent filter for known attack and scanner tools
//   4. probe-path filter (/.env, /.git, wp-admin, *.php, path traversal ...)
//   5. injection and XSS signatures in the URL and query string
//   6. per-client rate limits for the whole API and for writes
//   7. JSON body checks: prototype pollution keys and script payloads
// Every rejection adds a strike; enough strikes inside the window ban the
// client for a while. None of this replaces the real defences in the app
// (parameterised SQL, output escaping, CSP, CSRF checks), it sits in front.

const ALLOWED_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'OPTIONS']);

const BAD_AGENTS = new RegExp([
  'sqlmap', 'nikto', 'nmap', 'masscan', 'zgrab', 'zmeu', 'acunetix', 'netsparker', 'appscan',
  'wpscan', 'joomscan', 'nessus', 'openvas', 'w3af', 'arachni', 'skipfish', 'havij', 'commix',
  'xsstrike', 'dalfox', 'nuclei', 'jaeles', 'dirbuster', 'dirb\\b', 'gobuster', 'feroxbuster',
  'ffuf', 'wfuzz', 'hydra', 'medusa', 'fimap', 'paros', 'webinspect', 'qualys', 'burpcollaborator',
  'morfeus', 'blackwidow', 'censysinspect', 'masscan', 'whatweb', 'httrack', 'grabber', 'libwww-perl',
].join('|'), 'i');

const PROBE_PATHS = new RegExp([
  '(^|/)\\.(env|git|svn|hg|htaccess|htpasswd|ds_store|aws|ssh|docker|npmrc)(/|$)',
  '(^|/)(wp-admin|wp-login|wp-content|wp-includes|xmlrpc|phpmyadmin|pma|adminer|cgi-bin|vendor/phpunit|server-status|actuator|solr|boaform|hnap1)(/|$|\\.)',
  '\\.(php\\d?|asp|aspx|jsp|cgi|pl|sh|bak|old|orig|swp|sql|sqlite|db|ini|log|conf|config|yml|yaml|pem|key)$',
  '(^|/)(etc/passwd|proc/self|win\\.ini|boot\\.ini)',
  '(^|/)(package(-lock)?\\.json|node_modules)(/|$)',
].join('|'), 'i');

const TRAVERSAL = /(\.\.[/\\])|(%2e%2e)|(%252e)|(%c0%ae)|(\0)|(%00)/i;

const URL_ATTACKS = new RegExp([
  // XSS
  '<\\s*/?\\s*(script|iframe|object|embed|svg|img|body|style|link|meta|base|form|math)\\b',
  'javascript\\s*:', 'vbscript\\s*:', 'data\\s*:\\s*text/html', '\\bon[a-z]{3,20}\\s*=',
  'document\\.(cookie|domain|write)', 'srcdoc\\s*=',
  // SQL injection
  '\\bunion\\b[\\s\\S]{0,40}\\bselect\\b', '\\bselect\\b[\\s\\S]{0,80}\\bfrom\\b[\\s\\S]{0,80}\\b(sqlite_master|information_schema|users|sessions)\\b',
  "'\\s*(or|and)\\s+['\\d]", '\\b(sleep|benchmark|pg_sleep|load_extension|randomblob)\\s*\\(',
  ';\\s*(drop|delete|insert|update|alter|attach|pragma)\\b', '--\\s*$', '/\\*[\\s\\S]*\\*/',
  // template / command injection
  '\\$\\{[^}]*\\}', '\\{\\{[^}]*\\}\\}', '[;|`]\\s*(cat|curl|wget|bash|sh|nc|powershell)\\b',
].join('|'), 'i');

// Script payloads inside JSON bodies. Text fields such as reviews are always
// escaped when shown, so this is a second line of defence, kept narrow so a
// normal review ("<3", "a > b") still goes through.
const BODY_XSS = /<\s*\/?\s*(script|iframe|object|embed|svg|math|style|link|meta|base|form)\b|<[^>]*\bon[a-z]{3,20}\s*=|javascript\s*:|vbscript\s*:|srcdoc\s*=/i;
const POLLUTION_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
// Secrets are hashed and never shown, so any character is fine in them.
const EXEMPT_KEYS = new Set(['password', 'currentPassword', 'newPassword']);

const now = () => Date.now();

function safeDecode(value) {
  let out = value;
  for (let i = 0; i < 3; i++) {
    try {
      const next = decodeURIComponent(out.replace(/\+/g, ' '));
      if (next === out) break;
      out = next;
    } catch {
      break;
    }
  }
  return out;
}

// Returns the first problem found in a parsed JSON body, or null.
export function inspectBody(value, depth = 0) {
  if (depth > 12) return 'too_deep';
  if (typeof value === 'string') return BODY_XSS.test(value) ? 'script_payload' : null;
  if (Array.isArray(value)) {
    if (value.length > 500) return 'too_many_items';
    for (const v of value) { const p = inspectBody(v, depth + 1); if (p) return p; }
    return null;
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value);
    if (keys.length > 200) return 'too_many_keys';
    for (const k of keys) {
      if (POLLUTION_KEYS.has(k)) return 'prototype_pollution';
      if (EXEMPT_KEYS.has(k) && typeof value[k] === 'string') continue;
      if (k === 'image' && typeof value[k] === 'string' && value[k].startsWith('data:image/')) continue;
      const p = inspectBody(value[k], depth + 1);
      if (p) return p;
    }
  }
  return null;
}

export function inspectUrl(originalUrl) {
  const raw = String(originalUrl || '');
  if (raw.length > 2048) return 'url_too_long';
  const decoded = safeDecode(raw);
  const pathOnly = decoded.split('?')[0];
  if (TRAVERSAL.test(raw) || TRAVERSAL.test(decoded)) return 'path_traversal';
  if (PROBE_PATHS.test(pathOnly)) return 'probe_path';
  if (URL_ATTACKS.test(decoded)) return 'attack_signature';
  return null;
}

export function isBadAgent(ua) {
  return BAD_AGENTS.test(String(ua || ''));
}

function fixedWindow(windowMs, max) {
  const hits = new Map();
  return (key) => {
    const t = now();
    const e = hits.get(key);
    if (!e || e.reset < t) {
      if (hits.size > 50000) hits.clear();
      hits.set(key, { count: 1, reset: t + windowMs });
      return true;
    }
    return ++e.count <= max;
  };
}

export function createFirewall(env = {}) {
  const banStrikes = Number(env.SECURITY_BAN_STRIKES) || 6;
  const banMs = (Number(env.SECURITY_BAN_MINUTES) || 60) * 60e3;
  const strikeWindowMs = 10 * 60e3;
  const allowEmptyAgent = env.SECURITY_ALLOW_EMPTY_UA === 'true';
  const apiLimit = fixedWindow(60e3, Number(env.API_RATE_LIMIT) || 240);
  const writeLimit = fixedWindow(60e3, Number(env.API_WRITE_RATE_LIMIT) || 60);
  const strikes = new Map();
  const bans = new Map();
  const log = env.SECURITY_LOG === 'false' ? () => {} : (msg) => console.warn(`[firewall] ${msg}`);

  const strike = (ip, reason) => {
    const t = now();
    let e = strikes.get(ip);
    if (!e || e.reset < t) { e = { count: 0, reset: t + strikeWindowMs }; strikes.set(ip, e); }
    e.count++;
    if (strikes.size > 50000) strikes.clear();
    log(`${reason} from ${ip} (strike ${e.count}/${banStrikes})`);
    if (e.count >= banStrikes) {
      bans.set(ip, t + banMs);
      strikes.delete(ip);
      log(`banned ${ip} for ${banMs / 60e3} minutes`);
    }
  };

  const deny = (res, status, error, message) => {
    res.set('Cache-Control', 'no-store');
    if (res.req.originalUrl.startsWith('/api/')) return res.status(status).json({ error, message });
    return res.status(status).type('text/plain').send(message);
  };

  // Runs before everything else.
  const gate = (req, res, next) => {
    const ip = req.ip || 'unknown';
    const until = bans.get(ip);
    if (until) {
      if (until > now()) {
        res.set('Retry-After', String(Math.ceil((until - now()) / 1000)));
        return deny(res, 403, 'blocked', 'Access denied');
      }
      bans.delete(ip);
    }
    if (!ALLOWED_METHODS.has(req.method)) {
      strike(ip, `method ${req.method}`);
      return deny(res, 405, 'method_not_allowed', 'Method not allowed');
    }
    const ua = req.headers['user-agent'];
    if (isBadAgent(ua)) {
      strike(ip, 'scanner user agent');
      return deny(res, 403, 'blocked', 'Access denied');
    }
    if (!ua && !allowEmptyAgent) {
      strike(ip, 'missing user agent');
      return deny(res, 403, 'blocked', 'Access denied');
    }
    const problem = inspectUrl(req.originalUrl);
    if (problem) {
      strike(ip, problem);
      return problem === 'probe_path' ? deny(res, 404, 'not_found', 'Not found') : deny(res, 400, 'rejected', 'Request rejected');
    }
    if (req.path.startsWith('/api/')) {
      if (!apiLimit(ip)) return deny(res, 429, 'too_many_requests', 'Too many requests, slow down');
      if (req.method !== 'GET' && req.method !== 'HEAD' && !writeLimit(ip)) {
        return deny(res, 429, 'too_many_requests', 'Too many requests, slow down');
      }
    }
    next();
  };

  // Runs after the JSON body parser on /api.
  const body = (req, res, next) => {
    if (req.body && typeof req.body === 'object') {
      const problem = inspectBody(req.body);
      if (problem) {
        strike(req.ip || 'unknown', `body ${problem}`);
        return deny(res, 400, 'rejected', problem === 'script_payload' ? 'HTML and scripts are not allowed in text' : 'Request rejected');
      }
    }
    next();
  };

  return { gate, body, strike, isBanned: (ip) => (bans.get(ip) || 0) > now() };
}

// Image uploads must really be images: check the file signature, not only
// the declared type, so an HTML or script file can never be stored.
export function imageKind(buffer) {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0x89 && buffer.toString('ascii', 1, 4) === 'PNG') return 'png';
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (buffer.toString('ascii', 0, 4) === 'GIF8') return 'gif';
  return null;
}

export function securityHeaders({ secure }) {
  const csp = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "img-src 'self' data: https:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "script-src 'self'",
    "connect-src 'self'",
    "form-action 'self' https://checkout.stripe.com",
    "frame-ancestors 'none'",
    "manifest-src 'self'",
    "worker-src 'none'",
    ...(secure ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
  const headers = {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(self), usb=(), interest-cohort=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-DNS-Prefetch-Control': 'off',
    'X-Permitted-Cross-Domain-Policies': 'none',
    'Origin-Agent-Cluster': '?1',
  };
  if (secure) headers['Strict-Transport-Security'] = 'max-age=63072000; includeSubDomains; preload';
  return (req, res, next) => {
    res.set(headers);
    if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
    next();
  };
}

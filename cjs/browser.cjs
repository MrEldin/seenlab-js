'use strict';
// Seenlab in the browser. Safe to import on a server: there every call does nothing.
const VERSION = '1.0.0';
const EVENTS = 'https://api.seenlab.io/api/t/events';
const DAY = 864e5;
const MAX_QUEUE = 1000;
const MAX_BATCH = 50;
const MAX_BYTES = 60000; // browsers send at most 64 KB while a page closes
const OPEN_EVERY = 30 * 60e3;

const inBrowser = () => typeof window !== 'undefined' && typeof document !== 'undefined';

// one state for the page, also when a bundler brings the ESM and the CommonJS file
const S = (globalThis[Symbol.for('seenlab.browser')] ||= {
  key: '', debug: false, events: EVENTS, before: [], source: null, path: null, pages: false,
  stopped: false, sending: 0, urgent: false, failures: 0, retryAt: 0, timer: 0, memory: {},
});

function get(k, session) {
  try {
    const v = (session ? window.sessionStorage : window.localStorage).getItem(k);
    if (v !== null) return v;
  } catch { /* storage is blocked */ }
  return S.memory[k] ?? null;
}
function put(k, v, session) {
  try {
    const store = session ? window.sessionStorage : window.localStorage;
    if (v === null) store.removeItem(k);
    else store.setItem(k, v);
    delete S.memory[k];
  } catch {
    S.memory[k] = v;
  }
}
function json(text, or) {
  try { return JSON.parse(text) ?? or; } catch { return or; }
}
function say(line) {
  if (S.debug) console.log('[Seenlab] ' + line);
}
/** Nothing here may ever break the page it runs on. */
function safely(f) {
  return (...args) => {
    try { return f(...args); } catch (e) { say('error: ' + (e && e.message)); }
  };
}

// ---- who and from where (the same keys as the s.js script, so a site can move from one to the other)

function visitor() {
  let id = get('_sl_u');
  if (!id) {
    id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    put('_sl_u', id);
  }
  return id;
}
const optedOut = () => get('_sl_out') === '1';
const bare = (host) => host.replace(/^www\./, '');

/** A Seenlab link wins; otherwise the first other site, kept 30 days. Returns the link's name when Seenlab must look it up. */
function findSource() {
  const q = new URLSearchParams(window.location.search);
  const name = (v) => (v || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
  const utm = q.get('utm_source') || '';
  const code = q.get('sl') || (utm === 'seenlab' ? (q.get('utm_campaign') || '').replace(/^sl-/, '') : '');
  const only = name(q.get('get'));
  const via = only || name(q.get('via'));
  let host = '';
  try { host = document.referrer ? bare(new URL(document.referrer).hostname) : ''; } catch { /* not an address */ }
  if (host === bare(window.location.hostname)) host = '';

  let src = json(get('_sl_src'), null);
  if (src && Date.now() - src.t > 30 * DAY) src = null;
  if (code) src = { c: code, h: '', t: Date.now() };
  else if (via) src = { c: '', w: via, h: '', t: Date.now() };
  else if (!src && (host || utm)) src = { c: '', h: utm || host, t: Date.now() };
  setSource(src);
  return via && !code ? { via, only: !!only } : null;
}
function setSource(src) {
  S.source = src;
  if (src) put('_sl_src', JSON.stringify(src));
}
const from = () => ({ c: S.source?.c || '', w: S.source?.w || '', h: S.source?.h || '' });

/**
 * ?via=<name>: a Seenlab link that is this site's own address. Seenlab counts the click and says where it goes: a phone
 * may go on to the app's store, everyone else stays. Nobody waits longer than 1.5 s.
 */
function followLink(link, stay) {
  const phone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  const root = document.documentElement;
  const show = () => { root.style.visibility = ''; };
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    show();
    stay();
  };
  if (phone || link.only) root.style.visibility = 'hidden';
  setTimeout(go, 1500);
  fetch(`${base()}/go?k=${encodeURIComponent(S.key)}&v=${encodeURIComponent(link.via)}`, { credentials: 'omit' })
    .then((r) => r.json())
    .then((d) => {
      if (done) return;
      if (d && d.c) setSource({ c: d.c, h: '', t: Date.now() });
      if (!d || !d.to) return go();
      done = true;
      let left = false;
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) left = true;
        else if (left) show();
      });
      window.addEventListener('pageshow', (e) => { if (e.persisted) show(); });
      setTimeout(() => { if (!document.hidden) show(); }, 8000);
      window.location.replace(d.to);
    })
    .catch(go);
}

// ---- page visits and sign-ups: POST /api/t, one at a time, exactly as s.js sends them

const base = () => S.events.replace(/\/events\/?$/, '');

function siteEvent(name, more) {
  return JSON.stringify({ k: S.key, e: name, p: window.location.pathname, ...from(), u: visitor(), n: 0, ...more });
}
function post(url, body, readable) {
  return fetch(url, { method: 'POST', body, keepalive: body.length < MAX_BYTES, credentials: 'omit', ...(readable ? {} : { mode: 'no-cors' }) });
}

function pageview() {
  const path = window.location.pathname;
  if (path === S.path || optedOut() || S.stopped) return;
  S.path = path;
  const first = !get('_sl_v', true);
  put('_sl_v', '1', true);
  // never tried twice: a visit counted double is worse than one missed
  post(base(), siteEvent('pageview', { n: first ? 1 : 0 })).then(() => say('sent page visit ' + path), () => say('page visit not sent (no connection)'));
}

function watchPages() {
  if (window.__seenlab) return say('the s.js script is on this page too: it counts the visits');
  window.__seenlab = 1; // and s.js, should it load later, does nothing
  S.pages = true;
  for (const m of ['pushState', 'replaceState']) {
    const original = window.history[m];
    window.history[m] = function (...args) {
      const r = original.apply(this, args);
      setTimeout(safely(pageview), 0);
      return r;
    };
  }
  window.addEventListener('popstate', safely(pageview));
}

// ---- everything else: POST /api/t/events, in batches, kept in localStorage until it is sent

const waiting = () => json(get('_sl_q'), []);
const keep = (list) => put('_sl_q', list.length ? JSON.stringify(list.slice(-MAX_QUEUE)) : null);

function add(event, now) {
  if (!inBrowser()) return;
  if (!S.key) {
    // a component may call before start() ran: held for it
    if (S.before.length < MAX_QUEUE) S.before.push([event, now]);
    return;
  }
  if (optedOut() || S.stopped) return;
  keep([...waiting(), event]);
  if (now) S.urgent = true;
  if (now || waiting().length >= 20) flush();
  else plan();
}

function plan() {
  if (S.timer || !waiting().length) return;
  const wait = Math.max(S.debug ? 1000 : 10000, S.retryAt - Date.now());
  S.timer = setTimeout(safely(() => {
    S.timer = 0;
    flush();
  }), wait);
}

/** Takes the next events off the queue: sign-ups go alone, the others together. They come back when sending fails. */
function take() {
  const all = waiting();
  const n = all[0]?.site ? 1 : all.slice(0, MAX_BATCH).findIndex((e) => e.site);
  let part = all.slice(0, n < 0 ? MAX_BATCH : n);
  while (part.length > 1 && JSON.stringify(part).length > MAX_BYTES - 1000) part = part.slice(0, Math.ceil(part.length / 2));
  keep(all.slice(part.length));
  return part;
}
function batch(part) {
  return JSON.stringify({ k: S.key, u: visitor(), pf: 'web', co: country(), sdk: 'js/' + VERSION, ...from(), e: part });
}
function country() {
  try { return new Intl.Locale(navigator.language).region || ''; } catch { return ''; }
}

function flush() {
  if (!S.key || S.sending || S.stopped || optedOut()) return;
  if (S.retryAt > Date.now()) return plan();
  const part = take();
  if (!part.length) return;
  const names = part.map((e) => e.n).join(', ');
  const site = part[0].site;
  S.sending = 1;
  S.urgent = false;
  post(site ? base() : S.events, site || batch(part), !site)
    .then(async (r) => {
      if (site) return say('sent ' + names);
      if (r.status === 401) {
        S.stopped = true;
        keep([]);
        return say('the server does not know this project key. Copy it from Seenlab: Money, Connect. Nothing more is sent.');
      }
      if (r.status === 429 || r.status === 408 || r.status >= 500) throw new Error(r.status);
      const answer = await r.json().catch(() => ({}));
      say(r.ok ? `sent ${names} → ${r.status}, counted ${answer.counted ?? 0} of ${part.length}` : `the server refused ${names} (${r.status}): ${answer.error || 'no reason given'}`);
    })
    .then(() => { S.failures = 0; }, (e) => {
      keep([...part, ...waiting()]);
      const wait = Math.min(300, 5 * 2 ** Math.min(S.failures++, 9));
      S.retryAt = Date.now() + wait * 1000;
      say(`${names} not sent (${e.message}), kept for the next try in ${wait} s`);
    })
    .then(() => {
      S.sending = 0;
      if (S.stopped) return;
      if (S.retryAt <= Date.now() && (S.urgent || waiting()[0]?.site || waiting().length >= 20)) flush();
      else plan();
    });
}

/** The page goes away: hand what is left to the browser, which sends it after the page is gone. */
function leave() {
  if (!S.key || S.stopped || optedOut() || !navigator.sendBeacon) return;
  for (let i = 0; i < 5; i++) {
    const part = take();
    if (!part.length) return;
    const site = part[0].site;
    if (!navigator.sendBeacon(site ? base() : S.events, site || batch(part))) return keep([...part, ...waiting()]);
  }
}

function opened() {
  if (Date.now() - Number(get('_sl_open') || 0) < OPEN_EVERY || optedOut()) return;
  put('_sl_open', String(Date.now()));
  add({ n: 'open', t: Date.now() });
}

// ---- what you call

function start(key, options = {}) {
  if (!inBrowser() || S.key) return;
  S.debug = !!options.debug;
  key = String(key || '').trim();
  if (!/^sl_[a-z0-9]{10}$/.test(key)) return say(`"${key}" is not a project key. Copy it from Seenlab: Money, Connect.`);
  S.key = key;
  if (options.endpoint) S.events = options.endpoint;
  const link = optedOut() ? null : findSource();
  if (optedOut()) say('this visitor opted out, nothing is sent');

  document.addEventListener('visibilitychange', safely(() => (document.visibilityState === 'hidden' ? leave() : opened())));
  window.addEventListener('pagehide', safely(leave));
  window.addEventListener('online', safely(() => {
    S.retryAt = 0;
    flush();
  }));

  const go = safely(() => {
    if (S.pages) {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', safely(pageview));
      else pageview();
    }
    opened();
    for (const [event, now] of S.before.splice(0)) add(event.make ? event.make() : event, now);
    if (waiting().length) flush();
  });
  if (options.pageviews !== false) watchPages();
  if (link && S.pages && !optedOut()) followLink(link, go);
  else go();
}

function signup() {
  if (!inBrowser() || optedOut()) return;
  // the page's address and source belong to it, so it is written down now and sent as it is
  const make = () => ({ n: 'signup', site: siteEvent('signup') });
  add(S.key ? make() : { make }, true);
}
function purchase(amount, currency = 'USD', transactionId) {
  const v = Number(amount);
  if (!Number.isFinite(v) || v <= 0) return say('purchase ignored: the amount must be more than 0');
  add({ n: 'purchase', t: Date.now(), v, cur: String(currency || 'USD').toUpperCase(), ...(transactionId ? { tx: String(transactionId) } : {}) }, true);
}
function track(name) {
  const n = String(name ?? '').trim().slice(0, 40);
  if (!n) return say('an event without a name is ignored');
  add({ n, t: Date.now() });
}
function optOut(out = true) {
  if (!inBrowser()) return;
  put('_sl_out', out ? '1' : null);
  if (out) {
    S.before.length = 0;
    keep([]);
    for (const k of ['_sl_u', '_sl_src', '_sl_open']) put(k, null);
  }
  say(out ? 'opted out, nothing is sent from this browser' : 'opted in again');
}

class Seenlab {
  constructor() {
    console.warn('[Seenlab] new Seenlab(key) is for servers. In the browser call Seenlab.start(key).');
  }
}
Object.assign(Seenlab, {
  version: VERSION,
  start: safely(start),
  signup: safely(signup),
  paywall: safely(() => add({ n: 'paywall', t: Date.now() }, true)),
  trial: safely(() => add({ n: 'trial', t: Date.now() }, true)),
  purchase: safely(purchase),
  track: safely(track),
  optOut: safely(optOut),
});
for (const m of ['signup', 'paywall', 'trial', 'purchase', 'track']) {
  Seenlab.prototype[m] = () => {};
}
Seenlab.prototype.flush = Seenlab.prototype.close = async () => {};

Object.defineProperty(exports, '__esModule', { value: true });
exports.Seenlab = Seenlab;
exports.default = Seenlab;

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { files } from '../scripts/cjs.mjs';

const KEY = 'sl_abcdefghij';
const API = 'https://api.seenlab.io/api/t';
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
let run = 0;

function storage(data = {}) {
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = String(v); }, removeItem: (k) => { delete data[k]; } };
}

/** A page with just enough of a browser, and a fresh copy of the SDK. */
async function page({ url = 'https://shop.test/', referrer = '', local = {}, answer = () => ({ status: 200, body: { ok: true, counted: 1 } }), before } = {}) {
  const sent = [];
  const heard = {};
  const on = (name, f) => (heard[name] ||= []).push(f);
  const location = new URL(url);
  location.replace = (to) => { location.gone = to; };
  const history = { pushState(_, __, to) { location.href = new URL(to, location).href; }, replaceState() {} };
  const w = { location, history, localStorage: storage(local), sessionStorage: storage(), addEventListener: on };
  const doc = { referrer, readyState: 'complete', visibilityState: 'visible', hidden: false, documentElement: { style: {} }, addEventListener: on };
  const set = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  set('window', w);
  set('document', doc);
  set('navigator', { userAgent: 'Mozilla/5.0 (Macintosh)', language: 'de-AT', sendBeacon: (to, body) => sent.push({ to, body: JSON.parse(body), beacon: true }) > 0 });
  set('fetch', async (to, init = {}) => {
    const a = answer(to);
    if (a === null) throw new TypeError('Failed to fetch');
    sent.push({ to, body: init.body && JSON.parse(init.body), mode: init.mode, type: init.headers });
    return { status: a.status, ok: a.status < 300, json: async () => a.body };
  });
  delete globalThis[Symbol.for('seenlab.browser')];
  before?.(w);
  const { Seenlab } = await import('../src/browser.js?' + ++run);
  const events = () => sent.filter((s) => s.to === API + '/events').flatMap((s) => s.body.e.map((e) => e.n));
  const site = () => sent.filter((s) => s.to === API).map((s) => s.body.e);
  return { Seenlab, sent, w, doc, events, site, get local() { return w.localStorage.data; }, fire: (name) => (heard[name] || []).forEach((f) => f({})) };
}

test('a visit goes to /api/t in the shape s.js sends, with where it came from', async () => {
  const p = await page({ url: 'https://shop.test/pricing?x=1', referrer: 'https://www.news.example/post' });
  p.Seenlab.start(KEY);
  await tick();
  const visit = p.sent.find((s) => s.to === API);
  assert.deepEqual(visit.body, { k: KEY, e: 'pageview', p: '/pricing', c: '', w: '', h: 'news.example', u: p.local._sl_u, n: 1 });
  assert.equal(visit.mode, 'no-cors');
  assert.equal(JSON.parse(p.local._sl_src).h, 'news.example');
  p.w.history.pushState({}, '', '/docs');
  await tick();
  assert.equal(p.sent.at(-1).body.p, '/docs');
  assert.equal(p.sent.at(-1).body.n, 0, 'the same visit');
});

test('the visitor and source s.js kept are used again', async () => {
  const p = await page({ local: { _sl_u: 'abc123def456', _sl_src: JSON.stringify({ c: 'k3x9qa', h: '', t: Date.now() }) }, referrer: 'https://other.example/' });
  p.Seenlab.start(KEY);
  await tick();
  assert.equal(p.sent[0].body.u, 'abc123def456');
  assert.equal(p.sent[0].body.c, 'k3x9qa');
});

test('every event goes to one address only', async () => {
  const p = await page();
  p.Seenlab.start(KEY);
  p.Seenlab.signup();
  p.Seenlab.paywall();
  p.Seenlab.trial();
  p.Seenlab.purchase(49, 'eur', 'inv_1');
  p.Seenlab.track('export');
  await tick(30);
  p.fire('pagehide');
  assert.deepEqual(p.site().sort(), ['pageview', 'signup']);
  assert.deepEqual(p.events().sort(), ['export', 'open', 'paywall', 'purchase', 'trial']);
  const bodies = p.sent.filter((s) => s.to === API + '/events').map((s) => s.body);
  assert.ok(bodies.every((b) => b.pf === 'web' && b.co === 'AT' && b.u === p.local._sl_u && b.sdk === 'js/1.0.0' && b.new === undefined));
  const { t: at, ...purchase } = bodies.flatMap((b) => b.e).find((e) => e.n === 'purchase');
  assert.deepEqual(purchase, { n: 'purchase', v: 49, cur: 'EUR', tx: 'inv_1' });
  assert.ok(at);
  assert.equal(p.local._sl_q, undefined, 'nothing left behind');
});

test('calls made before start() are kept', async () => {
  const p = await page();
  p.Seenlab.paywall();
  p.Seenlab.signup();
  p.Seenlab.start(KEY);
  await tick(30);
  assert.ok(p.events().includes('paywall'));
  assert.ok(p.site().includes('signup'));
});

test('without a connection events wait in localStorage and go out on the next page', async () => {
  const off = await page({ answer: () => null });
  off.Seenlab.start(KEY);
  off.Seenlab.signup();
  off.Seenlab.paywall();
  await tick(30);
  assert.equal(off.sent.length, 0);
  assert.deepEqual(JSON.parse(off.local._sl_q).map((e) => e.n).sort(), ['open', 'paywall', 'signup']);
  const on = await page({ local: off.local });
  on.Seenlab.start(KEY);
  await tick(30);
  on.fire('pagehide');
  assert.deepEqual([...on.events(), ...on.site()].sort(), ['open', 'pageview', 'paywall', 'signup']);
});

test('an unknown key stops everything', async () => {
  const p = await page({ answer: (to) => ({ status: to.endsWith('/events') ? 401 : 204, body: {} }) });
  p.Seenlab.start(KEY);
  p.Seenlab.paywall();
  await tick(20);
  const n = p.sent.length;
  p.Seenlab.purchase(5);
  p.fire('pagehide');
  await tick();
  assert.equal(p.sent.length, n);
  assert.equal(p.local._sl_q, undefined);
});

test('opt-out deletes what is kept, is remembered, and can be taken back', async () => {
  const p = await page();
  p.Seenlab.start(KEY);
  p.Seenlab.optOut();
  assert.deepEqual(p.local, { _sl_out: '1' });
  const q = await page({ local: p.local });
  q.Seenlab.start(KEY);
  q.Seenlab.signup();
  await tick();
  assert.equal(q.sent.length, 0);
  assert.deepEqual(q.local, { _sl_out: '1' });
  q.Seenlab.optOut(false);
  q.Seenlab.paywall();
  await tick();
  assert.deepEqual(q.events(), ['paywall']);
});

test('next to the s.js script visits are not counted twice', async () => {
  const p = await page({ before: (w) => { w.__seenlab = 1; } });
  p.Seenlab.start(KEY);
  p.Seenlab.track('export');
  await tick();
  assert.deepEqual(p.site(), []);
  const q = await page();
  q.Seenlab.start(KEY);
  assert.equal(q.w.__seenlab, 1);
});

test('a Seenlab link is looked up: the visitor stays, or a phone goes on to the store', async () => {
  const stay = await page({ url: 'https://shop.test/?via=launch', answer: (to) => ({ status: 200, body: to.includes('/go?') ? { to: null, c: 'k3x9qa' } : { ok: true } }) });
  stay.Seenlab.start(KEY);
  await tick(20);
  assert.equal(stay.sent[0].to, `${API}/go?k=${KEY}&v=launch`);
  assert.equal(stay.sent.find((s) => s.to === API).body.c, 'k3x9qa');
  const go = await page({ url: 'https://shop.test/?get=launch', answer: (to) => ({ status: 200, body: to.includes('/go?') ? { to: 'https://apps.apple.com/app/id1', c: 'k3x9qa' } : { ok: true } }) });
  go.Seenlab.start(KEY);
  await tick(20);
  assert.equal(go.w.location.gone, 'https://apps.apple.com/app/id1');
  assert.deepEqual(go.site(), [], 'the page was never seen');
});

test('blocked storage and wrong values break nothing', async () => {
  const p = await page({ before: (w) => { Object.defineProperty(w, 'localStorage', { get() { throw new Error('SecurityError'); } }); } });
  p.Seenlab.start(KEY);
  p.Seenlab.purchase('x');
  p.Seenlab.track();
  p.Seenlab.paywall();
  await tick(20);
  assert.ok(p.events().includes('paywall'));
  const q = await page();
  q.Seenlab.start('nope');
  q.Seenlab.signup();
  assert.equal(q.sent.length, 0);
});

test('cjs/ is up to date with src/ and loads', async () => {
  for (const [name, code] of Object.entries(files())) assert.equal(readFileSync(new URL('../cjs/' + name, import.meta.url), 'utf8'), code, `${name}: run "npm run cjs"`);
  await page();
  const { Seenlab, SeenlabPlugin } = createRequire(import.meta.url)('seenlab/vue');
  const app = { config: { globalProperties: {} } };
  SeenlabPlugin.install(app, KEY);
  assert.equal(app.config.globalProperties.$seenlab, Seenlab);
});

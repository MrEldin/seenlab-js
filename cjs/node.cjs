'use strict';
// Seenlab on a server: Node 18+, Deno, Bun and edge functions.
const { sha256 } = require('./sha256.cjs');

const VERSION = '1.0.0';
const EVENTS = 'https://api.seenlab.io/api/t/events';
const MAX_QUEUE = 1000;
const MAX_BATCH = 50;

/** The server reads 8 to 64 letters, digits and dashes. Any other id (42, an email…) is sent as a hash, always the same one. */
function person(id) {
  const s = String(id ?? '');
  return /^[A-Za-z0-9-]{8,64}$/.test(s) ? s : s && sha256(s).slice(0, 40);
}

class Seenlab {
  #key;
  #debug;
  #endpoint;
  #every;
  #queue = [];
  #timer = null;
  #running = null;
  #failures = 0;
  #retryAt = 0;
  #off = false;

  /**
   * @param {string} key your project key, from Seenlab: Money, Connect. Without one the client does nothing (handy in tests).
   * @param {{debug?: boolean, endpoint?: string, flushInterval?: number}} [options]
   */
  constructor(key, options = {}) {
    this.#key = String(key || '').trim();
    this.#debug = !!options.debug;
    this.#endpoint = options.endpoint || EVENTS;
    this.#every = options.flushInterval ?? (this.#debug ? 1000 : 10000);
    if (!/^sl_[a-z0-9]{10}$/.test(this.#key)) {
      this.#off = true;
      this.#say(`"${this.#key}" is not a project key. Copy it from Seenlab: Money, Connect. Nothing is sent.`);
    } else if (typeof process !== 'undefined' && typeof process.once === 'function') {
      // the process is about to end by itself: send what is left first
      process.once('beforeExit', () => { this.flush(); });
    }
  }

  /** A customer made an account. Counted once per customer. */
  signup(customerId, options) { this.#add(customerId, { n: 'signup' }, options); }
  /** A customer saw your prices. Counted once per customer. */
  paywall(customerId, options) { this.#add(customerId, { n: 'paywall' }, options); }
  /** A customer started a free trial. Counted once per customer. */
  trial(customerId, options) { this.#add(customerId, { n: 'trial' }, options); }
  /** A customer paid. With a transaction id the same payment never counts twice. */
  purchase(customerId, amount, currency = 'USD', transactionId, options) {
    const v = Number(amount);
    if (!Number.isFinite(v) || v <= 0) return this.#say('purchase ignored: the amount must be more than 0');
    this.#add(customerId, { n: 'purchase', v, cur: String(currency || 'USD').toUpperCase(), ...(transactionId ? { tx: String(transactionId) } : {}) }, options);
  }
  /** Anything else, under the name you give it (at most 40 characters). */
  track(customerId, name, options) {
    const n = String(name ?? '').trim().slice(0, 40);
    if (!n) return this.#say('an event without a name is ignored');
    this.#add(customerId, { n }, options);
  }

  /** Sends everything that waits. Await it where the process stops right after the answer (serverless, scripts). Never throws. */
  flush() {
    if (!this.#running) {
      this.#running = this.#send().catch((e) => this.#say('error: ' + e.message)).then(() => {
        this.#running = null;
        this.#plan();
      });
    }
    return this.#running;
  }

  /** Sends what is left and stops. */
  async close() {
    await this.flush();
    if (this.#queue.length && !this.#off) {
      this.#retryAt = 0;
      await this.flush();
    }
    this.#off = true;
    clearTimeout(this.#timer);
  }

  #add(customerId, event, options) {
    if (this.#off) return;
    const u = person(customerId);
    if (!u) return this.#say(`${event.n} ignored: it needs a customer id`);
    const co = /^[A-Za-z]{2}$/.test(options?.country || '') ? options.country.toUpperCase() : undefined;
    this.#queue.push({ u, co, e: { ...event, t: Date.now() } });
    if (this.#queue.length > MAX_QUEUE) this.#queue.shift();
    if (this.#queue.length >= 20 && Date.now() >= this.#retryAt) this.flush();
    else this.#plan();
  }

  #plan() {
    if (this.#timer || this.#off || !this.#queue.length) return;
    this.#timer = setTimeout(() => {
      this.#timer = null;
      this.flush();
    }, Math.max(this.#every, this.#retryAt - Date.now()));
    this.#timer?.unref?.(); // never keeps the process alive
  }

  async #send() {
    while (this.#queue.length && !this.#off && Date.now() >= this.#retryAt) {
      // a batch belongs to one customer
      const { u, co } = this.#queue[0];
      const part = this.#queue.filter((q) => q.u === u && q.co === co).slice(0, MAX_BATCH);
      const names = part.map((q) => q.e.n).join(', ');
      const done = () => { this.#queue = this.#queue.filter((q) => !part.includes(q)); };
      let status = 'no connection', answer = {};
      try {
        const r = await fetch(this.#endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'User-Agent': 'seenlab-node/' + VERSION },
          body: JSON.stringify({ k: this.#key, u, pf: 'server', co, sdk: 'node/' + VERSION, e: part.map((q) => q.e) }),
          signal: AbortSignal.timeout(10000),
        });
        status = r.status;
        answer = await r.json().catch(() => ({}));
      } catch { /* no answer: tried again below */ }

      if (status === 401) {
        this.#off = true;
        this.#queue = [];
        this.#say('the server does not know this project key. Copy it from Seenlab: Money, Connect. Nothing more is sent.');
      } else if (typeof status !== 'number' || status === 408 || status === 429 || status >= 500) {
        const wait = Math.min(300, 5 * 2 ** Math.min(this.#failures++, 9));
        this.#retryAt = Date.now() + wait * 1000;
        this.#say(`${names} not sent (${status}), kept for the next try in ${wait} s`);
      } else {
        this.#failures = 0;
        done();
        this.#say(status < 300 ? `sent ${names} → ${status}, counted ${answer.counted ?? 0} of ${part.length}` : `the server refused ${names} (${status}): ${answer.error || 'no reason given'}`);
      }
    }
  }

  #say(line) {
    if (this.#debug) console.log('[Seenlab] ' + line);
  }
}

// The browser's calls do nothing here, so pages that are also rendered on the server can use them.
Object.assign(Seenlab, { version: VERSION });
for (const m of ['start', 'signup', 'paywall', 'trial', 'purchase', 'track', 'optOut']) Seenlab[m] = () => {};

Object.defineProperty(exports, '__esModule', { value: true });
exports.Seenlab = Seenlab;
exports.default = Seenlab;

import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { Seenlab } from 'seenlab';
import { Seenlab as FromSubpath } from 'seenlab/node';

const KEY = 'sl_abcdefghij';

async function server(t) {
  const seen = [];
  const s = { status: 200, seen, url: '' };
  const http = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      seen.push(JSON.parse(body));
      res.writeHead(s.status, { 'Content-Type': 'application/json' });
      res.end('{"ok":true,"counted":1}');
    });
  });
  await new Promise((r) => http.listen(0, '127.0.0.1', r));
  s.url = `http://127.0.0.1:${http.address().port}/api/t/events`;
  t.after(() => { http.close(); http.closeAllConnections(); });
  return s;
}

test('sends one batch per customer, in the server\'s words', async (t) => {
  const s = await server(t);
  const client = new Seenlab(KEY, { endpoint: s.url });
  client.signup('customer-0001', { country: 'de' });
  client.purchase('customer-0002', 49, 'eur', 'inv_1');
  client.track('customer-0002', 'report made');
  await client.flush();
  assert.equal(s.seen.length, 2);
  const [a, b] = s.seen;
  assert.deepEqual({ ...a, e: a.e.map((e) => e.n) }, { k: KEY, u: 'customer-0001', pf: 'server', co: 'DE', sdk: 'node/1.0.0', e: ['signup'] });
  assert.equal(b.u, 'customer-0002');
  assert.equal(b.e.length, 2);
  const { t: at, ...purchase } = b.e[0];
  assert.deepEqual(purchase, { n: 'purchase', v: 49, cur: 'EUR', tx: 'inv_1' });
  assert.ok(Math.abs(at - Date.now()) < 5000);
  await client.close();
});

test('ids the server cannot read are sent as a hash', async (t) => {
  const s = await server(t);
  const client = new Seenlab(KEY, { endpoint: s.url });
  client.signup(42);
  client.signup('someone@example.com');
  client.signup('');
  await client.flush();
  assert.equal(s.seen.length, 2);
  assert.equal(s.seen[0].u, '73475cb40a568e8da8a045ced110137e159f890a');
  assert.match(s.seen[1].u, /^[0-9a-f]{40}$/);
});

test('keeps events when the server is down and sends them later, once', async (t) => {
  const s = await server(t);
  s.status = 503;
  const client = new Seenlab(KEY, { endpoint: s.url });
  client.signup('customer-0001');
  await client.flush();
  assert.equal(s.seen.length, 1);
  await client.flush();
  assert.equal(s.seen.length, 1, 'waits before the next try');
  s.status = 200;
  await client.close();
  assert.equal(s.seen.length, 2);
  assert.deepEqual(s.seen[0].e, s.seen[1].e);
});

test('an unknown key stops the client', async (t) => {
  const s = await server(t);
  s.status = 401;
  const client = new Seenlab(KEY, { endpoint: s.url });
  client.signup('customer-0001');
  await client.flush();
  client.signup('customer-0002');
  await client.flush();
  assert.equal(s.seen.length, 1);
});

test('never throws: no key, no network, bad values', async () => {
  const none = new Seenlab(undefined);
  none.signup('customer-0001');
  await none.flush();
  const lost = new Seenlab(KEY, { endpoint: 'http://127.0.0.1:1/' });
  lost.purchase('customer-0001', NaN);
  lost.purchase('customer-0001', -5);
  lost.track('customer-0001', '');
  lost.signup(null);
  lost.track('customer-0001', 'x');
  await lost.flush();
  await lost.close();
});

test('more than 50 events of one customer go in several requests', async (t) => {
  const s = await server(t);
  const client = new Seenlab(KEY, { endpoint: s.url });
  for (let i = 0; i < 120; i++) client.track('customer-0001', 'e' + i);
  await client.flush();
  assert.equal(s.seen.reduce((n, b) => n + b.e.length, 0), 120);
  assert.ok(s.seen.every((b) => b.e.length <= 50));
});

test('sends what is left when a script ends, and does not keep it alive', async (t) => {
  const s = await server(t);
  const begin = Date.now();
  const { spawn } = await import('node:child_process');
  await new Promise((r) => spawn(process.execPath, ['--input-type=module', '-e', `import { Seenlab } from 'seenlab'; new Seenlab('${KEY}', { endpoint: '${s.url}' }).signup('customer-0001');`],
    { cwd: new URL('..', import.meta.url), stdio: 'inherit' }).on('exit', r));
  assert.equal(s.seen.length, 1);
  assert.ok(Date.now() - begin < 6000);
});

test('the package gives servers the server client and browsers the browser client', () => {
  const require = createRequire(import.meta.url);
  assert.equal(FromSubpath, Seenlab);
  assert.equal(typeof require('seenlab').Seenlab, 'function');
  assert.equal(require('seenlab').default, require('seenlab').Seenlab);
  assert.equal(typeof require('seenlab/node').Seenlab.prototype.flush, 'function');
  Seenlab.start(KEY); // rendering a page on the server: nothing happens
  Seenlab.paywall();
  const out = execFileSync(process.execPath, ['--conditions=browser', '--input-type=module', '-e', "import { Seenlab } from 'seenlab'; Seenlab.start('sl_abcdefghij'); Seenlab.signup(); console.log(import.meta.resolve('seenlab'))"],
    { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
  assert.match(out, /src\/browser\.js/);
});

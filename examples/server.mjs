// SEENLAB_KEY=sl_xxxxxxxxxx node examples/server.mjs   (also with "deno run --allow-net --allow-env" and "bun run")
import { Seenlab } from '../src/node.js';

const key = globalThis.process?.env?.SEENLAB_KEY;
const seenlab = new Seenlab(key, { debug: true });

seenlab.signup('example-customer', { country: 'DE' });
seenlab.track('example-customer', 'example event');
await seenlab.flush();

// Writes cjs/ from src/ and types/. Run it after a change: npm run cjs. "npm test" fails when the two differ.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
export function toCjs(code) {
  const names = [];
  let main = '';
  const out = code
    .replace(/^import \{ (.+?) \} from '(.+?)';$/gm, (_, what, file) => `const { ${what} } = require('${file.replace(/^\.\/(.+)\.js$/, './$1.cjs')}');`)
    .replace(/^export (class|function|const) (\w+)/gm, (_, kind, name) => { names.push(name); return `${kind} ${name}`; })
    .replace(/^export \{ (.+?) \};$/gm, (_, list) => { names.push(...list.split(', ')); return ''; })
    .replace(/^export default (\w+);$/gm, (_, name) => { main = name; return ''; })
    .trimEnd();
  const marker = main ? `Object.defineProperty(exports, '__esModule', { value: true });\n` : '';
  const body = `${out}\n\n${marker}${names.map((n) => `exports.${n} = ${n};`).join('\n')}\n${main ? `exports.default = ${main};\n` : ''}`;
  return body.startsWith("'use client';") ? body : `'use strict';\n${body}`;
}
export function files() {
  const out = {};
  for (const f of readdirSync(new URL('src/', root))) out[f.replace(/\.js$/, '.cjs')] = toCjs(readFileSync(new URL('src/' + f, root), 'utf8'));
  for (const f of readdirSync(new URL('types/', root))) out[f.replace(/\.d\.ts$/, '.d.cts')] = readFileSync(new URL('types/' + f, root), 'utf8').replace(/(from '\.\/\w+)\.js'/g, "$1.cjs'");
  return out;
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  mkdirSync(new URL('cjs/', root), { recursive: true });
  for (const [name, code] of Object.entries(files())) writeFileSync(new URL('cjs/' + name, root), code);
}

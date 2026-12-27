#!/usr/bin/env node
// hash-proof — check every hand-written SHA in your files against the platform's own crypto.
//   node bin/hash-proof.mjs <file or folder> [more…] [--json out.json]
// Exits 1 when a hash is wrong, 2 when there is nothing to read. It RUNS the hash code it finds, in a worker thread with
// a time limit, so point it at code you would run anyway.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { observe } from '../src/probe.mjs';
import { truths, check } from '../src/run.mjs';

const BODY = `const { parentPort, workerData: d } = require('node:worker_threads');\n${observe.toString()}\nobserve(d.source, d.name, d.texts, d.bytes, d.known).then((r) => parentPort.postMessage(r));`;
export const sandbox = (source, name, texts, bytes, known) => new Promise((done) => {
  const w = new Worker(BODY, { eval: true, workerData: { source, name, texts, bytes, known }, env: {}, stdout: true, stderr: true });
  const stop = (r) => { clearTimeout(t); w.terminate(); done(r); };
  const t = setTimeout(() => stop({ error: 'it did not finish in 20 seconds' }), 20000);
  w.once('message', stop);
  w.once('error', (e) => stop({ error: String((e && e.message) || e) }));
  w.once('exit', () => stop({ error: 'it stopped without an answer' }));
});
export function* walk(p) {
  if (statSync(p).isFile()) { yield p; return; }
  for (const e of readdirSync(p, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git' || e.isSymbolicLink()) continue;
    if (e.isDirectory()) yield* walk(`${p}/${e.name}`);
    else if (/\.(m?js|cjs|html?)$/i.test(e.name)) yield `${p}/${e.name}`;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), j = args.indexOf('--json'), out = j < 0 ? null : args.splice(j, 2)[1];
  if (!args.length) { console.error('usage: node bin/hash-proof.mjs <file or folder> [more] [--json out.json]'); process.exit(2); }
  const truth = await truths(globalThis.crypto.subtle), rows = [];
  let read = 0;
  for (const a of args) for (const f of walk(a)) {
    read++;
    const r = await check(readFileSync(f, 'utf8'), truth, sandbox);
    if (r.status === 'none') continue;
    rows.push({ file: f, ...r });
    console.log(`${r.status === 'right' ? 'RIGHT    ' : r.status === 'wrong' ? 'WRONG    ' : r.status === 'partly' ? 'PARTLY   ' : 'UNREACHED'} ${f}`);
    for (const h of r.hashes) if (h.status === 'wrong') console.log(`          ${h.name} (line ${h.line}, ${h.algo}): ${h.cause.join('; ')}`);
  }
  const n = (s) => rows.filter((r) => r.status === s).length;
  console.log(`${read} files read, ${rows.length} with a hand-written SHA: ${n('right')} right, ${n('wrong')} wrong, ${n('partly')} partly reached, ${n('unreached')} not reached`);
  if (out) writeFileSync(out, JSON.stringify({ kind: 'hash-proof/1', read, rows }, null, 1) + '\n');
  process.exit(!read ? 2 : n('wrong') ? 1 : 0);
}

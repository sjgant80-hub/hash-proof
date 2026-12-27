// estate-run.mjs — make the sealed run: every control, then every distinct file on a list, through the gated check.
//   node scripts/estate-run.mjs <list.json>      list: [{ path, copies }], one row per distinct file
// data/run.json carries each file's SHA-256, its number of copies and its verdict. No path and no name is written.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { truths, check } from '../src/run.mjs';
import { BROKEN, SOUND } from '../src/controls.mjs';
import { INPUTS } from '../src/probe.mjs';
import { sandbox } from '../bin/hash-proof.mjs';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const list = JSON.parse(readFileSync(process.argv[2], 'utf8')), truth = await truths(globalThis.crypto.subtle);
const broken = [], sound = [], files = [];
for (const c of BROKEN) { const r = await check(c.code, truth, sandbox); broken.push({ id: c.id, caught: r.status === 'wrong' && r.hashes.some((h) => h.cause.some((x) => x.includes(c.says))) }); }
for (const c of SOUND) { const r = await check(c.code, truth, sandbox); sound.push({ id: c.id, cleared: r.status === 'right' }); }
for (const { path, copies } of list) {
  const b = readFileSync(path), r = await check(b.toString('utf8'), truth, sandbox);
  files.push({ sha256: sha(b), copies, status: r.status, tables: r.tables, reached: r.reached, untried: r.untried, cause: [...new Set(r.hashes.flatMap((h) => h.cause))] });
}
files.sort((a, b) => (a.sha256 < b.sha256 ? -1 : 1));
writeFileSync('data/run.json', JSON.stringify({ kind: 'hash-proof-run/1', seal: sha(readFileSync('SEAL.json')), node: process.version, inputs: INPUTS.length, planned: list.length, broken, sound, files }, null, 1) + '\n');
writeFileSync('data/published.json', JSON.stringify({ run: true }) + '\n');

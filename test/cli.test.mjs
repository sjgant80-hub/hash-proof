import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { BROKEN, SOUND } from '../src/controls.mjs';
const BIN = fileURLToPath(new URL('../bin/hash-proof.mjs', import.meta.url));
const run = (...a) => spawnSync(process.execPath, [BIN, ...a], { encoding: 'utf8' });

test('the command line: a folder in, a verdict per file, an exit code a build can stop on', () => {
  const d = mkdtempSync(`${tmpdir()}/hash-proof-`);
  try {
    mkdirSync(`${d}/node_modules`); writeFileSync(`${d}/node_modules/x.js`, BROKEN[0].code);
    writeFileSync(`${d}/good.mjs`, SOUND[0].code); writeFileSync(`${d}/plain.js`, 'const a = 1;'); writeFileSync(`${d}/note.txt`, BROKEN[0].code);
    const ok = run(d, '--json', `${d}/out.json`);
    assert.equal(ok.status, 0, ok.stderr); assert.match(ok.stdout, /RIGHT\s+.*good\.mjs/); assert.match(ok.stdout, /2 files read, 1 with a hand-written SHA: 1 right, 0 wrong/);
    assert.equal(JSON.parse(readFileSync(`${d}/out.json`, 'utf8')).rows[0].status, 'right');
    writeFileSync(`${d}/bad.js`, BROKEN[0].code);
    const bad = run(d); assert.equal(bad.status, 1); assert.match(bad.stdout, /WRONG\s+.*bad\.js\n\s+sha256 \(line 4, SHA-256\): .*leaves 55/);
    writeFileSync(`${d}/exit.js`, `function sha256(s) { process.exit(0); return 0x428a2f98; }`);
    assert.match(run(`${d}/exit.js`).stdout, /UNREACHED/);
    assert.equal(run().status, 2);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

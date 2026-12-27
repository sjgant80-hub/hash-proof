import { test } from 'node:test';
import assert from 'node:assert/strict';
import { observe } from '../src/probe.mjs';
import { ABC } from '../src/judge.mjs';
import R from '../src/run.mjs';
import C from '../src/controls.mjs';
const { BROKEN, SOUND } = C, truth = await R.truths(globalThis.crypto.subtle);
const inline = (...a) => observe(...a);

test('the controls: every planted mistake is caught and named, every sound hash is cleared', async () => {
  assert.equal(BROKEN.length, 11); assert.equal(SOUND.length, 14);
  for (const c of BROKEN) { const r = await R.check(c.code, truth, inline); assert.equal(r.status, 'wrong', c.id); assert.ok(r.hashes.some((h) => h.cause.some((x) => x.includes(c.says))), `${c.id}: ${JSON.stringify(r.hashes.map((h) => h.cause))}`); }
  for (const c of SOUND) { const r = await R.check(c.code, truth, inline); assert.equal(r.status, 'right', `${c.id}: ${JSON.stringify(r.hashes.map((h) => [h.name, h.cause, h.why]))}`); assert.ok(r.hashes.every((h) => h.status !== 'wrong'), c.id); }
});

test('check: a file with no table, one too deep to reach, and one with too much to try', async () => {
  assert.deepEqual(await R.check('const a = 1;', truth, inline), { status: 'none', tables: 0, reached: 0, untried: 0, hashes: [] });
  assert.deepEqual(await R.check('go([0x428a2f98]);', truth, inline), { status: 'unreached', tables: 1, reached: 0, untried: 0, hashes: [] });
  let calls = 0;
  const many = Array.from({ length: R.MOST + 3 }, (_, i) => `function f${i}() { return 0x428a2f98; }`).join('\n');
  const r = await R.check(many, truth, async (code, name, texts, bytes, known) => { calls++; assert.equal(texts.length, 296); assert.equal(bytes.length, 293); assert.equal(known, ABC); return { error: `no ${name}` }; });
  assert.deepEqual([r.status, r.untried, r.hashes.length, calls], ['unreached', 3, 40, 40]);
  assert.deepEqual([r.hashes[0].name, r.hashes[0].line, r.hashes[0].why], ['f0', 1, 'no f0']);
  const two = `<!doctype html><script>${SOUND[0].code}</script><script>${BROKEN[0].code}\nfunction eventId(s) { return sha256(s); }</script>`;
  const p = await R.check(two, truth, inline); assert.equal(p.tables, 2); assert.equal(p.reached, 2); assert.equal(p.status, 'wrong');
  assert.deepEqual(p.hashes.map((h) => [h.name, h.status]), [['sha256', 'right'], ['sha256', 'wrong'], ['eventId', 'wrong']]);
});

test('a file is right only when every hash in it was reached', async () => {
  const p = await R.check(`${SOUND[0].code}\ngo([0x5a827999]);`, truth, inline);
  assert.deepEqual([p.status, p.tables, p.reached], ['partly', 2, 1]);
  const w = await R.check(`${BROKEN[0].code}\ngo([0x5a827999]);`, truth, inline);
  assert.deepEqual([w.status, w.tables, w.reached], ['wrong', 2, 1]);
  const both = await R.check(`${SOUND[0].code}\nfunction again(s) { return sha256(s); }`, truth, inline);
  assert.deepEqual([both.status, both.tables, both.reached, both.hashes.length, both.hashes[0].table], ['right', 1, 1, 2, both.hashes[1].table]);
});

test('the page says how many planted mistakes the usual two checks miss: 8 of 11', async () => {
  const { createHash } = await import('node:crypto'), { readFileSync } = await import('node:fs');
  const native = (s) => createHash('sha256').update(s).digest('hex');
  const missed = BROKEN.filter((c) => { const h = new Function(`${c.code};return sha256;`)(); return h('abc') === native('abc') && h('') === native(''); });
  assert.equal(missed.length, 8);
  assert.ok(readFileSync(new URL('../page/template.html', import.meta.url), 'utf8').includes(`Misses ${missed.length} of our ${BROKEN.length} planted mistakes`));
});

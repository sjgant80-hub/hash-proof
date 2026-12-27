import { test } from 'node:test';
import assert from 'node:assert/strict';
import K from '../src/claims.mjs';

const f = (status, copies = 1) => ({ status, copies });
const good = () => ({ planned: 10, files: Array.from({ length: 10 }, () => f('right', 2)), broken: [{ caught: true }, { caught: true }], sound: [{ cleared: true }] });
const passes = (run) => K.verdicts(run).map((v) => v.pass);
const says = (run) => K.verdicts(run).map((v) => v.result);

test('with no run every claim is pending: never passed, never failed, by default', () => {
  for (const bad of [null, undefined, 7, 'x', {}, [], { ...good(), files: 1 }, { ...good(), broken: null }, { ...good(), sound: {} }, { ...good(), planned: 0 }, { ...good(), planned: 1.5 }, { ...good(), planned: -1 }]) {
    assert.deepEqual(passes(bad), [null, null, null, null, null]); assert.deepEqual(K.receipts(bad), []);
    for (const s of says(bad)) assert.equal(s, 'the run has not been made');
  }
  assert.deepEqual(K.verdicts(null).map((v) => [v.id, v.name, v.bar]), K.CLAIMS.map((c) => [c.id, c.name, c.bar]));
  assert.equal(K.REACH, 0.9); assert.match(K.CLAIMS[3].bar, /at least 90% of/);
});

test('a clean run passes all five', () => {
  assert.deepEqual(passes(good()), [true, true, true, true, true]);
  assert.deepEqual(says(good()), ['10 of 10 files have a verdict', '2 of 2 planted mistakes caught and named', '1 of 1 correct hashes cleared', '10 of 10 real files fully reached', 'none of our own files is wrong']);
});

test('each claim fails for its own reason and no other', () => {
  assert.deepEqual(passes({ ...good(), planned: 11 }), [false, true, true, true, true]);
  const g = good(); g.files[0] = f('lost'); assert.equal(says(g)[0], '9 of 10 files have a verdict');
  assert.deepEqual(passes({ ...good(), broken: [{ caught: true }, { caught: 1 }] }), [true, false, true, true, true]); assert.equal(passes({ ...good(), broken: [] })[1], false);
  assert.deepEqual(passes({ ...good(), sound: [{ cleared: false }, null] }), [true, true, false, true, true]); assert.equal(passes({ ...good(), sound: [] })[2], false);
  const wrong = good(); wrong.files[3] = f('wrong'); assert.deepEqual(passes(wrong), [true, true, true, true, false]); assert.equal(says(wrong)[4], '1 of our own files is wrong');
  wrong.files[4] = f('wrong'); assert.equal(says(wrong)[4], '2 of our own files are wrong');
});

test('reach: nine in ten passes, one fewer does not, and a file with no hash is not counted', () => {
  const r = good(); r.files[0] = f('partly'); assert.equal(passes(r)[3], true); r.files[1] = f('unreached'); assert.equal(passes(r)[3], false); assert.equal(says(r)[3], '8 of 10 real files fully reached'); assert.equal(passes(r)[0], true);
  const n = good(); n.files[0] = f('none'); assert.equal(says(n)[3], '9 of 9 real files fully reached'); assert.equal(passes(n)[0], true);
  const none = { ...good(), files: Array.from({ length: 10 }, () => f('none')) }; assert.equal(passes(none)[3], false);
});

test('receipts: the page\'s numbers are counts of the run', () => {
  const r = good(); r.files[0] = f('wrong', 5); r.files[1] = f('none', 100); r.files[2] = f('right', 'x'); r.broken.push({ caught: 'yes' }); r.sound.push({}, {}); r.files.push(null);
  assert.deepEqual(K.receipts(r).map((x) => [x.was, x.now]), [['10', '8'], ['3', '2'], ['3', '1']]); assert.match(K.receipts(r)[0].label, /\(19 copies\)/);
});

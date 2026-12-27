import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import J from '../src/judge.mjs';
import P from '../src/probe.mjs';
import R from '../src/run.mjs';
const { INPUTS, build, observe } = P, { ABC, judge, settle, overall } = J;
const isText = (i) => i.kind === 'text' || i.kind === 'word';
const truth = await R.truths(globalThis.crypto.subtle);
const nodeName = { 'SHA-1': 'sha1', 'SHA-256': 'sha256', 'SHA-384': 'sha384', 'SHA-512': 'sha512' };
// an answer sheet with every answer right, then the ones `miss` picks made wrong
const seen = (miss = () => false, { algo = 'SHA-256', takes = 'both', ...more } = {}) => {
  const sheet = (list) => list.map((i) => (miss(i) ? 'f'.repeat(ABC[algo].length) : truth[algo][i.id]));
  return { how: 'h(input)', abc: ABC[algo], again: true, changed: false, text: takes === 'bytes' ? null : sheet(INPUTS.filter(isText)), bytes: takes === 'text' ? null : sheet(INPUTS.filter((i) => !isText(i))), ...more };
};
const cause = (...a) => judge(seen(...a), truth).cause;

test('the truth is the platform\'s, held to node\'s own hashes on every input', () => {
  for (const algo of Object.keys(ABC)) {
    assert.equal(createHash(nodeName[algo]).update('abc').digest('hex'), ABC[algo]);
    assert.equal(Object.keys(truth[algo]).length, INPUTS.length);
    for (const i of INPUTS) assert.equal(truth[algo][i.id], createHash(nodeName[algo]).update(isText(i) ? new TextEncoder().encode(build(i)) : build(i)).digest('hex'), `${algo} ${i.id}`);
  }
});

test('the inputs: every length to 260, both sides of the larger edges, words, and a window', () => {
  assert.equal(new Set(INPUTS.map((i) => i.id)).size, INPUTS.length);
  assert.equal(INPUTS.length, 292 * 2 + 5);
  for (let n = 0; n <= 260; n++) { assert.equal(build({ kind: 'text', n }).length, n); assert.equal(build({ kind: 'bytes', n }).length, n); }
  for (const n of [311, 313, 511, 513, 1015, 1025, 4087, 4097, 65527, 65528, 65537]) assert.ok(P.LENGTHS.includes(n), String(n));
  assert.match(build({ kind: 'text', n: 300 }), /^[!-z]+$/); assert.equal(new Set(build({ kind: 'text', n: 90 })).size, 90);
  assert.equal(build({ kind: 'text', n: 3 }), '!@_'); assert.deepEqual([...build({ kind: 'bytes', n: 3 })], [13, 180, 91]);
  const v = build(INPUTS.at(-1)); assert.equal(v.length, 40); assert.equal(v.byteOffset, 8); assert.equal(v.buffer.byteLength, 64); assert.equal(new Uint8Array(v.buffer)[0], 7); assert.equal(v[0], 13);
  assert.deepEqual(P.WORDS.map(([, w]) => [w.length, new TextEncoder().encode(w).length]), [[4, 5], [2, 4], [5, 7], [3, 5]]);
});

test('a right answer sheet is right, for each hash and each way of taking input', () => {
  for (const algo of Object.keys(ABC)) assert.deepEqual(judge(seen(undefined, { algo }), truth), { status: 'right', note: null, algo, how: 'h(input)', takes: 'text and bytes', tested: 589, wrong: [], cause: [], why: null });
  const t = judge(seen(undefined, { takes: 'text' }), truth), b = judge(seen(undefined, { takes: 'bytes' }), truth);
  assert.deepEqual([t.takes, t.tested, b.takes, b.tested], ['text', 296, 'bytes', 293]);
  const short = seen(); short.abc = short.abc.slice(0, 16); short.text = short.text.map((h) => h.slice(0, 16)); short.bytes = short.bytes.map((h) => h.slice(0, 16));
  assert.equal(judge(short, truth).status, 'right');
});

test('each cause is named from the lengths that are wrong', () => {
  const at = (f) => (i) => (i.kind === 'text' || i.kind === 'bytes') && f(i.n);
  assert.deepEqual(cause(at((n) => n % 64 === 55)), ['wrong whenever the length leaves 55 after dividing by 64: it adds one padding block too many there']);
  assert.deepEqual(cause(at((n) => n % 128 === 111), { algo: 'SHA-512' }), ['wrong whenever the length leaves 111 after dividing by 128: it adds one padding block too many there']);
  assert.deepEqual(cause(at((n) => n % 128 === 111), { algo: 'SHA-384' }), cause(at((n) => n % 128 === 111), { algo: 'SHA-512' }));
  assert.deepEqual(cause(at((n) => n % 64 === 55), { algo: 'SHA-1' }), cause(at((n) => n % 64 === 55)));
  assert.deepEqual(cause(at((n) => n % 64 >= 56)), ['wrong whenever the length leaves 56 to 63 after dividing by 64: the padding is wrong there']);
  assert.deepEqual(cause(at((n) => [3, 9].includes(n % 64))), ['wrong whenever the length leaves 3, 9 after dividing by 64: the padding is wrong there']);
  assert.deepEqual(cause(at((n) => n % 64 === 54)), ['wrong whenever the length leaves 54 after dividing by 64: the padding is wrong there']);
  assert.deepEqual(cause(at((n) => n >= 56)), ['wrong at every length from 56 bytes up']);
  assert.deepEqual(cause(at((n) => n === 55 || n === 119)), ['wrong at 2 of 292 lengths, the first of them 55']);
  assert.deepEqual(cause(at((n) => n % 64 === 55), { takes: 'bytes' }), cause(at((n) => n % 64 === 55)));
  assert.deepEqual(cause(() => true), ['wrong at every length: a constant, a rotation or the length field is wrong']);
});

test('text and windows: named only when the lengths themselves are right', () => {
  const id = (...ids) => (i) => ids.includes(i.id);
  assert.match(cause(id('two-byte'))[0], /does not hash the UTF-8 bytes/); assert.match(cause(id('three-byte', 'four-byte'))[0], /does not hash the UTF-8 bytes/); assert.equal(cause(id('three-byte', 'four-byte')).length, 1);
  assert.match(cause(id('four-byte', 'unpaired'))[0], /emoji/);
  assert.match(cause(id('view'))[0], /window into a larger buffer/);
  assert.deepEqual(cause((i) => i.kind === 'text' && i.n % 64 === 55 || i.id === 'four-byte' || i.id === 'two-byte').length, 1);
  assert.deepEqual(cause((i) => i.kind === 'bytes' && i.n % 64 === 55 || i.id === 'view').length, 1);
  const lone = judge(seen(id('unpaired')), truth);
  assert.deepEqual([lone.status, lone.cause, lone.wrong], ['right', [], ['unpaired']]); assert.match(lone.note, /half of a character pair/);
  assert.equal(judge(seen(id('unpaired', 'view')), truth).note, null);
});

test('state kept between calls and changed input are wrong even with every digest right', () => {
  const s = judge(seen(undefined, { again: false }), truth), c = judge(seen(undefined, { changed: true }), truth);
  assert.equal(s.status, 'wrong'); assert.deepEqual(s.cause, ['the same input gave two different answers: it keeps state between calls']);
  assert.equal(c.status, 'wrong'); assert.deepEqual(c.cause, ['it changes the bytes it is given']);
});

test('no answer is never a pass and never an accusation', () => {
  const none = (why) => ({ status: 'unreached', note: null, algo: null, how: null, takes: null, tested: 0, wrong: [], cause: [], why });
  for (const bad of [null, undefined, 7, 'x', {}, { abc: 5 }]) assert.deepEqual(judge(bad, truth), none('it gave no answer'));
  assert.deepEqual(judge({ error: 'boom', abc: ABC['SHA-1'] }, truth), none('boom'));
  for (const [s, t] of [[{ abc: 'ffff' }, truth], [seen(), null], [seen(), {}]]) assert.deepEqual(judge(s, t), none('not a hash this page knows'));
  assert.equal(judge(seen(undefined, { abc: 'f'.repeat(64) }), truth).algo, 'SHA-256'); assert.equal(judge(seen(undefined, { abc: 'f'.repeat(40), algo: 'SHA-1' }), truth).algo, 'SHA-1');
  assert.equal(judge(seen(undefined, { abc: 'f'.repeat(96), algo: 'SHA-384' }), truth).algo, 'SHA-384'); assert.equal(judge(seen(undefined, { abc: 'f'.repeat(128), algo: 'SHA-512' }), truth).algo, 'SHA-512');
});

test('settle and overall', () => {
  const v = (name, status) => ({ name, status, cause: ['c'], wrong: ['w'] });
  const cleared = { name: 'eventId', status: 'unreached', cause: [], wrong: [], why: 'built on a hash that is right, and does something of its own' };
  assert.deepEqual(settle([v('sha256', 'right'), v('eventId', 'wrong'), v('sha1', 'wrong'), v('_sha', 'wrong'), v('x', 'unreached')]), [v('sha256', 'right'), cleared, v('sha1', 'wrong'), v('_sha', 'wrong'), v('x', 'unreached')]);
  assert.deepEqual(settle([v('eventId', 'wrong'), v('x', 'unreached')]), [v('eventId', 'wrong'), v('x', 'unreached')]);
  assert.equal(overall([v('a', 'right'), v('b', 'wrong')]), 'wrong'); assert.equal(overall([v('a', 'unreached'), v('b', 'right')]), 'right');
  assert.equal(overall([v('a', 'unreached'), null]), 'unreached'); assert.equal(overall([]), 'unreached'); assert.equal(overall(null), 'unreached');
});

test('observe finds how the code is called, and reads what it gives back', async () => {
  const ask = (source, name = 'f') => observe(source, name, ['q'], [new Uint8Array([1])], ABC);
  const H = `const H='${ABC['SHA-256']}';`, asBytes = 'H.match(/../g).map((x)=>parseInt(x,16))';
  for (const back of ['H', 'H.toUpperCase()', '{ok:true,hash:H}', asBytes, `new Uint8Array(${asBytes})`, `new Uint8Array(${asBytes}).buffer`, 'new Uint32Array(H.match(/.{8}/g).map((x)=>parseInt(x,16)))', 'Int32Array.from(H.match(/.{8}/g).map((x)=>parseInt(x,16)))', 'H.match(/.{8}/g).map((x)=>parseInt(x,16)|0)', 'Promise.resolve(H)']) {
    const r = await ask(`${H} const f=(x)=>(${back});`); assert.deepEqual([r.how, r.abc, r.again, r.changed, r.text.length, r.bytes.length], ['f(input)', ABC['SHA-256'], true, false, 1, 1], back);
  }
  assert.equal((await ask(`${H} const f={a:1,go:()=>H};`)).how, 'f.go(input)');
  assert.equal((await ask(`${H} class f{update(){return this} digest(){return H}}`)).how, 'new f().update(input).digest()');
  assert.equal((await ask(`${H} class f{update(){} digest(){return H}}`)).how, 'new f().update(input).digest()');
  assert.equal((await ask(`${H} class f{update(){return 1} digest(){return H}}`)).how, 'new f().update(input).digest()');
  const only = await ask(`${H} const f=(x)=>{if(typeof x!=='string')throw 1;return H};`); assert.equal(only.bytes, null); assert.equal(only.text.length, 1);
  const bytes = await ask(`${H} const f=(x)=>typeof x==='string'?null:H;`); assert.equal(bytes.text, null); assert.equal(bytes.abc, ABC['SHA-256']);
  for (const no of ['const f=()=>"abc"', 'const f=()=>5', 'const f=()=>null', 'const f=()=>[1,2]', 'const f=()=>({a:1})', 'const f=()=>[1.5,2,3,4]', 'const f=5', 'const f=null', `const f=()=>'${'e'.repeat(64)}'`, 'const f=()=>"zz"+"0".repeat(62)', "const f=()=>'ba7816b'"]) assert.deepEqual(await ask(no), { error: 'not a plain hash of its input' }, no);
  assert.match((await ask('const f = missing;')).error, /missing is not defined/); assert.equal((await ask('throw 0; const f=1')).error, '0'); assert.equal((await ask('throw null; const f=1')).error, 'null');
});

test('observe: the smallest digest it reads, and words told from bytes', async () => {
  const ask = async (back) => (await observe(`const f=()=>(${back});`, 'f', ['q'], [], { a: '00000001', b: '000000ff000000ff000000ff000000ff', c: 'ffffffff000000010000000100000001', d: '00000100000000010000000100000001' })).abc;
  assert.equal(await ask('[0,0,0,1]'), '00000001'); assert.equal(await ask('new Uint32Array(4).fill(255)'), '000000ff000000ff000000ff000000ff'); assert.equal(await ask('new Int32Array(4).fill(255)'), '000000ff000000ff000000ff000000ff');
  assert.equal(await ask('[-1,1,1,1]'), 'ffffffff000000010000000100000001'); assert.equal(await ask('[256,1,1,1]'), '00000100000000010000000100000001'); assert.equal(await ask('[0,0,1]'), undefined);
  assert.equal((await observe('throw { message: "", toString: () => "plain" };', 'f', [], [], {})).error, 'plain');
});

test('a hash that is wrong even on "abc" is judged by its name, and only a plain hash name', async () => {
  const ask = (name, back = `'${'e'.repeat(64)}'`, guard = '') => observe(`const ${name}=(x)=>{${guard}return ${back}};`, name, ['q'], [new Uint8Array([1])], ABC);
  for (const n of ['sha256', 'SHA256', 'sha', '_sha256', 'sha256Hex', 'sha_1', 'sha512Bytes', 'sha384']) assert.equal((await ask(n)).abc, 'e'.repeat(64), n);
  for (const n of ['hmacSha256', 'sha256Of', 'shape', 'doubleSha256']) assert.equal((await ask(n)).error, 'not a plain hash of its input', n);
  for (const w of [40, 96, 128]) assert.equal((await ask('sha', `'${'e'.repeat(w)}'`)).abc.length, w);
  assert.ok((await ask('sha', `'${'e'.repeat(62)}'`)).error);
  const t = await ask('sha256'); assert.equal(t.bytes, null); assert.equal(t.text.length, 1);
  const b = await ask('sha256', undefined, "if(typeof x==='string')throw 1;"); assert.equal(b.text, null); assert.equal(b.bytes.length, 1);
  assert.equal((await observe(`const o={sha256:()=>'${'e'.repeat(64)}'}`, 'o', [], [], ABC)).how, 'o.sha256(input)');
});

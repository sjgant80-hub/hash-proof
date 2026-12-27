import { test } from 'node:test';
import assert from 'node:assert/strict';
import S from '../src/slice.mjs';
const { mask, scripts, decls, slices } = S;
const T = '0x428a2f98';
const names = (src) => decls(src).map((d) => d.name);
const cut = (src) => Object.fromEntries(decls(src).map((d) => [d.name, src.slice(d.start, d.end)]));
const found = (src) => Object.fromEntries(slices(src).found.map((f) => [f.name, f.code]));

test('mask blanks what is not code, keeps the length and every line end', () => {
  const same = (src, want) => { assert.equal(mask(src), want); assert.equal(mask(src).length, src.length); };
  same('a // b\nc', 'a     \nc');
  same('a /* {\n } */ b', 'a     \n      b');
  same('x = "{" + \'}\';', 'x =     +    ;');
  same('x = "a\\"{" + 1', `x = ${' '.repeat(6)} + 1`);
  same('x = "open\ny', 'x =      \ny');
  same('x = `a{${ f({b:1}) }c}` + 2', 'x = `  ${ f({b:1}) }  ` + 2');
  same('x = `a\\`{` + 2', 'x = `    ` + 2');
  same('x = `${`{${y}`}` + 2', 'x = `${` ${y}`}` + 2');
  same('x = a / b / c;', 'x = a / b / c;');
  same('x = /[/{]"\\//g.test(y)', 'x =          g.test(y)');
  same('return /{/', 'return    ');
  same('f(a) / 2 / {', 'f(a) / 2 / {');
  same('x = `never', 'x = `     ');
  same('/* never', '        ');
  for (const bad of [null, undefined, 7, {}, []]) assert.equal(mask(bad), '');
});

test('scripts: a page gives its inline JavaScript, a module gives itself', () => {
  assert.deepEqual(scripts('const a = "<script>x</script>";'), ['const a = "<script>x</script>";']);
  assert.deepEqual(scripts(' <p><script>a</script><script type="module">b</script><script type=module>c</script><script type="text/javascript">d</script><script type="application/javascript">e</script><script type="application/json">f</script><script type="text/plain">g</script></p>'), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(scripts('<p>none</p>'), ['<p>none</p>']);
  assert.deepEqual(scripts(null), ['']);
});

test('decls: functions, classes and variables, each with its whole text', () => {
  const c = cut('async function a(x = { y: 1 }) { return {}; }\nfunction* g() {}\nclass C { m() {} }\nconst b = [1,\n 2]\nlet d = 1, e = (3, 4), f\nvar h = a\n  .b()\nconst i = 1 +\n 2;z');
  assert.equal(c.a, 'async function a(x = { y: 1 }) { return {}; }');
  assert.equal(c.g, 'function* g() {}'); assert.equal(c.C, 'class C { m() {} }');
  assert.equal(c.b, 'const b = [1,\n 2]');
  assert.equal(c.d, 'let d = 1, e = (3, 4), f'); assert.equal(c.e, c.d); assert.equal(c.f, c.d);
  assert.equal(c.h, 'var h = a\n  .b()'); assert.equal(c.i, 'const i = 1 +\n 2');
  assert.deepEqual(names('for (const x of y) { const z = 1 } o.function; x.const y'), ['z']);
  assert.deepEqual(names('for ( let x = 0;;) {}'), []);
  assert.deepEqual(names('const a = (b, c) => b'), ['a']);
  assert.equal(cut('if (1) { const q = 5 }').q, 'const q = 5 ');
  assert.equal(cut('const last = 5').last, 'const last = 5');
  assert.deepEqual(names('function broken( {'), []); assert.deepEqual(names('} function ok() {}'), ['ok']);
});

test('decls: where each is visible, and which can be called', () => {
  const src = 'const a = 1; { const b = () => 1; { const c = {}; } } const d = function () {}; const e = class {};';
  const d = Object.fromEntries(decls(src).map((x) => [x.name, x]));
  assert.deepEqual(d.a.scope, [-1, src.length]); assert.equal(src[d.b.scope[0]], '{'); assert.ok(d.c.scope[0] > d.b.scope[0]);
  assert.deepEqual([d.a, d.b, d.c, d.d, d.e].map((x) => x.callable), [false, true, true, true, true]);
  assert.equal(decls('function f() {}')[0].callable, true); assert.equal(decls('class F {}')[0].callable, true);
});

test('slices: a hash comes with what it needs, in order, and nothing else', () => {
  const f = found(`const unused = 9;\nconst K = [${T}];\nconst r = (x) => x;\nfunction h(s) { return r(K) + o.unused; }\nfunction top(s) { return h(s); }\nfunction no() { return unused; }`);
  assert.deepEqual(Object.keys(f).sort(), ['h', 'top']);
  assert.equal(f.h, `const K = [${T}];\nconst r = (x) => x;\nfunction h(s) { return r(K) + o.unused; }`);
  assert.equal(f.top, `${f.h};\nfunction top(s) { return h(s); }`);
  assert.ok(found(`const H = [1];\nfunction h() { return [...H, ${T}]; }`).h.startsWith('const H'));
  assert.equal(found(`const H = [1];\nfunction h() { return [o.H, o. H, ${T}]; }`).h.includes('const H'), false);
});

test('slices: a name means the declaration in the smallest block around it', () => {
  const f = found(`const K = [1];\nfunction a() { const K = [${T}]; const g = () => K; return g; }\nfunction b() { return K; }`);
  assert.deepEqual(Object.keys(f).sort(), ['a', 'g']);
  assert.equal(f.g, `const K = [${T}];\nconst g = () => K`);
  const two = found(`const K = [${T}];\n{ const K = [2]; function x() { return K; } }\nfunction y() { return K; }`);
  assert.deepEqual(Object.keys(two), ['y']);
  // told twice in one block, the later one stands
  assert.ok(found(`var v = 1;\nvar v = 2;\nfunction h() { return [v, ${T}]; }`).h.startsWith('var v = 2'));
});

test('slices: one statement is carried once, never inside another, and the smallest piece comes first', () => {
  const f = found(`const a = 1, b = 2, h = () => [a, b, ${T}];\nfunction big(x) { function small() { return h(); } return small() + '                    '; }`);
  assert.equal(f.h, `const a = 1, b = 2, h = () => [a, b, ${T}]`);
  assert.equal(f.big.split('const a').length, 2); assert.equal(f.big.split('function small').length, 2);
  const s = slices(`function outer() { return inner() + "${'x'.repeat(50)}"; }\nfunction inner() { return ${T}; }`).found;
  assert.deepEqual(s.map((x) => [x.name, x.line, x.size]), [['inner', 2, 39], ['outer', 1, 39 + 91]]);
  // a function its own caller already holds is reached through the caller
  assert.deepEqual(Object.keys(found(`function o() { const i = () => [o, ${T}]; return i; }`)), ['o']);
});

test('slices: tables in code are counted, tables in words are not', () => {
  assert.deepEqual(slices(`// ${T}\nconst s = '${T}';`), { tables: 0, found: [] });
  assert.equal(slices(`f(${T}); g(1116352408); h(0x5A827999); i(1518500249); j(21518500249)`).tables, 4);
  assert.deepEqual(slices(`const K = [${T}];`), { tables: 1, found: [] });
  assert.deepEqual(slices(undefined), { tables: 0, found: [] });
});

test('two statements with nothing between them are two, and long text does not exhaust the reader', () => {
  const f = found(`function a(){return ${T}}function b(){return a()}`);
  assert.equal(f.b, `function a(){return ${T}};\nfunction b(){return a()}`);
  const long = `const s = "${'x\\\\'.repeat(200000)}"; /* ${'* '.repeat(200000)}*/ const t = 1;`;
  assert.deepEqual(names(long), ['s', 't']);
  assert.equal(mask('a = "x\\\ny" + 1'), 'a =    \n   + 1'); assert.equal(mask('x = /[a/'), 'x =     '); assert.equal(mask("'a\\'{'+1"), '      +1');
});

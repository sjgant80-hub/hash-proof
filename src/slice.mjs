// slice.mjs — cut the hash code out of any JavaScript, with exactly what it needs to run alone, and nothing else.
//
//   mask(src)     → the same length, with every comment, string, template text and regular expression blanked to spaces
//   scripts(text) → the JavaScript in a file: an HTML page's inline scripts, or the text itself
//   decls(src)    → every named function, class and variable, with where it starts, ends, and the block it is visible in
//   slices(src)   → { tables, found: [{ name, code, table, line, size }] }: each named thing that reaches a hash's constant table
// Pure and total: text in, data out. Nothing here runs the code it reads.
const text = (x) => (typeof x === 'string' ? x : '');
const WORD = /[\w$]/;
// a slash after one of these starts a regular expression; after anything else it divides
const BEFORE_REGEX = /(?:^|[(,=:[!&|?{};+\-*%~^<>\n]|\b(?:return|typeof|case|in|of|void|delete))\s*$/;
// the first round constant of SHA-1, and of SHA-256 (which is also the high half of the first one of SHA-512)
export const TABLE = /0x5a827999|\b1518500249\b|0x428a2f98|\b1116352408\b/gi;

// a comment, a string, or a regular expression, whole; an unclosed one runs to the end of its line (a block comment, of the file)
const COMMENT = /\/\/[^\n]*|\/\*(?:[^*]+|\*(?!\/))*(?:\*\/)?/y, QUOTED = /"(?:[^"\\\n]+|\\[^])*"?|'(?:[^'\\\n]+|\\[^])*'?/y;
const REGEX = /\/(?:[^\/\\[\n]+|\\.|\[(?:[^\]\\\n]+|\\.)*\]?)*\/?/y;

export function mask(input) {
  const src = text(input), out = src.split('');
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== '\n') out[k] = ' '; };
  const holes = [];   // brace depth inside each open ${ } of a template
  let i = 0;
  const past = (re) => { re.lastIndex = i; return re.test(src) ? re.lastIndex : 0; };
  const template = (from) => { let k = from; while (src[k] && src[k] !== '`') { if (src[k] === '$' && src[k + 1] === '{') { blank(from, k); holes.push(0); return k + 2; } k += src[k] === '\\' ? 2 : 1; } blank(from, k); return k + 1; };
  while (src[i]) {
    const c = src[i], end = past(COMMENT) || past(QUOTED) || (c === '/' && BEFORE_REGEX.test(out.slice(Math.max(0, i - 24), i).join('')) && past(REGEX));
    if (end) { blank(i, end); i = end; continue; }
    if (c === '`') { i = template(i + 1); continue; }
    if (holes.length && c === '{') holes[holes.length - 1]++;
    if (holes.length && c === '}' && holes[holes.length - 1]-- === 0) { holes.pop(); i = template(i + 1); continue; }
    i++;
  }
  return out.join('');
}

export function scripts(input) {
  const src = text(input);
  if (!/<script\b/i.test(src) || !/^\s*</.test(src)) return [src];
  return [...src.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter((m) => !/\btype\s*=\s*(?!["']?(?:module|(?:text|application)\/javascript)\b)/i.test(m[1])).map((m) => m[2]);
}

// within([a, b], at) → at lies after a and before b
const within = ([a, b], at) => a < at && at < b;

// blocks(m) → every { } pair as [open, close], from masked text, an inner one always before the one around it
function blocks(m) {
  const open = [], out = [];
  for (const x of m.matchAll(/[{}]/g)) if (x[0] === '{') open.push(x.index); else if (open.length) out.push([open.pop(), x.index]);
  return out;
}

// statementEnd(m, from) → where a `const x = …` ends: a semicolon, a bracket that closes something outside it, or a
// line end where neither side carries the expression on
function statementEnd(m, from) {
  let depth = 0;
  for (let k = from; m[k]; k++) {
    const c = m[k];
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) { if (depth === 0) return k; depth--; }
    else if (depth === 0 && c === ';') return k;
    else if (depth === 0 && c === '\n' && !/[=,+\-*/&|?:<>^%~!(]\s*$/.test(m.slice(Math.max(from, k - 200), k)) && !/^\s*[=,+\-*/&|?:<>^%.)(]/.test(m.slice(k, k + 200))) return k;
  }
  return m.length;
}

export function decls(input) {
  const m = mask(input), pairs = blocks(m), out = [];
  const closing = new Map(pairs);
  const scope = (at) => pairs.find((p) => within(p, at)) || [-1, m.length];
  for (const x of m.matchAll(/(?<![\w$.])(?:(?:async\s+)?function\b\s*\*?\s*([\w$]+)|class\s+([\w$]+))/g)) {
    // the body is the first block after the parameters: skip any { } inside them
    let k = x.index + x[0].length, depth = 0;
    while (m[k] && !(m[k] === '{' && depth === 0)) { if (m[k] === '(') depth++; if (m[k] === ')') depth--; k++; }
    if (closing.has(k)) out.push({ name: x[1] || x[2], start: x.index, end: closing.get(k) + 1, scope: scope(x.index), callable: true });
  }
  // a variable in the head of a loop is not a statement: it is left where it is
  for (const x of m.matchAll(/(?<![\w$.]|\(\s*)(?:const|let|var)\s+(?=[\w$])/g)) {
    const from = x.index + x[0].length, end = statementEnd(m, from), body = m.slice(from, end);
    let depth = 0, names = [body.match(/^[\w$]+/)[0]];
    for (let k = 0; body[k]; k++) {
      if ('([{'.includes(body[k])) depth++;
      if (')]}'.includes(body[k])) depth--;
      const next = depth === 0 && body[k] === ',' && body.slice(k + 1).match(/^\s*([\w$]+)/);
      if (next) names.push(next[1]);
    }
    for (const name of names) out.push({ name, start: x.index, end, scope: scope(x.index), callable: /=>|\bfunction\b|\bclass\b|\{/.test(body) });
  }
  return out.sort((a, b) => a.start - b.start);
}

export function slices(input) {
  const src = text(input), m = mask(src), all = decls(src);
  const tables = [...m.matchAll(TABLE)].map((t) => t.index);
  const inside = (d, at) => within([d.start, d.end], at);
  const byName = new Map();
  for (const d of all) byName.set(d.name, [...(byName.get(d.name) || []), d]);
  // seen(name, at) → the declaration that name means at that place: the visible one in the smallest block
  const seen = (name, at) => (byName.get(name) || []).filter((d) => within(d.scope, at)).reduce((best, d) => (!best || d.scope[0] >= best.scope[0] ? d : best), null);
  // a word after one dot is a property, not a name; after three dots it is a name being spread
  const uses = (d) => [...m.slice(d.start, d.end).matchAll(/(?<![\w$]|(?<!\.\.)\.\s?)[A-Za-z_$][\w$]*/g)].map((x) => seen(x[0], d.start + x.index)).filter((u) => u && !inside(d, u.start));
  const direct = new Map();
  const closure = (d) => {
    const got = new Set([d]);
    for (const x of got) { if (!direct.has(x)) direct.set(x, uses(x)); for (const u of direct.get(x)) got.add(u); }
    return [...got];
  };
  const found = [];
  if (tables.length) for (const d of all) {
    if (!d.callable) continue;
    const parts = closure(d), table = tables.find((t) => parts.some((p) => inside(p, t)));
    if (table === undefined) continue;
    // one copy of each statement, in source order, and none that already sits inside another
    const once = parts.filter((p, i) => parts.findIndex((q) => q.start === p.start) === i);
    const kept = once.filter((p) => !once.some((q) => inside(q, p.start))).sort((a, b) => a.start - b.start);
    // something that needs the very function it sits in is reached through that function
    if (!kept.some((p) => p.start === d.start)) continue;
    found.push({ size: kept.reduce((a, p) => a + p.end - p.start, 0), name: d.name, code: kept.map((p) => src.slice(p.start, p.end)).join(';\n'), table, line: src.slice(0, d.start).split('\n').length });
  }
  // the hash itself needs the least code, so the smallest pieces come first
  return { tables: tables.length, found: found.sort((a, b) => a.size - b.size) };
}

export default { TABLE, mask, scripts, decls, slices };

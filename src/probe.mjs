// probe.mjs — what is asked of a hash, and how it is asked.
//
//   INPUTS                 every test input, built the same way every time: { id, kind, n, view }
//   build(input)           → the text or the bytes of one input
//   observe(source, name, inputs)   run INSIDE the sandbox: finds how the code wants to be called, then calls it on
//                          everything → { how, text: [hex], bytes: [hex], again, changed } or { error }
// observe carries everything it uses inside itself, because the sandbox receives it as text.
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
// every length across four blocks, then both sides of the larger edges
export const LENGTHS = [...range(0, 260), ...range(311, 313), ...range(511, 513), ...range(1015, 1025), ...range(4087, 4097), 65527, 65528, 65537];
export const WORDS = [['two-byte', 'caf\u00e9'], ['three-byte', '\u20ac5'], ['four-byte', 'ok \u{1F600}'], ['unpaired', 'a\ud800b']];

export const INPUTS = [
  ...LENGTHS.map((n) => ({ id: `t${n}`, kind: 'text', n })),
  ...WORDS.map(([id, value]) => ({ id, kind: 'word', value })),
  ...LENGTHS.map((n) => ({ id: `b${n}`, kind: 'bytes', n })),
  { id: 'view', kind: 'view', n: 40 },
];

export function build(input) {
  if (input.kind === 'word') return input.value;
  if (input.kind === 'text') return Array.from({ length: input.n }, (_, i) => String.fromCharCode(33 + (i * 31) % 90)).join('');
  const bytes = Uint8Array.from({ length: input.n }, (_, i) => (i * 167 + 13) & 255);
  if (input.kind === 'bytes') return bytes;
  // a window into a larger buffer: code that reads .buffer hashes its neighbours too
  const big = new Uint8Array(input.n + 24).fill(7);
  big.set(bytes, 8);
  return big.subarray(8, 8 + input.n);
}

export async function observe(source, name, texts, byteses, known) {
  const hex = (v) => {
    if (typeof v === 'string') return /^[0-9a-f]{8,}$/i.test(v) ? v.toLowerCase() : null;
    // some code hands the digest back inside an answer: { ok: true, hash: '…' }
    if (v && Object.getPrototypeOf(v) === Object.prototype) return Object.values(v).map(hex).find((h) => h !== null) ?? null;
    if (v instanceof ArrayBuffer) v = new Uint8Array(v);
    if (!(v?.length >= 4)) return null;
    const list = Array.from(v), wide = v.BYTES_PER_ELEMENT === 4 || list.some((x) => (x >>> 0) > 255);
    return list.every(Number.isInteger) ? list.map((x) => (x >>> 0).toString(16).padStart(wide ? 8 : 2, '0')).join('') : null;
  };
  let thing;
  try { thing = new Function(`${source};\nreturn ${name};`)(); } catch (e) { return { error: String((e && e.message) || e) }; }
  const abcText = 'abc', abcBytes = () => new Uint8Array([97, 98, 99]);
  const ways = [];
  const add = (how, call) => ways.push({ how, call });
  if (typeof thing === 'function') {
    add(`${name}(input)`, (x) => thing(x));
    add(`new ${name}().update(input).digest()`, (x) => { const h = new thing(); const r = h.update(x); return (r && r.digest ? r : h).digest(); });
  }
  if (thing && typeof thing === 'object') for (const k of Object.keys(thing)) if (typeof thing[k] === 'function') add(`${name}.${k}(input)`, (x) => thing[k](x));
  const ask = async (call, x) => { try { return hex(await call(x)); } catch { return null; } };
  const fits = (h) => h !== null && Object.values(known).some((d) => d.startsWith(h));
  let text = null, bytes = null, odd = null;
  for (const w of ways) {
    const t = await ask(w.call, abcText), b = await ask(w.call, abcBytes());
    if (!text && fits(t)) text = w;
    if (!bytes && fits(b)) bytes = w;
    if (!odd && /^(?:\w+\.|new )?_?sha_?(?:1|256|384|512)?_?(?:hex|sync|bytes|digest)?\(/i.test(w.how) && [40, 64, 96, 128].includes((t || b || '').length)) odd = { ...w, on: t ? 'text' : 'bytes' };
  }
  if (!text && !bytes && !odd) return { error: 'not a plain hash of its input' };
  if (!text && !bytes) { if (odd.on === 'text') text = odd; else bytes = odd; }
  const out = { how: (text || bytes).how, text: null, bytes: null, again: true, changed: false };
  out.abc = await ask((text || bytes).call, text ? abcText : abcBytes());
  if (text) { out.text = []; for (const x of texts) out.text.push(await ask(text.call, x)); }
  if (bytes) { out.bytes = []; for (const x of byteses) { const was = Array.from(x).join(); out.bytes.push(await ask(bytes.call, x)); if (Array.from(x).join() !== was) out.changed = true; } }
  out.again = (await ask((text || bytes).call, text ? abcText : abcBytes())) === out.abc;
  return out;
}

export default { LENGTHS, WORDS, INPUTS, build, observe };

// controls.mjs — hashes with a known answer. BROKEN: one real-world mistake planted in each. SOUND: correct code in the
// many shapes people write it. Written before the run: the checker must catch every broken one and clear every sound one.
const K = '0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2';
const BASE = `// a comment with a brace { and 0x428a2f98 in it
const K = new Uint32Array([${K}]);
const rotr = (x, n) => (x >>> n) | (x << (32 - n));
function sha256(input) {
  const m = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  const n = m.length, size = ((n + 8) >> 6) + 1;
  const p = new Uint8Array(size * 64), v = new DataView(p.buffer);
  p.set(m); p[n] = 0x80;
  v.setUint32(p.length - 8, Math.floor(n / 0x20000000)); v.setUint32(p.length - 4, n * 8);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  for (let o = 0; o < p.length; o += 64) {
    for (let t = 0; t < 16; t++) w[t] = v.getUint32(o + t * 4);
    for (let t = 16; t < 64; t++) {
      const x = w[t - 15], y = w[t - 2];
      w[t] = w[t - 16] + (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) + w[t - 7] + (rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10));
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[t] + w[t]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((q, i) => { H[i] += q; });
  }
  return Array.from(H, (q) => q.toString(16).padStart(8, '0')).join('');
}
`;
const swap = (from, to) => { if (!BASE.includes(from)) throw new Error(`controls: nothing to swap for ${from}`); return BASE.replace(from, () => to); };
const SIZE = '((n + 8) >> 6) + 1', IN = "typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input)";
const body = BASE.slice(BASE.indexOf('const K'));

export const BROKEN = [
  { id: 'one block too many at 55', says: 'leaves 55 ', code: swap(SIZE, '((n + 9) >> 6) + 1') },
  { id: 'no room left for the length', says: 'leaves 56 to 63 ', code: swap(SIZE, '(n >> 6) + 1') },
  { id: 'one block and no more', says: 'from 56 bytes up', code: swap(SIZE, '1').replace('p.set(m); p[n] = 0x80;', 'p.set(m.subarray(0, 64)); if (n < 64) p[n] = 0x80;') },
  { id: 'a length kept in one byte', says: 'from 32 bytes up', code: swap('v.setUint32(p.length - 4, n * 8)', 'p[p.length - 1] = n * 8') },
  { id: 'a length kept in two bytes', says: 'from 65527 bytes up', code: swap('v.setUint32(p.length - 4, n * 8)', 'v.setUint32(p.length - 4, n < 65527 ? n * 8 : (n * 8) & 0xffff)') },
  { id: 'letters taken as single bytes', says: 'does not hash the UTF-8 bytes', code: swap(IN, "typeof input === 'string' ? Uint8Array.from(input, (c) => c.charCodeAt(0)) : new Uint8Array(input)") },
  { id: 'the whole buffer, not the window', says: 'window into a larger buffer', code: swap(IN, "typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input.buffer)") },
  { id: 'one wrong round constant', says: 'wrong at every length', code: swap('0xbef9a3f7', '0xbef9a3f6') },
  { id: 'one wrong rotation', says: 'wrong at every length', code: swap('rotr(x, 18)', 'rotr(x, 19)') },
  { id: 'a start value kept between calls', says: 'two different answers', code: swap('  const H = new', '  H = H || new').replace('const rotr', 'let H = null;\nconst rotr') },
  { id: 'the input overwritten', says: 'changes the bytes', code: swap('  const n = m.length,', "  if (typeof input !== 'string') input.fill(0);\n  const n = m.length,") },
];

export const SOUND = [
  { id: 'a plain function', code: BASE },
  { id: 'an exported module', code: BASE.replace('function sha256', 'export function sha256') + 'export default { sha256 };\n' },
  { id: 'inside a function that runs at once', code: `const sha256 = (() => {\n${body}\nreturn sha256;\n})();` },
  { id: 'a method on an object', code: `${body}\nconst Hash = { sha256: (s) => sha256(s), other: 1 };` },
  { id: 'a class with update and digest', code: `${body.replace('function sha256', 'function core')}\nclass Sha256 { constructor() { this.p = []; } update(x) { this.p.push(x); return this; } digest() { return core(this.p[0]); } }` },
  { id: 'an async function', code: BASE.replace('function sha256', 'async function sha256') },
  { id: 'bytes out, not letters', code: BASE.replace(/return Array\.from\(H.*\n/, 'const o = new DataView(new ArrayBuffer(32)); H.forEach((q, i) => o.setUint32(i * 4, q)); return new Uint8Array(o.buffer);\n') },
  { id: 'words out, not letters', code: BASE.replace(/return Array\.from\(H.*\n/, 'return H;\n') },
  { id: 'a shortened digest', code: BASE.replace(".join('');", ".join('').slice(0, 16);") },
  { id: 'in a web page', code: `<!doctype html><script type="application/json">{"0x428a2f98":1}<\/script><script>\n${BASE}<\/script>` },
  { id: 'decimal constants', code: BASE.replace(/\[0x428a2f98[^\]]*\]/, (s) => `[${s.slice(1, -1).split(',').map(Number).join(',')}]`) },
  { id: 'start values spread from a list', code: BASE.replace(/const H = new Uint32Array\((\[[^\]]*\])\);/, 'const H = new Uint32Array([...H0]);').replace('const rotr', 'const H0 = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];\nconst rotr') },
  { id: 'the digest inside an answer', code: BASE.replace(/return (Array\.from\(H.*);\n/, 'return { ok: true, hash: $1 };\n') },
  { id: 'a name reused in another scope', code: `${BASE}\nfunction other() { const K = [1]; const rotr = () => 0; return K[rotr()]; }` },
];

export default { BROKEN, SOUND };

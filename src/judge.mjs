// judge.mjs — rule on what a hash answered, against the platform's own crypto, and name the cause of what is wrong.
//
//   ABC                     the published digest of "abc" for each hash: how a piece of code is recognised
//   judge(seen, truth)      seen: observe()'s answer; truth: { algo: { id: hex } } from the platform
//                           → { status: 'right' | 'wrong' | 'unreached', algo, how, takes, tested, wrong, cause, note, why }
//   settle(list)            clears code that is only built on a right hash
//   overall(list)           one file's verdict from every callable found in it
// Pure and total. The judge never sees the code it rules on, only its answers.
import { INPUTS } from './probe.mjs';

export const ABC = {
  'SHA-1': 'a9993e364706816aba3e25717850c26c9cd0d89d',
  'SHA-256': 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  'SHA-384': 'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7',
  'SHA-512': 'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
};
const BLOCK = { 'SHA-1': 64, 'SHA-256': 64, 'SHA-384': 128, 'SHA-512': 128 };
const FULL = { 40: 'SHA-1', 64: 'SHA-256', 96: 'SHA-384', 128: 'SHA-512' };
const TEXTS = INPUTS.filter((i) => i.kind === 'text' || i.kind === 'word'), BYTES = INPUTS.filter((i) => i.kind === 'bytes' || i.kind === 'view');

// residues(bad, all, block) → the remainders every wrong length shares, when they explain the wrong lengths exactly
function residues(bad, all, block) {
  const set = [...new Set(bad.map((n) => n % block))].sort((a, b) => a - b), wrong = new Set(bad);
  return all.every((n) => wrong.has(n) === set.includes(n % block)) ? set : null;
}
const span = (list) => (list.length === 1 ? String(list[0]) : list[list.length - 1] - list[0] === list.length - 1 ? `${list[0]} to ${list[list.length - 1]}` : list.join(', '));

function causes(bad, algo) {
  const block = BLOCK[algo], room = block - block / 8 - 1, out = [];
  const at = (kind) => bad.filter((i) => i.kind === kind).map((i) => i.n), all = INPUTS.filter((i) => i.kind === 'bytes').map((i) => i.n);
  const text = at('text'), bytes = at('bytes'), lengths = text.length ? text : bytes;
  if (lengths.length === all.length) return ['wrong at every length: a constant, a rotation or the length field is wrong'];
  if (lengths.length) {
    const r = residues(lengths, all, block), from = Math.min(...lengths);
    if (r && r.length === 1 && r[0] === room) out.push(`wrong whenever the length leaves ${room} after dividing by ${block}: it adds one padding block too many there`);
    else if (r) out.push(`wrong whenever the length leaves ${span(r)} after dividing by ${block}: the padding is wrong there`);
    else if (all.every((n) => lengths.includes(n) === (n >= from))) out.push(`wrong at every length from ${from} bytes up`);
    else out.push(`wrong at ${lengths.length} of ${all.length} lengths, the first of them ${from}`);
  }
  const words = bad.filter((i) => i.kind === 'word').map((i) => i.id);
  const plain = words.some((w) => w === 'two-byte' || w === 'three-byte');
  if (plain && !text.length) out.push('wrong on text beyond plain English letters: it does not hash the UTF-8 bytes');
  else if (words.includes('four-byte') && !text.length) out.push('wrong on emoji and every other four-byte character: it encodes each half on its own');
  if (bad.some((i) => i.kind === 'view') && !bytes.length) out.push('wrong on a window into a larger buffer: it hashes the bytes around it');
  return out;
}

export function judge(seen, truth) {
  const none = (why) => ({ status: 'unreached', note: null, algo: null, how: null, takes: null, tested: 0, wrong: [], cause: [], why });
  if (!seen || typeof seen !== 'object') return none('it gave no answer');
  if (seen.error || typeof seen.abc !== 'string') return none(String(seen.error || 'it gave no answer'));
  const algo = Object.keys(ABC).find((a) => ABC[a].startsWith(seen.abc)) || FULL[seen.abc.length];
  if (!algo || !truth || !truth[algo]) return none('not a hash this page knows');
  const width = seen.abc.length, bad = [];
  let tested = 0;
  for (const [inputs, got] of [[TEXTS, seen.text], [BYTES, seen.bytes]]) if (Array.isArray(got)) inputs.forEach((i, k) => { tested++; if (got[k] !== truth[algo][i.id].slice(0, width)) bad.push(i); });
  const cause = causes(bad, algo);
  if (seen.again === false) cause.push('the same input gave two different answers: it keeps state between calls');
  if (seen.changed === true) cause.push('it changes the bytes it is given');
  // half of a character pair is not text, and encoders differ on it: it is told, and it fails nobody
  const note = bad.some((i) => i.id === 'unpaired') && bad.length === 1 ? 'half of a character pair hashes differently here than in the browser' : null;
  return { status: cause.length ? 'wrong' : 'right', note, algo, how: seen.how, takes: [seen.text && 'text', seen.bytes && 'bytes'].filter(Boolean).join(' and '), tested, wrong: bad.map((i) => i.id), cause, why: null };
}

// settle(list) → a wrong answer from code that is built on a right hash in the same file is that code doing something of
// its own (an id from part of its input, say), not a broken hash: it is not accused
export function settle(list) {
  const right = list.some((v) => v.status === 'right');
  return list.map((v) => (right && v.status === 'wrong' && !/^_?sha/i.test(v.name) ? { ...v, status: 'unreached', cause: [], wrong: [], why: 'built on a hash that is right, and does something of its own' } : v));
}

export function overall(list) {
  const got = (Array.isArray(list) ? list : []).map((v) => v && v.status);
  return got.includes('wrong') ? 'wrong' : got.includes('right') ? 'right' : 'unreached';
}

export default { ABC, judge, settle, overall };

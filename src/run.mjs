// run.mjs — the whole check on one file, given a sandbox and the platform's crypto. The page and the command line both
// call this, so they give the same verdict.
//   truths(subtle)                    → the platform's own digest of every input, per hash
//   check(text, truth, sandbox)       → { status, tables, reached, untried, hashes: [verdict + name + line + table] }
//        status: 'right' (every hash in it) · 'wrong' (any) · 'partly' (right, but one was not reached) · 'unreached' · 'none'
//        sandbox(source, name, texts, bytes, known) → observe()'s answer, run somewhere that can be stopped
import { scripts, slices } from './slice.mjs';
import { INPUTS, build } from './probe.mjs';
import { ABC, judge, settle, overall } from './judge.mjs';

const isText = (i) => i.kind === 'text' || i.kind === 'word';
export async function truths(subtle) {
  const enc = new TextEncoder(), out = {};
  for (const algo of Object.keys(ABC)) {
    out[algo] = {};
    for (const i of INPUTS) { const v = build(i); out[algo][i.id] = [...new Uint8Array(await subtle.digest(algo, isText(i) ? enc.encode(v) : v))].map((b) => b.toString(16).padStart(2, '0')).join(''); }
  }
  return out;
}

// how many pieces of code in one script are tried, smallest first
export const MOST = 40;

export async function check(text, truth, sandbox) {
  const hashes = [];
  let tables = 0, untried = 0, reached = 0;
  for (const js of scripts(text)) {
    const s = slices(js);
    tables += s.tables;
    untried += Math.max(0, s.found.length - MOST);
    const here = [];
    for (const f of s.found.slice(0, MOST)) {
      const seen = await sandbox(f.code, f.name, INPUTS.filter(isText).map(build), INPUTS.filter((i) => !isText(i)).map(build), ABC);
      here.push({ name: f.name, line: f.line, table: f.table, ...judge(seen, truth) });
    }
    const ruled = settle(here);
    reached += new Set(ruled.filter((h) => h.status !== 'unreached').map((h) => h.table)).size;
    hashes.push(...ruled);
  }
  // right means every hash in the file is right: with one of them never reached, the file is only partly known
  const all = overall(hashes), status = !tables ? 'none' : all === 'right' && reached < tables ? 'partly' : all;
  return { status, tables, reached, untried, hashes };
}

export default { truths, MOST, check };

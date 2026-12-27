// claims.mjs — this build's claims, each a verdict worked out from the recorded run and nothing else. A claim with
// no run behind it is PENDING (pass: null): never passed, never failed, by default. The seal freezes this file.
//
//   CLAIMS                the claims, each with its bar in words and the test that rules on a run
//   verdicts(run)         → [{ id, name, bar, pass, result }]
//   receipts(run)         → the page's receipts: [{ was, now, label }], or [] while nothing is measured
// A run: { planned, files: [{ copies, status, tables, reached, cause }], broken: [{ id, caught }], sound: [{ id, cleared }] }
// Pure and total.
const get = (o, k) => { try { return o == null ? undefined : o[k]; } catch { return undefined; } };
const count = (list, f) => list.filter(f).length;
const is = (...s) => (f) => s.includes(get(f, 'status'));
const files = (run) => run.files.filter((f) => get(f, 'status') !== 'none');
const share = (a, b) => (b ? a / b : 0);

export const REACH = 0.9;
export const CLAIMS = [
  { id: 'C1', name: 'Nothing was skipped', bar: 'every distinct file on the list has a verdict in the run',
    test: (run) => { const n = count(run.files, is('right', 'wrong', 'partly', 'unreached', 'none')); return { pass: n === run.planned, result: `${n} of ${run.planned} files have a verdict` }; } },
  { id: 'C2', name: 'It catches what is broken', bar: 'every planted mistake is caught, with its cause named',
    test: (run) => { const n = count(run.broken, (c) => get(c, 'caught') === true); return { pass: run.broken.length > 0 && n === run.broken.length, result: `${n} of ${run.broken.length} planted mistakes caught and named` }; } },
  { id: 'C3', name: 'It accuses nobody falsely', bar: 'every correct hash, in every shape people write one, is cleared',
    test: (run) => { const n = count(run.sound, (c) => get(c, 'cleared') === true); return { pass: run.sound.length > 0 && n === run.sound.length, result: `${n} of ${run.sound.length} correct hashes cleared` }; } },
  { id: 'C4', name: 'It reaches real code', bar: `the hash was cut out and run alone in at least ${REACH * 100}% of the real files that hold one`,
    test: (run) => { const all = files(run), n = count(all, is('right', 'wrong')); return { pass: share(n, all.length) >= REACH, result: `${n} of ${all.length} real files fully reached` }; } },
  { id: 'C5', name: 'Our own hashes are all right', bar: 'no hand-written hash in our own code is wrong at any tested input',
    test: (run) => { const n = count(files(run), is('wrong')); return { pass: n === 0, result: n === 0 ? 'none of our own files is wrong' : `${n} of our own files ${n === 1 ? 'is' : 'are'} wrong` }; } },
];

const whole = (run) => ['files', 'broken', 'sound'].every((k) => Array.isArray(get(run, k))) && Number.isInteger(run.planned) && run.planned > 0;

export function verdicts(run) {
  return CLAIMS.map((c) => {
    const r = whole(run) ? c.test(run) : { pass: null, result: 'the run has not been made' };
    return { id: c.id, name: c.name, bar: c.bar, pass: r.pass, result: r.result };
  });
}

export function receipts(run) {
  if (!whole(run)) return [];
  const all = files(run), copies = all.reduce((a, f) => a + (Number.isInteger(get(f, 'copies')) ? f.copies : 0), 0);
  return [
    { was: String(all.length), now: String(count(all, is('right'))), label: `distinct files of ours with a hand-written hash (${copies} copies), then how many are right on every input` },
    { was: String(run.broken.length), now: String(count(run.broken, (c) => get(c, 'caught') === true)), label: 'mistakes planted, then caught and named' },
    { was: String(run.sound.length), now: String(count(run.sound, (c) => get(c, 'cleared') === true)), label: 'correct hashes in different shapes, then cleared' },
  ];
}

export default { REACH, CLAIMS, verdicts, receipts };

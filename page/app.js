// app.js — the page. The kernels above it are this build's gated code, inlined byte for byte; the house kit draws.
// Every number it writes is worked out here from data/run.json by src/claims.mjs. With no run, it says "sealing now".
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const getJSON = async (p) => { try { const r = await fetch(p); return r.ok ? await r.json() : null; } catch { return null; } };
const SEALING = '<span class="tag gd">sealing now</span>';
const S = { run: null, verdicts: [], crystal: null };

function render() {
  S.verdicts = CLAIMS.verdicts(S.run);
  const rc = CLAIMS.receipts(S.run);
  $('receipts').innerHTML = rc.length ? rc.map((r) => `<div class="stat reveal"><div class="n"><span class="was">${esc(r.was)}</span><span class="arrow">→</span><span class="now">${esc(r.now)}</span></div><div class="lab">${esc(r.label)}</div><a class="src" href="data/run.json">receipt: the recorded run ↗</a></div>`).join('') : `<div class="stat reveal"><div class="n"><span class="wait">—</span></div><div class="lab">The first sealed run. ${SEALING}</div></div>`;
  $('claimStack').innerHTML = S.verdicts.map((v) => `<div class="srow ${v.pass === false ? 'red' : v.pass === null ? 'gold' : ''}"><div class="d">${v.id}</div><div class="nm"><b>${esc(v.name)}</b><span>${esc(v.result)}</span>${v.pass === true ? '<span class="tag cy">pass</span>' : v.pass === false ? '<span class="tag rd">fail · kept</span>' : SEALING}</div></div>`).join('');
  const n = (p) => S.verdicts.filter((v) => v.pass === p).length;
  $('facet').innerHTML = S.run ? `${n(true)} claims passed · ${n(false)} failed and kept · point at a face` : 'Sealing now · the gold faces are its claims';
  if (S.crystal) S.crystal.setFaces(Array.from({ length: 32 }, (_, i) => (S.verdicts[i] ? (S.verdicts[i].pass === true ? 1 : S.verdicts[i].pass === false ? 3 : 2) : 0)));
}
async function rejudge() {
  const again = CLAIMS.verdicts(S.run);
  $('rejudgeOut').innerHTML = S.run ? `<span class="pass">Judged again here.</span> ${again.map((v) => `${v.id} ${v.pass === true ? 'pass' : v.pass === false ? 'FAIL' : 'pending'}`).join(', ')}` : 'There is no recorded run yet: every claim is pending.';
  let caught = 0; for (const c of CONTROLS.BROKEN) { const r = await check(c.code); if (r.status === 'wrong' && r.hashes.some((h) => h.cause.some((x) => x.includes(c.says)))) caught++; }
  $('rejudgeOut').innerHTML += `<br>Run live just now: ${caught} of ${CONTROLS.BROKEN.length} planted mistakes caught and named.`;
}
// ---- the tool: your code in, a verdict out ----
const BODY = `${PROBE.observe.toString()}\nonmessage = (e) => { const d = e.data; observe(d.source, d.name, d.texts, d.bytes, d.known).then((r) => postMessage(r)); };`;
const sandbox = (source, name, texts, bytes, known) => new Promise((done) => {
  const url = URL.createObjectURL(new Blob([BODY], { type: 'text/javascript' })), w = new Worker(url);
  const stop = (r) => { clearTimeout(t); w.terminate(); URL.revokeObjectURL(url); done(r); };
  const t = setTimeout(() => stop({ error: 'it did not finish in 20 seconds' }), 20000);
  w.onmessage = (e) => stop(e.data); w.onerror = (e) => { e.preventDefault(); stop({ error: e.message || 'it could not run' }); };
  w.postMessage({ source, name, texts, bytes, known });
});
let truth = null;
const check = async (text) => { truth = truth || await RUN.truths(crypto.subtle); return RUN.check(text, truth, sandbox); };
const SAID = { right: ['cy', 'right', 'Right on every input tested.'], wrong: ['rd', 'wrong', ''], partly: ['gd', 'partly', 'What was reached is right. Another hash in this file could not be cut out and run.'], unreached: ['gd', 'not reached', 'There is a hash here, but it could not be cut out and run alone. That is not a pass.'], none: ['gd', 'no hash', 'No hand-written SHA was found here.'] };
const report = { kind: 'hash-proof/1', rows: [] };
function draw() {
  $('results').innerHTML = report.rows.map((r) => { const [c, tag, say] = SAID[r.status], bad = r.hashes.filter((h) => h.status === 'wrong'), ok = r.hashes.filter((h) => h.status === 'right');
    const lines = bad.length ? bad.map((h) => `${h.name}, line ${h.line}, ${h.algo}: ${h.cause.join('; ')}`) : [say, ...ok.slice(0, 3).map((h) => `${h.name}, line ${h.line}: ${h.algo}, ${h.tested} inputs`)];
    return `<div class="srow ${r.status === 'wrong' ? 'red' : r.status === 'right' ? '' : 'gold'}"><div class="nm"><b>${esc(r.file)}</b>${lines.map((l) => `<span>${esc(l)}</span>`).join('')}<span class="tag ${c}">${tag}</span></div></div>`; }).join('');
}
async function checkAll(list) {
  report.rows = []; draw();
  for (const { file, text } of list) {
    $('out').textContent = `Checking ${file}…`;
    const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
    report.rows.push({ file, sha256: id, ...(await check(text)) }); draw();
  }
  const n = (s) => report.rows.filter((r) => r.status === s).length;
  $('out').textContent = `${report.rows.length} checked: ${n('right')} right, ${n('wrong')} wrong, ${n('partly') + n('unreached')} not fully reached, ${n('none')} with no hash.`;
}
const takeFiles = async (files) => checkAll(await Promise.all([...files].map(async (f) => ({ file: f.name, text: await f.text() }))));
const takeText = () => { const text = $('code').value; if (!text.trim()) { $('out').textContent = 'Paste some code first, or choose a file.'; return null; } return checkAll([{ file: 'pasted code', text }]); };
function save() {
  if (!report.rows.length) { $('out').textContent = 'Check something first, then save the report.'; return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 1)], { type: 'application/json' })); a.download = 'hash-proof-report.json'; a.click();
}
const ready = (async () => {
  const published = await getJSON('data/published.json');
  S.run = published && published.run ? await getJSON('data/run.json') : null;   // asked for only when it is on file
  render();
  $('rejudge').addEventListener('click', rejudge);
  $('check').addEventListener('click', takeText); $('save').addEventListener('click', save);
  $('broken').addEventListener('click', () => { $('code').value = CONTROLS.BROKEN[0].code; takeText(); });
  $('files').addEventListener('change', (e) => takeFiles(e.target.files));
  $('tool').addEventListener('dragover', (e) => { e.preventDefault(); $('tool').className = 'glass over'; });
  $('tool').addEventListener('drop', (e) => { e.preventDefault(); $('tool').className = 'glass'; if (e.dataTransfer.files.length) takeFiles(e.dataTransfer.files); });
  S.crystal = CRYSTAL.mount($('crystal'), { energy: 0.9 });
  if (S.crystal) { render(); S.crystal.onHover((i) => { const v = S.verdicts[i]; if (v) $('facet').innerHTML = `<b>${v.id} ${esc(v.name)}</b> · ${v.pass === true ? 'pass' : v.pass === false ? 'FAIL, kept' : 'sealing now'} · ${esc(v.result)}`; }); HOUSE.bindScroll(S.crystal, 0.9); }
  HOUSE.reveal(document); HOUSE.light(document);
})();
window.__build = { ready, checkAll, report, S, render, rejudge };

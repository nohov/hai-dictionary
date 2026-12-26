// The working lookup window on the website. Same search and drawing code as the app, with common words only.
import { SOURCES, charFreq, containing, defs, gloss, init, search } from '../src/dict.js';
import { initShapes } from '../src/draw.js';
import { handwriting } from '../src/handwriting.js';
import { syllables } from '../src/pinyin.js';

const $ = (id) => document.getElementById(id), box = $('q'), entry = $('entry'), list = $('hits'), status = $('status'), pad = $('pad'), cands = $('cands');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const py = (p) => syllables(p).map((s) => `<span class="t${s.tone}">${esc(s.text)}</span>`).join(' ');
const once = (f) => { let p; return () => (p ??= f().catch((e) => { p = null; throw e; })); };
const json = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(url); return r.json(); };
const loadWords = once(async () => {
  const { words, freq, english } = await json('words.json');
  init({ words: words.map(([t, s, ...rest]) => [t || s, s, ...rest]), chars: Object.fromEntries(Object.entries(freq).map(([c, n]) => [c, [, , , , n]])), examples: [], simp: {}, english });
  for (const w of words) if (w[11]) sentences.set(`${w[1]}|${w[2]}`, w[11]);
});
const loadShapes = once(async () => { await loadWords(); initShapes(await json('app/data/shapes.json')); });
const sentences = new Map(), MISSED = 'This part did not load. Check your connection, or <a href="app/">open the full version</a>.';

let hits = [], at = 0;
function show(i) {
  at = i; const w = hits[i], ex = sentences.get(`${w.s}|${w.p}`);
  entry.innerHTML = `<div class="word"><span class="han" lang="zh-Hans">${esc(w.s)}</span>${w.t !== w.s ? `<span class="trad" lang="zh-Hant">${esc(w.t)}</span>` : ''}<span class="py">${py(w.p)}</span>${w.hsk ? `<span class="tag">HSK ${w.hsk}</span>` : ''}</div>
    <p class="defs">${esc(gloss(w, 4))}</p><p class="from">${w.jy ? `Cantonese ${esc(w.jy)} · ` : ''}<a href="${esc(SOURCES[w.src].url(w))}" target="_blank" rel="noopener">${SOURCES[w.src].name}</a></p>${ex ? `<p class="ex"><span lang="zh">${esc(ex[0])}</span>${esc(ex[1])}</p>` : ''}`;
  [...list.children].forEach((r, k) => r.setAttribute('aria-selected', k === i));
  box.setAttribute('aria-activedescendant', `hit${i}`);
  const row = list.children[i]; if (row) list.scrollTop = Math.max(row.offsetTop + row.offsetHeight - list.clientHeight, Math.min(list.scrollTop, row.offsetTop)); // not scrollIntoView, which would move the page too
}
let turn = 0;
async function find(mode = 'auto') {
  const q = box.value.trim(), mine = ++turn;
  if (!q) return;
  const slow = setTimeout(() => { if (mine === turn) status.textContent = 'Loading words…'; }, 150);
  try { await loadWords(); } catch { if (mine === turn) status.innerHTML = MISSED; return; } finally { clearTimeout(slow); }
  if (mine !== turn) return;
  const r = search(q, mode), swap = r.kind === 'pinyin' ? 'english' : 'pinyin';
  hits = r.hits.filter((w) => defs(w).length).slice(0, 30);
  const found = hits.length; if (found && found < 6) hits.push(...containing(hits[0], 12).filter((w) => !hits.includes(w)));
  list.innerHTML = hits.map((w, i) => `<div role="option" id="hit${i}" data-i="${i}"><span class="rh" lang="zh-Hans">${esc(w.s)}</span><span class="py">${py(w.p)}</span><span class="gl">${esc(gloss(w))}</span></div>`).join('');
  status.textContent = !found ? '' : found === 30 ? '30 closest matches' : `${found} ${found === 1 ? 'match' : 'matches'}${r.fixed ? ` for “${r.fixed}”` : ''}${hits.length > found ? `, then words with ${hits[0].s}` : ''}`;
  if (r.other) status.insertAdjacentHTML('beforeend', ` <button type="button" data-mode="${swap}">Show ${swap === 'english' ? 'English' : 'pinyin'} matches</button>`);
  if (hits.length) return show(0);
  box.removeAttribute('aria-activedescendant');
  entry.innerHTML = `<p class="none">No common word matches “${esc(q.slice(0, 40))}”.</p><p class="defs">This page has the most common words. <a href="app/">The full version</a> has 339,000 entries.</p>`;
}
box.addEventListener('input', () => { if (!drawing.hidden) draw(false); find(); });
box.addEventListener('focus', () => loadWords().catch(() => {}));
box.addEventListener('keydown', (e) => {
  if (e.isComposing || !hits.length) return; // arrow keys belong to the Chinese keyboard while it is open
  const to = { ArrowDown: at + 1, ArrowUp: at - 1 }[e.key];
  if (to !== undefined) { e.preventDefault(); if (hits[to]) show(to); }
});
status.addEventListener('click', (e) => { const m = e.target.dataset.mode; if (m) { find(m); box.focus({ preventScroll: true }); } });
list.addEventListener('click', (e) => { const r = e.target.closest('[data-i]'); if (r && hits.length) show(+r.dataset.i); else if (r) { box.value = r.dataset.q; find(); } });

// Drawing
const drawing = $('drawing'), result = $('result'), toggle = $('draw'), live = pad.querySelector('.live');
let ink = [], line = null;
const read = handwriting(() => new Worker('app/assets/ink.worker.js', { type: 'module' }), new URL('app/data/', document.baseURI).href); // the browser version's own reader
const d = (s) => 'M' + s.map((p) => p.join(' ')).join('L') + (s.length === 1 ? 'l.1 0' : '');
async function draw(open) {
  drawing.hidden = !open; result.hidden = open; toggle.setAttribute('aria-pressed', open);
  if (!open) { ink = []; paint(); return; }
  box.value = ''; turn++; status.textContent = 'Loading characters…';
  try { await loadShapes(); if (!drawing.hidden) paint(); } catch { if (!drawing.hidden) status.innerHTML = MISSED; }
}
function paint() {
  $('ink').innerHTML = ink.map((s) => `<path d="${d(s)}"/>`).join(''); $('undo').disabled = $('clear').disabled = !ink.length;
  if (drawing.hidden) cands.innerHTML = ''; else read(ink, charFreq, offer);
}
function offer(found) {
  if (drawing.hidden) return;
  cands.innerHTML = found.map((c) => `<button type="button" lang="zh" data-c="${c}">${c}</button>`).join('');
  status.textContent = found.length ? 'Pick your character' : 'Draw a character here';
}
const spot = (e) => { const b = pad.getBoundingClientRect(); return [(e.clientX - b.left) * 240 / b.width, (e.clientY - b.top) * 240 / b.height]; };
pad.addEventListener('pointerdown', (e) => { if (e.button || line) return; pad.setPointerCapture(e.pointerId); line = [spot(e)]; live.setAttribute('d', d(line)); });
pad.addEventListener('pointermove', (e) => { if (!line) return; for (const x of e.getCoalescedEvents?.() ?? [e]) line.push(spot(x)); live.setAttribute('d', d(line)); });
for (const end of ['pointerup', 'pointercancel']) pad.addEventListener(end, () => { if (!line) return; ink.push(line); line = null; live.setAttribute('d', ''); paint(); });
$('undo').onclick = () => { ink.pop(); paint(); };
$('clear').onclick = () => { ink = []; paint(); };
toggle.onclick = () => draw(drawing.hidden).catch(() => {});
cands.onclick = (e) => { const c = e.target.dataset.c; if (c) { draw(false); box.value = c; find(); box.focus({ preventScroll: true }); } };
if (document.body.dataset.start === 'draw') draw(true);
if (box.value) find(); // the browser kept what was typed before a reload

import { useSyncExternalStore } from 'react';
import { key, lookup, pinyinOf } from './dict.js';
import { plain } from './pinyin.js';

// Saved in localStorage, which every window of the app shares.
// shortcut: localStorage holds roughly 20,000 cards, move to a database file beyond that.
const BASE = { cards: [], cats: ['Unfiled'], lastCat: 'Unfiled', history: [], known: {}, settings: { theme: 'system', kind: 'cmn', script: 'simp', colorChars: false, readerSize: 22, readerPinyin: 'off', marks: true, hsk: 0, font: 'sans', listWidth: 290, zoom: 1 } };
const cache = {}, listeners = new Set();
export function get(k) {
  if (!(k in cache)) {
    let v = null;
    try { v = JSON.parse(localStorage.getItem(k)); } catch { localStorage.setItem(`${k}.damaged`, localStorage.getItem(k)); }
    cache[k] = k === 'settings' ? { ...BASE.settings, ...v } : v ?? BASE[k];
  }
  return cache[k];
}
/** Writes first, so a full disk or quota error leaves the old value in place and reaches the caller. */
export function set(k, next) {
  const v = typeof next === 'function' ? next(get(k)) : next;
  localStorage.setItem(k, JSON.stringify(v));
  cache[k] = v; listeners.forEach((f) => f());
}
addEventListener('storage', (e) => { delete cache[e.key]; listeners.forEach((f) => f()); });
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const useStore = (k) => useSyncExternalStore(subscribe, () => get(k));

export const cardOf = (w) => get('cards').find((c) => c.id === key(w));
export const wordCard = (w, cat = get('lastCat')) => ({ id: key(w), s: w.s, t: w.t, p: w.p, d: w.d, cat, due: 0, added: Date.now() });
/** A sentence to study, with the word it was saved for. Returns false if it is already saved. */
export function saveSentence(text, w, en = '') {
  const id = `s|${text}|${key(w)}`;
  if (get('cards').some((c) => c.id === id)) return false;
  set('cards', (all) => [...all, { id, s: text, t: text, p: pinyinOf(text), d: en, word: key(w), cat: get('lastCat'), due: 0, added: Date.now() }]);
  return () => set('cards', (all) => all.filter((c) => c.id !== id));
}
const MATURE = 21; // days between reviews
/** Returns a function that says whether a word is 'known', 'learning' or 'new'. Your own mark wins, then cards, then the HSK level. */
export function statuses(cards, known, hsk) {
  const saved = new Map(cards.filter((c) => !c.word).map((c) => [c.s, c]));
  return (x) => {
    const all = lookup(x), s = all[0]?.s ?? x, card = saved.get(s);
    if (s in known) return known[s] ? 'known' : 'new';
    if (card) return card.ivl >= MATURE ? 'known' : 'learning';
    return hsk && all.some((w) => w.hsk && w.hsk <= hsk) ? 'known' : 'new';
  };
}
/** Takes a copy of these keys now. The function it returns puts them back, for Undo. */
export const snapshot = (...keys) => { const old = keys.map((k) => [k, get(k)]); return () => old.forEach(([k, v]) => set(k, v)); };
/** The deck you used last comes first, because the next word usually goes there too. */
export const decks = () => { const last = get('lastCat'); return [last, ...get('cats').filter((c) => c !== last)]; };
export function addDeck(name) { set('cats', (c) => (c.includes(name) ? c : [...c, name])); set('lastCat', name); }
export const setKnown = (s, on) => set('known', (k) => ({ ...k, [s]: on ? 1 : 0 }));
export function saveCard(w, cat = get('lastCat')) {
  const id = key(w), before = get('cards');
  const old = before.find((c) => c.id === id);
  set('cards', old ? before.map((c) => (c === old ? { ...c, cat } : c)) : [...before, wordCard(w, cat)]);
  set('lastCat', cat);
  if (w.s in get('known')) set('known', ({ [w.s]: _, ...rest }) => rest); // saving a word means it is being learned
  return () => set('cards', (now) => (old ? now.map((c) => (c.id === id ? { ...c, cat: old.cat } : c)) : now.filter((c) => c.id !== id)));
}
export function dropCard(id) {
  const old = get('cards').find((c) => c.id === id);
  set('cards', (all) => all.filter((c) => c.id !== id));
  return () => set('cards', (all) => (all.some((c) => c.id === id) ? all : [...all, old]));
}
export function record(w) {
  const id = key(w), now = Date.now();
  set('history', (h) => [{ id, at: now }, ...h.filter((x) => x.id !== id || now - x.at > 864e5)].slice(0, 2000));
}
export const wordOf = (id) => { const [t, s, p] = id.split('|'); return lookup(s).find((w) => w.t === t && w.p === p); };

/** Tab-separated text: 学习[學習] ⇥ xue2 xi2 ⇥ definition, with //Category lines between groups. */
export const toText = (cards) => [...new Set(cards.map((c) => c.cat))].flatMap((cat) => [`//${cat}`, ...cards.filter((c) => c.cat === cat).map((c) => [c.t === c.s ? c.s : `${c.s}[${c.t}]`, c.p, c.d.replaceAll('/', '; ') || (c.word ? `Sentence for ${c.word.split('|')[1]}` : '')].join('\t'))]).join('\n') + '\n';
const clean = (c) => typeof c?.s === 'string' && c.s && typeof c.p === 'string' && typeof c.d === 'string' && { ...(typeof c.word === 'string' ? { word: c.word } : {}), id: typeof c.word === 'string' ? `s|${c.s}|${c.word}` : `${c.t || c.s}|${c.s}|${c.p}`, s: c.s, t: String(c.t || c.s), p: c.p, d: c.d, cat: String(c.cat || 'Unfiled'), due: +c.due || 0, added: +c.added || Date.now(), ...(c.reps || c.lapses ? { ivl: +c.ivl || 0, ease: +c.ease || 2.5, reps: +c.reps || 0, lapses: +c.lapses || 0 } : {}) };
/** Reads an exported text file or a full backup. Throws before anything is changed if the file is not usable. */
export function parseCards(text) {
  const src = text.replace(/^\uFEFF/, '').trim();
  if (src.startsWith('{')) {
    const list = JSON.parse(src).cards;
    if (!Array.isArray(list)) throw new Error('This backup has no cards in it.');
    return list.map(clean).filter(Boolean);
  }
  const out = []; let cat = 'Imported';
  for (const line of src.split(/\r?\n/)) {
    if (line.startsWith('//')) { cat = line.slice(2).trim() || cat; continue; }
    const [head = '', p = '', d = ''] = line.split('\t').map((x) => x.trim());
    const m = /^([^[\]]+)(?:\[([^\]]+)\])?$/.exec(head);
    if (!m) continue;
    const found = lookup(m[1]), same = plain(p.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
    const w = found.find((x) => p && x.p.toLowerCase() === p.toLowerCase()) ?? found.find((x) => p && x.py === same) ?? (p ? null : found[0]);
    if (!w && !d) continue;
    out.push(clean({ s: w?.s ?? m[1], t: w?.t ?? m[2] ?? m[1], p: w?.p ?? p, d: d ? d.replaceAll('; ', '/') : w.d, cat }));
  }
  if (!out.length) throw new Error('No cards found. Use one word per line, with tabs between the word, pinyin and definition.');
  return out;
}
export function addCards(list) {
  const have = new Set(get('cards').map((c) => c.id)), fresh = list.filter((c) => !have.has(c.id) && have.add(c.id));
  set('cards', (c) => [...c, ...fresh]);
  set('cats', (c) => [...new Set([...c, ...fresh.map((x) => x.cat)])]);
  return { added: fresh.length, skipped: list.length - fresh.length };
}

// Documents can be whole books, so they live in IndexedDB
const db = () => new Promise((ok, no) => { const r = indexedDB.open('reader', 1); r.onupgradeneeded = () => r.result.createObjectStore('docs', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (mode, fn) => { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction('docs', mode), r = fn(t.objectStore('docs')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
export const docs = { all: () => run('readonly', (s) => s.getAll()), put: (d) => run('readwrite', (s) => s.put(d)), remove: (id) => run('readwrite', (s) => s.delete(id)) };

import { gloss, init, isHan, key, lookup, segment } from '../src/dict.js';
import { syllables } from '../src/pinyin.js';

// The browser stops this script when idle, so the dictionary loads again on the next lookup (about half a second).
let ready;
const load = (n) => fetch(chrome.runtime.getURL(`data/${n}.json`)).then((r) => r.json());
const open = () => (ready ??= Promise.all(['words', 'chars', 'simp'].map(load)).then(([words, chars, simp]) => init({ words, chars, simp, examples: [] })).catch((e) => { ready = null; throw e; }));

async function find({ text, i }) {
  await open();
  let at = 0, word = '';
  for (const x of segment(text)) { if (i < at + x.length) { word = x; break; } at += x.length; }
  if (!isHan(word)) return null;
  const c = String.fromCodePoint(text.codePointAt(i)), hits = [...lookup(word).slice(0, 3), ...(c === word ? [] : lookup(c).slice(0, 1))];
  if (!hits.length) return null;
  const { saved = [] } = await chrome.storage.local.get('saved');
  return { at, n: word.length, words: hits.map((w) => ({ id: key(w), s: w.s, t: w.t, py: syllables(w.p), d: gloss(w, 4), saved: saved.some((x) => x.id === key(w)) })) };
}
// One at a time, so two quick saves cannot overwrite each other
let queue = Promise.resolve();
const toggle = ({ id, s, d }) => (queue = queue.catch(() => {}).then(async () => {
  const { saved = [] } = await chrome.storage.local.get('saved'), has = saved.some((x) => x.id === id);
  await chrome.storage.local.set({ saved: has ? saved.filter((x) => x.id !== id) : [...saved, { id, s, d }] });
  return !has;
}));
chrome.runtime.onMessage.addListener((m, _, reply) => {
  (m.type === 'find' ? find(m) : toggle(m.word)).then(reply, () => reply(null));
  return true;
});

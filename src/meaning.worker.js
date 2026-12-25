import { indexMeaning, initMeaning, near } from './meaning.js';
// Reads the dictionary on its own, so building the index (about 2 seconds) never slows typing down
let ready;
const open = async (base) => {
  const get = async (n) => { const r = await fetch(base + n); if (!r.ok) throw new Error(n); return r; };
  const [bin, vocab, words] = await Promise.all([get('meaning.bin').then((r) => r.arrayBuffer()), get('meaning.txt').then((r) => r.text()), get('words.json').then((r) => r.json())]);
  initMeaning(bin, vocab); indexMeaning(words.map((w) => [w[3], ...(w[10] ?? []).map((m) => m[1])].join('/')));
};
onmessage = async ({ data: { base, id, text } }) => {
  try { await (ready ??= open(base)); postMessage({ id, hits: text ? near(text) : [] }); } catch { ready = null; postMessage({ id, hits: [] }); }
};

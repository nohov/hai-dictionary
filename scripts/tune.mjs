// Finds good values for WEIGHT in src/dict.js, using the first two lines of words.txt. Run: node scripts/tune.mjs
import { readFileSync } from 'node:fs';
import { D, init, search, WEIGHT } from '../src/dict.js';
const load = (n) => JSON.parse(readFileSync(new URL(`../public/data/${n}.json`, import.meta.url)));
init({ words: load('words'), chars: load('chars'), examples: [], simp: load('simp'), english: load('english') });
const list = readFileSync(new URL('words.txt', import.meta.url), 'utf8').split('\n').slice(0, 2).join(';').split(';').map((x) => x.split('=')).map(([q, a]) => [q, a.split('|')]);
D.words = [...new Set(list.flatMap(([q, a]) => { const h = search(q, 'english').hits; return [...h.slice(0, 40), ...h.filter((w) => a.includes(w.s))]; }))]; // only words in the running, to be quick
const score = () => { let m = 0; for (const [q, a] of list) { const i = search(q, 'english').hits.slice(0, 10).findIndex((w) => a.includes(w.s)); if (i >= 0) m += 1 / (i + 1) + (i < 5 ? 0.5 : 0); } return m / list.length; };
let best = score(); console.log(D.words.length, 'words, start', best.toFixed(4));
const end = Date.now() + 50000; let step = 1.5;
while (Date.now() < end && step > 1.05) {
  let better = false;
  for (const k in WEIGHT) for (const f of [step, 1 / step]) { const old = WEIGHT[k]; WEIGHT[k] = +(old * f).toFixed(3); const s = score(); if (s > best + 1e-4) { best = s; better = true; } else WEIGHT[k] = old; }
  if (!better) step = Math.sqrt(step);
}
console.log('best', best.toFixed(4), JSON.stringify(WEIGHT));

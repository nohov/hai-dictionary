// Builds the website's working lookup window into launch/extra, which the site step copies. Run: npm run website
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'vite';
import { D, examples, init, segment } from '../src/dict.js';
const out = 'launch/extra', read = (f) => JSON.parse(readFileSync(`public/data/${f}.json`));
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
await build({ configFile: false, publicDir: false, logLevel: 'warn', build: { outDir: out, emptyOutDir: false, lib: { entry: 'launch/lookup.js', formats: ['es'], fileName: () => 'lookup.js' } } });
const words = read('words'), chars = read('chars');
init({ words, chars, examples: read('examples'), simp: read('simp') });
// Word lists come from written text and leave out spoken words such as 你好, so words used in the example sentences count too
const spoken = new Map(); for (const e of D.ex) for (const x of segment(e.s)) spoken.set(x, (spoken.get(x) ?? 0) + 1);
const lite = words.flatMap((w, i) => {
  const [t, s, p, d, hsk, q, , uses, src = 0, jy = '', more = []] = w;
  if (!d || !p) return [];
  if (!hsk && !q && uses < 100 && !(spoken.get(s) > 1)) return [];
  const ex = hsk && hsk <= 4 && s.length <= 4 ? examples(D.words[i], 6) : []; // only the words most visitors will try
  return [[t === s ? 0 : t, s, p, d.split('/').slice(0, 5).join('/'), hsk, q, 0, uses, src, jy, more.filter((m) => m[0] === 2).map((m) => [2, m[1].split('/').slice(0, 4).join('/')]), ...(ex.length ? [((e) => [e.s, e.en, e.id])(ex.find((e) => e.s === e.zh) ?? ex[0])] : [])]];
});
// The strongest links from the English index, for the words on this page
const have = new Set(lite.map((w) => w[1])), english = {};
for (const [en, v] of Object.entries(read('english'))) { const keep = v.split(' ').filter((x) => { const [s, a, b, c] = x.split(','); return have.has(s) && (c >= 8 || a == 1 || (+a && +b)); }).slice(0, 6); if (keep.length) english[en] = keep.join(' '); }
writeFileSync(`${out}/words.json`, JSON.stringify({ english, words: lite, freq: Object.fromEntries(Object.entries(chars).filter(([, c]) => c[4]).map(([c, x]) => [c, x[4]])) }));
console.log(`${lite.length} words, ${lite.filter((w) => w[11]).length} with a sentence`);

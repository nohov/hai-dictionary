import { HAN, matches, parseQuery, plain, realHan } from './pinyin.js';

/** A word is { t, s, p, d, hsk, q, pos, py }. Loaded once, shared by every view. */
export const D = { words: [], by: new Map(), uses: new Map(), total: 1, chars: {}, ex: [], simp: {}, max: 1 };
const key = (w) => `${w.t}|${w.s}|${w.p}`;
export { key };

export function init({ words, chars, examples, simp }) {
  D.words = words.map(([t, s, p, d, hsk, q, pos, uses]) => { D.uses.set(s, uses); D.uses.set(t, Math.max(uses, D.uses.get(t) ?? 0)); return [t, s, p, d, hsk, q, pos]; }).map(([t, s, p, d, hsk, q, pos]) => ({ t, s, p: p.replace(/([1-5])(?=[a-zü])/gi, '$1 '), d, hsk, q, pos, py: plain(p) })); // a few rare units are written shi2ke4
  D.chars = chars; D.simp = simp; D.by = new Map(); D.max = 1;
  for (const w of D.words) {
    for (const k of new Set([w.s, w.t])) { const a = D.by.get(k); if (a) a.push(w); else D.by.set(k, [w]); if (k.length > D.max) D.max = k.length; }
  }
  for (const a of D.by.values()) a.sort((x, y) => rank(x) - rank(y));
  D.total = [...D.uses.values()].reduce((a, b) => a + b, 1);
  D.ex = examples.map(([zh, en, id]) => ({ zh, en, id, s: toSimp(zh) }));
}
export const toSimp = (text) => [...text].map((c) => D.simp[c] ?? c).join('');
export const charFreq = (c) => D.chars[c]?.[4] ?? 0;

/** Lower is more common. Names, variants and rare readings go last. */
function rank(w) {
  let r = w.q || 60000 + w.s.length * 8000 - Math.min(7000, Math.min(...[...w.s].map(charFreq)) * 4);
  if (/^[A-Z]/.test(w.p)) r += 150000;
  if (USUAL[w.s] && USUAL[w.s] !== w.p) r += 1000;
  if (/^(surname|(old |archaic |Japanese |erhua )?variant of|used in|see )/.test(w.d)) r += 200000;
  return r;
}
export const defs = (w) => w.d.split('/').filter((d) => !d.startsWith('CL:'));
export const measures = (w) => w.d.split('/').filter((d) => d.startsWith('CL:')).map((d) => d.slice(3).replaceAll(',', ', ')).join(', ');
/** Short plain definition for lists: 個|个[ge4] becomes 个. */
export const gloss = (w, n = 3) => (defs(w).length ? defs(w) : [w.d]).slice(0, n).join('; ').replace(/([\u3400-\u9fff]+)\|([\u3400-\u9fff]+)/g, '$2').replace(/([\u3400-\u9fff])\[[^\]]*\]/g, '$1');
export const isHan = (x) => HAN.test(x);
/** Readings the frequency list cannot rank, because it counts written words and not sounds. */
const USUAL = { 着: 'zhe5', 行: 'xing2', 为: 'wei4', 教: 'jiao4', 觉: 'jue2', 重: 'zhong4', 数: 'shu4', 倒: 'dao4', 量: 'liang4', 看: 'kan4', 干: 'gan4', 更: 'geng4', 几: 'ji3', 号: 'hao4', 累: 'lei4', 背: 'bei4', 便宜: 'pian2 yi5', 告诉: 'gao4 su5', 东西: 'dong1 xi5', 地方: 'di4 fang5' };
export const lookup = (x) => D.by.get(x) ?? [];

/** Longest word starting at i, or a single character. */
export function wordAt(text, i, max = D.max) {
  for (let n = Math.min(max, text.length - i); n > 1; n--) { const x = text.slice(i, i + n); if (D.by.has(x)) return x; }
  return String.fromCodePoint(text.codePointAt(i));
}
/** Splits text into the most likely words, so 研究生命 is 研究 + 生命 and not 研究生 + 命. */
export function segment(text) {
  const n = text.length, cost = new Float64Array(n + 1), size = new Uint8Array(n);
  for (let i = n - 1; i >= 0; i--) {
    cost[i] = Infinity;
    const one = text.codePointAt(i) > 0xffff ? 2 : 1;
    for (let k = one; k <= 12 && i + k <= n; k++) {
      const x = text.slice(i, i + k);
      if (k > one && !D.by.has(x)) { if (!HAN.test(x)) break; continue; }
      const c = Math.log(D.total / (D.uses.get(x) || 1)) + cost[i + k];
      if (c < cost[i]) { cost[i] = c; size[i] = k; }
    }
  }
  const out = [];
  for (let i = 0; i < n; i += size[i]) out.push(text.slice(i, i + size[i]));
  return out;
}
/** The sentence around position i, with its closing quote marks. */
export function sentenceAt(text, i) {
  for (const m of text.matchAll(/[^。！？!?；;…]*[。！？!?；;…]*[”’」』）]*/g)) if (m[0] && i < m.index + m[0].length) return m[0].trim();
  return text;
}
/** Numbered pinyin for running text. A character with several readings gets its usual one. */
export const pinyinOf = (text) => segment(text).filter(isHan).map((x) => lookup(x)[0]?.p).filter(Boolean).join(' ');
/** Every word in a piece of text: longest first, then the shorter words and characters inside it. */
export function wordsIn(text) {
  const out = new Set();
  for (const x of segment(text.slice(0, 200)).filter(isHan)) {
    out.add(x);
    for (let n = x.length - 1; n > 0; n--) for (let i = 0; i + n <= x.length; i++) if (D.by.has(x.slice(i, i + n))) out.add(x.slice(i, i + n));
  }
  return [...out].flatMap((x) => lookup(x).slice(0, 2));
}
const LIMIT = 200;
const take = (scored) => scored.sort((a, b) => a[0] - b[0]).slice(0, LIMIT).map((x) => x[1]);

function byHan(q) {
  if (/[*?＊？]/.test(q)) {
    const re = new RegExp('^' + [...q].map((c) => ('*＊'.includes(c) ? '.*' : '?？'.includes(c) ? '.' : c.replace(/[\\^$.|+()[\]{}]/g, '\\$&'))).join('') + '$', 'u');
    return take(D.words.filter((w) => re.test(w.s) || re.test(w.t)).map((w) => [rank(w), w]));
  }
  const hits = [];
  for (const w of D.words) {
    const at = Math.max(w.s.indexOf(q), w.t.indexOf(q));
    if (at >= 0) hits.push([rank(w) + (w.s === q || w.t === q ? 0 : at === 0 || w.s.startsWith(q) || w.t.startsWith(q) ? 1e6 : 2e6), w]);
  }
  return hits.length ? take(hits) : wordsIn(q);
}
/** How common a word is, 1 to 60000. Lower is more common. Many everyday names have no place in the ranked list, only a count. */
const common = (w) => Math.min(w.q || 60000, 6e6 / (D.uses.get(w.s) || 1), 60000);
function byPinyin(q) {
  const query = parseQuery(q), text = query.map((x) => x[0]).join(''), alt = text.replace(/v/g, 'u');
  const hits = []; let aligned = false, best = Infinity;
  if (!text) return { hits: [], aligned, best };
  const cuts = q.trim().split(/['’\s]+/).map((x) => parseQuery(x).length).reduce((a, n) => [...a, (a.at(-1) ?? 0) + n], []).slice(0, -1); // xi'an is two syllables
  for (const w of D.words) {
    if (!w.py.startsWith(text) && !(alt !== text && w.py.startsWith(alt))) continue;
    const m = matches(w.p, query);
    if (!m) continue;
    aligned ||= m > 1; if (m === 3) best = Math.min(best, common(w));
    let n = 0; const ends = cuts.length ? w.p.split(' ').map((x) => (n += plain(x).length)) : [];
    hits.push([rank(w) + (3 - m) * 1e6 + (cuts.every((c) => ends.includes(c)) ? 0 : 5e5), w]);
  }
  return { hits: take(hits), aligned, best };
}
const IRREGULAR = { children: 'child', men: 'man', women: 'woman', feet: 'foot', teeth: 'tooth', mice: 'mouse', went: 'go', gone: 'go', bought: 'buy', ate: 'eat', eaten: 'eat', drank: 'drink', slept: 'sleep', wrote: 'write', written: 'write', spoke: 'speak', spoken: 'speak', saw: 'see', seen: 'see', gave: 'give', took: 'take', came: 'come', ran: 'run', sold: 'sell', thought: 'think', knew: 'know', known: 'know', said: 'say', made: 'make', met: 'meet', lost: 'lose', taught: 'teach', better: 'good', worse: 'bad', wifi: 'wi-fi', favourite: 'favorite', theatre: 'theater', centre: 'center', metre: 'meter', grey: 'gray', tyre: 'tire', aeroplane: 'airplane', mum: 'mom', fridge: 'refrigerator' };
/** Everyday words CC-CEDICT explains with other words: its entry for 快 says "rapid; quick" and never "fast". */
const ALSO = { yes: ['是', '对'], fast: ['快'], america: ['美国'], 'thank you': ['谢谢'], children: ['孩子', '儿童'], ok: ['好', '可以'], math: ['数学'], sick: ['生病', '病'], chinese: ['中文', '汉语'], brother: ['哥哥', '弟弟'], aunt: ['阿姨', '姑姑'], spicy: ['辣'], born: ['出生'], fever: ['发烧'], loud: ['大声'], stop: ['停', '停止'], fix: ['修', '修理'], carry: ['带', '拿'], take: ['拿', '带'], idea: ['主意', '想法'], korea: ['韩国'], pen: ['笔'], bye: ['再见', '拜拜'], glasses: ['眼镜'], photo: ['照片'], 'how are you': ['你好吗', '你好'] };
/** The word as typed, then its likely dictionary forms: shoes, shoe. */
function forms(x) {
  const out = new Set([x, IRREGULAR[x]]);
  if (/ /.test(x)) out.add(x.replaceAll(' ', ''));
  if (/^[a-z ]{4,}$/.test(x)) {
    if (/[^su]s$/.test(x)) out.add(x.slice(0, -1)); else if (!/s$/.test(x)) out.add(x + 's');
    if (/(s|x|z|ch|sh|o)es$/.test(x)) out.add(x.slice(0, -2));
    if (/ies$/.test(x)) out.add(x.slice(0, -3) + 'y');
    if (/ves$/.test(x)) { out.add(x.slice(0, -3) + 'f'); out.add(x.slice(0, -3) + 'fe'); }
    const stem = /^(.*[aeiouy].*?)(ing|ed)$/.exec(x)?.[1];
    if (stem?.length > 1) { out.add(stem); out.add(stem + 'e'); if (/([^aeiou])\1$/.test(stem)) out.add(stem.slice(0, -1)); }
    if (/ied$/.test(x)) out.add(x.slice(0, -3) + 'y');
    if (/our/.test(x)) out.add(x.replace('our', 'or'));
  }
  out.delete(undefined);
  return [...out];
}
const bare = (s) => s.trim().replace(/[?!.]+$/, '').replace(/^(to|a|an|the) /, '');
function byEnglish(q) {
  const x = q.toLowerCase().replace(/\s+/g, ' ').replace(/^(to|a|an|the) /, '').replace(/[?!.]+$/, '').trim();
  if (!x || (x.length < 2 && !'ai'.includes(x))) return { hits: [], exact: false, best: Infinity };
  const all = forms(x), word = new RegExp(`(^|[^a-z])(${all.map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})($|[^a-z])`);
  const hits = []; let exact = false, freq = Infinity;
  for (const w of D.words) {
    const d = (w.low ??= w.d.toLowerCase().replace(/ (\([^)]*\)) (?=\w)/g, ' ') + '\n' + w.d.toLowerCase()), also = ALSO[x]?.includes(w.s);
    if (!also && !word.test(d)) continue;
    let best = also ? 0 : 9;
    d.slice(0, d.indexOf('\n')).split('/').forEach((g, i) => {
      if (!word.test(g)) return;
      const parts = g.replace(/\([^)]*\)/g, '').split(/[;,]/).map(bare);
      all.forEach((f, k) => { best = Math.min(best, (parts[0] === f ? 0 : parts.includes(f) ? 0.7 : parts.some((s) => s.startsWith(f + ' ')) ? 1.5 : 5) + Math.min(i, 6) * 0.4 + (k ? 0.5 : 0)); });
    });
    const minor = rank(w) >= 200000 && !/^[A-Z]/.test(w.p) || /^(surname|(old |archaic |Japanese |erhua )?variant of|used in|see )/.test(w.d);
    if (best <= 1 && !minor) { exact = true; freq = Math.min(freq, common(w)); }
    hits.push([best + Math.log2(common(w)) * 0.35 + (minor ? 8 : 0), w]);
  }
  return { hits: take(hits), exact, best: freq };
}
/** Nothing matches the whole phrase, so look up each word: "I love you", "wo ai ni". */
function phrase(q) {
  const words = q.split(/\s+/).slice(0, 8), py = words.map(byPinyin), pinyin = py.every((r) => r.best < Infinity);
  return { kind: pinyin ? 'pinyin' : 'english', hits: [...new Set((pinyin ? py : words.map(byEnglish)).map((r) => r.hits[0]).filter(Boolean))], other: 0 };
}
/** mode: 'auto' picks pinyin or English and reports the other so the UI can offer a switch. */
export function search(raw, mode = 'auto') {
  const q = realHan(raw.trim()).replace(/[\uff10-\uff19\uff21-\uff3a\uff41-\uff5a]/g, (c) => c.normalize('NFKC'));
  if (!q) return { kind: 'empty', hits: [], other: 0 };
  if (isHan(q) || /[*?＊？]/.test(q) && !/^[a-z' ]+\?$/i.test(q) || /^\d/.test(q) && D.by.has(q.toUpperCase())) { const hits = byHan(q.replace(/\s/g, '')); return { kind: 'han', hits, other: 0 }; }
  const py = byPinyin(q), en = byEnglish(q), toned = parseQuery(q).some((x) => x[1]);
  // Many English words also spell pinyin. "house" is hou + se, but no common word sounds like that, so English wins
  const english = !py.hits.length || (!toned && en.exact && (!py.aligned || py.best > en.best * 5));
  const kind = mode !== 'auto' ? mode : english ? 'english' : 'pinyin';
  const [main, rest] = kind === 'pinyin' ? [py, en] : [en, py], hits = main.hits;
  if (!hits.length && mode === 'auto' && /\s/.test(q)) return phrase(q);
  // "song" is 送 and also 歌, so the best answer from the other language comes second
  const second = mode === 'auto' && !toned && en.exact && rest.best < 3000 && rest.hits[0];
  return { kind, hits: second && hits[0] !== second ? [hits[0], second, ...hits.slice(1).filter((w) => w !== second)] : hits, other: rest.hits.length };
}
export function examples(w, limit = 6, traditional = false) {
  const out = [];
  for (const e of D.ex) if (e.s.includes(w.s) && e.s.length > w.s.length + 1 && (w.s.length > 1 || segment(e.s).includes(w.s))) { out.push(e); if (out.length > 60) break; }
  const good = (e) => (traditional && e.s === e.zh ? 1 : 0) + Math.abs(e.s.length - 12) / 20;
  return out.sort((a, b) => good(a) - good(b)).slice(0, limit);
}
export function containing(w, limit = 24) {
  return take(D.words.filter((x) => x !== w && x.s !== w.s && x.s.length <= 5 && (x.s.includes(w.s))).map((x) => [rank(x), x])).slice(0, limit);
}

// Parts: 海 is made of 氵 and 每, and 每 of 𠂉 and 母
const memo = new Map();
export function partsOf(c, depth = 0) {
  if (memo.has(c)) return memo.get(c);
  const out = new Set();
  for (const x of D.chars[c]?.[2] ?? '') if (!/[\u2ff0-\u2fff？]/.test(x) && x !== c) { out.add(x); if (depth < 6) partsOf(x, depth + 1).forEach((y) => out.add(y)); }
  memo.set(c, out);
  return out;
}
export const directParts = (c) => [...(D.chars[c]?.[2] ?? '')].filter((x) => !/[\u2ff0-\u2fff？]/.test(x) && x !== c);
const NAMES = { 氵: 'water', 亻: 'person man', 扌: 'hand', 讠: 'speech', 訁: 'speech', 艹: 'grass plant', 忄: 'heart', 钅: 'metal gold', 釒: 'metal gold', 纟: 'silk', 糹: 'silk', 饣: 'food eat', 飠: 'food eat', 犭: 'dog animal', 灬: 'fire', 刂: 'knife', 辶: 'walk', 宀: 'roof', 疒: 'sickness', 礻: 'spirit', 衤: 'clothes', 阝: 'mound city', 冫: 'ice', 彳: 'step', 囗: 'enclosure', 攵: 'strike', 木: 'tree wood', 日: 'sun day', 月: 'moon flesh', 口: 'mouth', 女: 'woman', 子: 'child', 土: 'earth', 山: 'mountain', 竹: 'bamboo', '⺮': 'bamboo', 马: 'horse', 火: 'fire', 心: 'heart', 目: 'eye', 石: 'stone', 田: 'field', 贝: 'shell money', 车: 'cart', 门: 'gate door', 雨: 'rain', 足: 'foot', '𧾷': 'foot', 力: 'power', 大: 'big', 王: 'king jade' };
export const PART_TILES = [...'氵亻扌讠艹忄钅纟饣犭灬刂辶宀疒衤木日月口女子土山马火心目石田贝车门雨力大王'].map((c) => [c, NAMES[c].split(' ')[0]]);
let used = null;
/** "water every", "shui mei" and "氵每" all find 海. */
export function byParts(q, limit = 36) {
  if (!used) { used = new Map(); for (const c in D.chars) for (const x of partsOf(c)) used.set(x, (used.get(x) ?? 0) + 1); }
  const tokens = q.toLowerCase().trim().split(/[\s+,]+/).filter(Boolean).flatMap((x) => (isHan(x) || /[^\x00-\x7f]/.test(x) ? [...x] : [x]));
  if (!tokens.length) return [];
  const sets = tokens.map((x) => {
    if (/[^\x00-\x7f]/.test(x)) return new Set([x]);
    const out = new Set(), re = new RegExp(`(^|[^a-z])${x.replace(/[^a-z]/g, '')}`);
    const whole = new RegExp(`${re.source}($|[^a-z])`);
    for (const c of used.keys()) { const [d = '', p = ''] = D.chars[c] ?? []; if (whole.test(NAMES[c] ?? '') || whole.test(d.toLowerCase().split(/[;,]/)[0]) || p.split(', ').some((y) => plain(y.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) === x)) out.add(c); }
    if (!out.size) for (const c of used.keys()) if (re.test(NAMES[c] ?? '') || re.test((D.chars[c]?.[0] ?? '').toLowerCase())) out.add(c);
    return out;
  });
  const hits = [];
  for (const c in D.chars) {
    if (!D.by.has(c)) continue;
    const have = partsOf(c); have.size || have.add(c);
    const free = new Set(have);
    if (sets.every((s) => { for (const x of free) if (s.has(x)) { free.delete(x); return true; } return false; })) hits.push([-charFreq(c) * 10 + have.size, c]);
  }
  return take(hits).slice(0, limit);
}

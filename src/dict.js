import { HAN, fromZhuyin, matches, parseQuery, plain, pretty, realHan } from './pinyin.js';
import { blur, distance, mixed, shortened } from './fuzzy.js';

/** Where each definition was copied from. The number is its place in this list; each one links to its own page for the word. */
export const SOURCES = [
  {
    name: 'CC-CEDICT',
    url: (w) =>
      `https://cc-cedict.org/editor/editor.php?handler=QueryDictionary&querydictionary_search=${encodeURIComponent(w.t)}`,
  },
  { name: 'CC-Canto', url: (w) => `https://cantonese.org/search.php?q=${encodeURIComponent(w.t)}` },
  {
    name: 'Wiktionary',
    url: (w) => `https://en.wiktionary.org/wiki/${encodeURIComponent(w.t)}#Chinese`,
  },
  {
    name: 'Taiwan Ministry of Education',
    url: (w) => `https://dict.revised.moe.edu.tw/search.jsp?md=1&word=${encodeURIComponent(w.t)}`,
  },
  {
    name: 'Wiktionary translations',
    url: (w) =>
      `https://en.wiktionary.org/wiki/${encodeURIComponent(
        (w.src === 4 ? w.d : w.more.find((m) => m[0] === 4)[1])
          .split('/')[0]
          .replace(/ \([^(]*\)$/, '')
          .replaceAll('／', '/'),
      )}#English`,
  },
  {
    name: 'Unihan',
    url: (w) =>
      `https://www.unicode.org/cgi-bin/GetUnihanData.pl?codepoint=${w.t.codePointAt(0).toString(16)}`,
  },
];
/** A word is { t, s, p, d, hsk, q, pos, py, src, jy, more }: jy is Jyutping, more is [[source, definitions], ...]. Loaded once, shared by every view. */
export const D = {
  sounds: {},
  words: [],
  by: new Map(),
  uses: new Map(),
  total: 1,
  chars: {},
  ex: [],
  simp: {},
  max: 1,
  english: {},
  extrasReady: false,
};
const extraListeners = new Set();
export const onExtras = (fn) => {
  extraListeners.add(fn);
  return () => extraListeners.delete(fn);
};
const key = (w) => `${w.t}|${w.s}|${w.p}`;
export { key };

export function init({ words, chars, examples = [], simp, sounds = {}, english = {} }) {
  D.sounds = sounds;
  D.english = english;
  D.words = words.map(([t, s, p, d, hsk, q, pos, uses, src = 0, jy = '', more = []], i) => {
    // Phrases such as 我爱你 have entries too, but text should still split into 我 爱 你
    const n = src ? Math.max(uses / 100, 0.01) : uses;
    D.uses.set(s, Math.max(n, D.uses.get(s) ?? 0));
    D.uses.set(t, Math.max(n, D.uses.get(t) ?? 0));
    return {
      i,
      t,
      s,
      p: p.replace(/([1-5])(?=[a-zü])/gi, '$1 '),
      d,
      hsk,
      q,
      pos,
      src,
      jy,
      more,
      py: plain(p),
    }; // a few rare units are written shi2ke4
  });
  D.chars = chars;
  D.simp = simp;
  D.by = new Map();
  D.max = 1;
  for (const w of D.words) {
    for (const k of new Set([w.s, w.t])) {
      const a = D.by.get(k);
      if (a) a.push(w);
      else D.by.set(k, [w]);
      if (k.length > D.max) D.max = k.length;
    }
  }
  for (const a of D.by.values()) a.sort((x, y) => rank(x) - rank(y));
  D.total = [...D.uses.values()].reduce((a, b) => a + b, 1);
  D.ex = examples.map(([zh, en, id, yue]) => ({ zh, en, id, yue, s: toSimp(zh) }));
  D.extrasReady = examples.length > 0 || Object.keys(sounds).length > 0;
}
/** Loads examples and regional readings after first paint so the browser version opens faster. */
export function loadExtras({ examples, sounds }) {
  if (examples) D.ex = examples.map(([zh, en, id, yue]) => ({ zh, en, id, yue, s: toSimp(zh) }));
  if (sounds) D.sounds = sounds;
  D.extrasReady = true;
  extraListeners.forEach((fn) => fn());
}
export const toSimp = (text) => [...text].map((c) => D.simp[c] ?? c).join('');
export const charFreq = (c) => D.chars[c]?.[4] ?? 0;

const VARIANT =
  /^(\([^)]*\) )?(surname|(old |archaic |Japanese |erhua |alternative |ancient )?(variant|form) of|used in|see |synonym of|short for|classifier for|only used in)/i;
const minor = (w) => VARIANT.test(w.d) && w.more.every((m) => VARIANT.test(m[1]));
/** Lower is more common. Names, variants and rare readings go last. */
function rank(w) {
  const n = w.src ? 0 : D.uses.get(w.s) || 0;
  let r =
    w.q ||
    Math.min(
      6e6 / n,
      60000 + w.s.length * 8000 - Math.min(7000, Math.min(...[...w.s].map(charFreq)) * 4),
    );
  if (/^[A-Z]/.test(w.p)) r += n > 1000 ? 1000 : 150000; // 北京 and 西安 are everyday words, most names are not
  if (USUAL[w.s] && USUAL[w.s] !== w.p) r += 1000;
  if (minor(w)) r += 200000;
  if (w.src) r += 1000;
  if (!w.d) r += 400000;
  return r;
}
const list = (d) =>
  d
    .split('/')
    .filter((x) => x && !x.startsWith('CL:'))
    .map((x) => x.replaceAll('／', '/'));
export const defs = (w) => list(w.d);
/** Definitions of the same word in the other dictionaries: [[source, [definition, ...]], ...] */
export const others = (w) => (w.more ?? []).map(([src, d]) => [src, list(d)]);
export const measures = (w) =>
  w.d
    .split('/')
    .filter((d) => d.startsWith('CL:'))
    .map((d) => d.slice(3).replaceAll(',', ', '))
    .join(', ');
/** Short plain definition for lists: 個|个[ge4] becomes 个. */
export const gloss = (w, n = 3) =>
  (defs(w).length ? defs(w) : [w.d])
    .slice(0, n)
    .join('; ')
    .replace(/^$/, 'Definition in Chinese')
    .replace(/([\u3400-\u9fff]+)\|([\u3400-\u9fff]+)/g, '$2')
    .replace(/([\u3400-\u9fff])\[[^\]]*\]/g, '$1');
export const isHan = (x) => HAN.test(x);
/** Readings the frequency list cannot rank, because it counts written words and not sounds. */
const USUAL = {
  着: 'zhe5',
  行: 'xing2',
  为: 'wei4',
  教: 'jiao4',
  觉: 'jue2',
  重: 'zhong4',
  数: 'shu4',
  倒: 'dao4',
  量: 'liang4',
  看: 'kan4',
  干: 'gan4',
  更: 'geng4',
  几: 'ji3',
  号: 'hao4',
  累: 'lei4',
  背: 'bei4',
  便宜: 'pian2 yi5',
  告诉: 'gao4 su5',
  东西: 'dong1 xi5',
  地方: 'di4 fang5',
};
export const lookup = (x) => D.by.get(x) ?? [];

/** Longest word starting at i, or a single character. */
export function wordAt(text, i, max = D.max) {
  for (let n = Math.min(max, text.length - i); n > 1; n--) {
    const x = text.slice(i, i + n);
    if (D.by.has(x)) return x;
  }
  return String.fromCodePoint(text.codePointAt(i));
}
/** Cantonese words have no counts in the word list, so a Cantonese reader needs them treated as fairly common. */
const uses = (x) => {
  const n = D.uses.get(x) || 1;
  return n < 1 && D.kind === 'can' ? 500 : n;
};
/** Splits text into the most likely words, so 研究生命 is 研究 + 生命 and not 研究生 + 命. */
export function segment(text) {
  const n = text.length,
    cost = new Float64Array(n + 1),
    size = new Uint8Array(n);
  for (let i = n - 1; i >= 0; i--) {
    cost[i] = Infinity;
    const one = text.codePointAt(i) > 0xffff ? 2 : 1;
    for (let k = one; k <= 12 && i + k <= n; k++) {
      const x = text.slice(i, i + k);
      if (k > one && !D.by.has(x)) {
        if (!HAN.test(x)) break;
        continue;
      }
      const c = Math.log(D.total / uses(x)) + cost[i + k];
      if (c < cost[i]) {
        cost[i] = c;
        size[i] = k;
      }
    }
  }
  const out = [];
  for (let i = 0; i < n; i += size[i]) out.push(text.slice(i, i + size[i]));
  return out;
}
/** The sentence around position i, with its closing quote marks. */
export function sentenceAt(text, i) {
  for (const m of text.matchAll(/[^。！？!?；;…]*[。！？!?；;…]*[”’」』）]*/g))
    if (m[0] && i < m.index + m[0].length) return m[0].trim();
  return text;
}
/** Numbered pinyin for running text. A character with several readings gets its usual one. */
export const pinyinOf = (text) =>
  segment(text)
    .filter(isHan)
    .map((x) => lookup(x)[0]?.p)
    .filter(Boolean)
    .join(' ');
/** Every word in a piece of text: longest first, then the shorter words and characters inside it. */
export function wordsIn(text) {
  const out = new Set();
  for (const x of segment(text.slice(0, 200)).filter(isHan)) {
    out.add(x);
    for (let n = x.length - 1; n > 0; n--)
      for (let i = 0; i + n <= x.length; i++)
        if (D.by.has(x.slice(i, i + n))) out.add(x.slice(i, i + n));
  }
  return [...out].flatMap((x) => lookup(x).slice(0, 2));
}
const LIMIT = 200;
const take = (scored) =>
  scored
    .sort((a, b) => a[0] - b[0])
    .slice(0, LIMIT)
    .map((x) => x[1]);

function byHan(q) {
  if (/[*?＊？]/.test(q)) {
    const re = new RegExp(
      '^' +
        [...q]
          .map((c) =>
            '*＊'.includes(c)
              ? '.*'
              : '?？'.includes(c)
                ? '.'
                : c.replace(/[\\^$.|+()[\]{}]/g, '\\$&'),
          )
          .join('') +
        '$',
      'u',
    );
    return take(D.words.filter((w) => re.test(w.s) || re.test(w.t)).map((w) => [rank(w), w]));
  }
  const hits = [];
  for (const w of D.words) {
    const at = Math.max(w.s.indexOf(q), w.t.indexOf(q));
    if (at >= 0)
      hits.push([
        rank(w) +
          (w.s === q || w.t === q
            ? 0
            : at === 0 || w.s.startsWith(q) || w.t.startsWith(q)
              ? 1e6
              : 2e6),
        w,
      ]);
  }
  return hits.length ? take(hits) : wordsIn(q);
}
/** How common a word is, 1 to 60000. Lower is more common. Many everyday names have no place in the ranked list, only a count. */
const common = (w) =>
  Math.min(w.q || 60000, w.hsk ? w.hsk * 1500 : 60000, 6e6 / (D.uses.get(w.s) || 1), 60000);
function byPinyin(q) {
  const query = parseQuery(q),
    text = query.map((x) => x[0]).join(''),
    alt = text.replace(/v/g, 'u');
  const hits = [];
  let aligned = false,
    best = Infinity;
  if (!text) return { hits: [], aligned, best };
  const cuts = q
    .trim()
    .split(/['’\s]+/)
    .map((x) => parseQuery(x).length)
    .reduce((a, n) => [...a, (a.at(-1) ?? 0) + n], [])
    .slice(0, -1); // xi'an is two syllables
  for (const w of D.words) {
    if (!w.py.startsWith(text) && !(alt !== text && w.py.startsWith(alt))) continue;
    const m = matches(w.p, query);
    if (!m) continue;
    aligned ||= m > 1;
    if (m === 3) best = Math.min(best, common(w));
    let n = 0;
    const ends = cuts.length ? w.p.split(' ').map((x) => (n += plain(x).length)) : [];
    hits.push([rank(w) + (3 - m) * 1e6 + (cuts.every((c) => ends.includes(c)) ? 0 : 5e5), w]);
  }
  return { hits: take(hits), aligned, best };
}
const IRREGULAR = {
  built: 'build',
  broke: 'break',
  broken: 'break',
  chose: 'choose',
  chosen: 'choose',
  caught: 'catch',
  brought: 'bring',
  began: 'begin',
  begun: 'begin',
  drew: 'draw',
  drawn: 'draw',
  drove: 'drive',
  driven: 'drive',
  fell: 'fall',
  fallen: 'fall',
  flew: 'fly',
  flown: 'fly',
  forgot: 'forget',
  forgotten: 'forget',
  fought: 'fight',
  froze: 'freeze',
  frozen: 'freeze',
  grew: 'grow',
  grown: 'grow',
  held: 'hold',
  hid: 'hide',
  hidden: 'hide',
  kept: 'keep',
  led: 'lead',
  paid: 'pay',
  rode: 'ride',
  sang: 'sing',
  sung: 'sing',
  sank: 'sink',
  sent: 'send',
  shook: 'shake',
  shot: 'shoot',
  spent: 'spend',
  stole: 'steal',
  stolen: 'steal',
  stood: 'stand',
  swam: 'swim',
  threw: 'throw',
  thrown: 'throw',
  told: 'tell',
  understood: 'understand',
  woke: 'wake',
  won: 'win',
  wore: 'wear',
  worn: 'wear',
  children: 'child',
  men: 'man',
  women: 'woman',
  feet: 'foot',
  teeth: 'tooth',
  mice: 'mouse',
  went: 'go',
  gone: 'go',
  bought: 'buy',
  ate: 'eat',
  eaten: 'eat',
  drank: 'drink',
  slept: 'sleep',
  wrote: 'write',
  written: 'write',
  spoke: 'speak',
  spoken: 'speak',
  saw: 'see',
  seen: 'see',
  gave: 'give',
  took: 'take',
  came: 'come',
  ran: 'run',
  sold: 'sell',
  thought: 'think',
  knew: 'know',
  known: 'know',
  said: 'say',
  made: 'make',
  met: 'meet',
  lost: 'lose',
  taught: 'teach',
  better: 'good',
  worse: 'bad',
  wifi: 'wi-fi',
  favourite: 'favorite',
  theatre: 'theater',
  centre: 'center',
  metre: 'meter',
  grey: 'gray',
  tyre: 'tire',
  aeroplane: 'airplane',
  mum: 'mom',
  fridge: 'refrigerator',
  math: 'mathematics',
  maths: 'mathematics',
};
/** The word as typed, then its likely dictionary forms: shoes, shoe. */
function forms(x) {
  const out = new Set([x, IRREGULAR[x]]);
  if (/ /.test(x)) out.add(x.replaceAll(' ', ''));
  if (/^[a-z ]{4,}$/.test(x)) {
    if (/[^su]s$/.test(x)) out.add(x.slice(0, -1));
    else if (!/s$/.test(x)) out.add(x + 's');
    if (/(s|x|z|ch|sh|o)es$/.test(x)) out.add(x.slice(0, -2));
    if (/ies$/.test(x)) out.add(x.slice(0, -3) + 'y');
    if (/ves$/.test(x)) {
      out.add(x.slice(0, -3) + 'f');
      out.add(x.slice(0, -3) + 'fe');
    }
    const stem = /^(.*[aeiouy].*?)(ing|ed)$/.exec(x)?.[1];
    if (stem?.length > 1) {
      out.add(stem);
      out.add(stem + 'e');
      if (/([^aeiou])\1$/.test(stem)) out.add(stem.slice(0, -1));
    }
    if (/ied$/.test(x)) out.add(x.slice(0, -3) + 'y');
    if (/our/.test(x)) out.add(x.replace('our', 'or'));
  }
  out.delete(undefined);
  return [...out];
}
const bare = (s) =>
  s
    .trim()
    .replace(/[?!.]+$/, '')
    .replace(/^(to|a|an|the) /, '');
/** How much each kind of evidence counts, tuned on scripts/words.txt by scripts/tune.mjs. */
export const WEIGHT = {
  common: 0.233,
  table: 2,
  wordnet: 0.667,
  used: 3,
  outside: 4,
  later: 0.267,
};
/** What the published English-to-Chinese lists say: Map of Chinese word to points. english.json explains the numbers. */
function published(all) {
  const out = new Map();
  out.sure = new Set(); // sure: safe to show even if no definition mentions the English word
  all.forEach((f, k) => {
    if (!Object.hasOwn(D.english, f)) return;
    for (const x of D.english[f].split(' ')) {
      const [s, a, b, c] = x.split(','),
        n =
          (+a ? WEIGHT.table / (1 + (a - 1) * 0.15) : 0) +
          (+b ? WEIGHT.wordnet / b : 0) +
          WEIGHT.used * Math.sqrt(c / 100) * (+a || +b ? 1 : 0.6) -
          (k ? 0.5 : 0);
      if (n > (out.get(s) ?? 0)) out.set(s, n);
      if (+a || +b || c >= 20) out.sure.add(s);
    }
  });
  return out;
}
/** Cantonese, Hokkien and other regional words come later while someone is learning Mandarin. */
const REGION =
  /^\((?:[^)]*, )?(cantonese|hokkien|teochew|hakka|min|wu|shanghainese|gan|xiang|jin|sichuanese|dialectal|regional|taiwanese hokkien|hong kong cantonese|classical|literary|obsolete|archaic)\b/;
const regional = (w) =>
  (!D.kind || /cmn|zhu|twn/.test(D.kind)) &&
  !w.q &&
  (w.src === 1 || (w.reg ??= REGION.test(lower(w)[0])));
const lower = (w) => (w.low ??= [w.d, ...w.more.map((m) => m[1])].map((x) => x.toLowerCase()));
let book = { of: null, at: null };
/** Every entry whose definitions could hold one of these phrases. The index of words takes a third of a second to make, once. */
function holding(phrases) {
  if (book.of !== D.words) {
    book = { of: D.words, at: new Map() };
    D.words.forEach((w, i) => {
      for (const d of lower(w))
        for (const x of d.match(/[a-z]+|[0-9]+/g) ?? []) {
          const a = book.at.get(x);
          if (!a) book.at.set(x, [i]);
          else if (a[a.length - 1] !== i) a.push(i);
        }
    });
  }
  const out = new Set();
  for (const f of phrases)
    for (const i of (f.match(/[a-z]+|[0-9]+/g) ?? [])
      .map((x) => book.at.get(x) ?? [])
      .sort((a, b) => a.length - b.length)[0] ?? [])
      out.add(i);
  return [...out].sort((a, b) => a - b).map((i) => D.words[i]);
}
function byEnglish(q) {
  const x = q
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^(to|a|an|the) /, '')
    .replace(/[?!.]+$/, '')
    .trim();
  if (!x || (x.length < 2 && !'ai'.includes(x))) return { hits: [], exact: false, best: Infinity };
  const all = forms(x),
    word = new RegExp(
      `(^|[^a-z])(${all.map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})($|[^a-z])`,
    );
  const hits = [],
    points = published(all),
    found = new Set();
  let exact = false,
    freq = Infinity;
  const add = (w, best) => {
    const extra = points.get(w.s) ?? 0;
    found.add(w.s);
    if ((best <= 1 || extra > 2) && !minor(w)) {
      exact = true;
      freq = Math.min(freq, common(w));
    }
    hits.push([
      best +
        Math.log2(common(w)) * WEIGHT.common -
        extra +
        (minor(w) ? 8 : 0) +
        (regional(w) ? 2 : 0),
      w,
    ]);
  };
  for (const w of holding(all)) {
    const low = lower(w);
    if (!low.some((x) => word.test(x))) continue;
    let best = 9; // each dictionary lists the most common meaning first
    for (const x of low)
      x.split('/').forEach((g, i) => {
        if (!word.test(g)) return;
        const parts = g
          .replace(/\s*\([^)]*\)/g, '')
          .split(/[;,]/)
          .map(bare);
        all.forEach((f, k) => {
          best = Math.min(
            best,
            (parts[0] === f
              ? 0
              : parts.includes(f)
                ? 0.7
                : parts.some((s) => s.startsWith(f + ' '))
                  ? 1.5
                  : parts.some((s) => s.endsWith(' ' + f))
                    ? 2
                    : 5) +
              Math.min(i, 6) * WEIGHT.later +
              (k ? 0.5 : 0),
          );
        });
      });
    add(w, best);
  }
  for (const s of points.sure) if (!found.has(s) && lookup(s)[0]) add(lookup(s)[0], WEIGHT.outside);
  return { hits: take(hits), exact, best: freq };
}
/** How to say words in other kinds of Chinese. can is Cantonese, which has its own dictionary; the rest come from Wiktionary. */
export const KINDS = {
  can: ['Cantonese', 'Jyutping'],
  hok: ['Hokkien', 'Pe̍h-ōe-jī'],
  teo: ['Teochew', 'Peng’im'],
  hak: ['Hakka', 'Pha̍k-fa-sṳ'],
  wuu: ['Shanghainese', 'Wugniu'],
  cdo: ['Fuzhou', 'Bàng-uâ-cê'],
  cpx: ['Puxian', 'Pouseng Ping’ing'],
  gan: ['Gan', 'Nanchang'],
  hsn: ['Xiang', 'Changsha'],
  cjy: ['Jin', 'Taiyuan'],
  tai: ['Taishanese', 'Wiktionary spelling'],
  sic: ['Sichuanese', 'Sichuanese Pinyin'],
  twn: ['Taiwan Mandarin', 'Pinyin'],
};
export const sound = (w, kind) => (kind === 'can' ? w.jy : D.sounds[kind]?.[w.i]) || '';
const toned = (x) =>
    x
      .toLowerCase()
      .normalize('NFD')
      .replace(/ⁿ/g, 'n')
      .replace(/[^a-z0-9\u0300-\u036f]/g, ''),
  untoned = (x) => x.replace(/[^a-z]/g, '');
/** "sik6 faan6", "sikfaan" or "chia̍h-pn̄g" in the chosen kind of Chinese. Tones only count if they were typed. */
function bySound(q, kind) {
  const t = toned(q),
    p = untoned(t),
    exact = t !== p,
    hits = [];
  let best = Infinity;
  if (!p) return { hits, aligned: false, best };
  for (const w of D.words) {
    let m = 0;
    const r = sound(w, kind);
    if (!r) continue;
    for (const one of r.split(' / ')) {
      const a = toned(one),
        b = exact ? a : untoned(a),
        x = exact ? t : p;
      if (b === x) m = 3;
      else if (b.startsWith(x)) m = Math.max(m, 1);
    }
    if (!m) continue;
    if (m === 3) best = Math.min(best, common(w));
    hits.push([rank(w) + (3 - m) * 1e6, w]);
  }
  return { hits: take(hits), aligned: best < Infinity, best };
}
/** The nearest English word to a misspelling, or ''. */
function spelled(x) {
  const max = x.length > 7 ? 2 : 1;
  let best = Infinity,
    out = '';
  if (x.length < 4 || !/^[a-z]+$/.test(x)) return out;
  for (const e in D.english) {
    const n = distance(x, e, max);
    if (n > max) continue;
    const top = D.english[e].split(' ')[0].split(','),
      cost =
        n * 12 +
        (e[0] === x[0] ? 0 : 6) +
        Math.log2(common(lookup(top[0])[0] ?? { s: '' })) -
        (+top[3] ? 5 : 0);
    if (cost < best) {
      best = cost;
      out = e;
    }
  }
  return out;
}
/** Pinyin typed loosely: first letters only, look-alike sounds, or one slip of the finger. Common words only, or everything would match. */
function loosely(q) {
  const x = plain(q.normalize('NFD').replace(/[\u0300-\u036f]/g, '')),
    soft = blur(x),
    hits = [];
  if (x.length < 2) return hits;
  for (const w of D.words) {
    const c = common(w);
    if (c > 40000 || w.s.length > 6) continue;
    const m = shortened(w.p, x)
      ? 1
      : blur(w.py) === soft
        ? 2
        : x.length > 4 && c < 15000 && distance(x, w.py, 1) === 1
          ? 3
          : 0;
    if (m && !minor(w)) hits.push([c * (m === 1 ? 1 : 1 + m * 2) + rank(w) / 1e6, w]);
  }
  return take(hits);
}
/** Nothing matches the whole phrase, so look up each word: "I love you", "wo ai ni". */
function phrase(q) {
  const words = q.split(/\s+/).slice(0, 8),
    py = words.map(byPinyin),
    pinyin = py.every((r) => r.best < Infinity),
    fix = [];
  const en = pinyin
    ? []
    : words.map((x) => {
        let r = byEnglish(x);
        if (!r.hits.length) {
          const y = spelled(x.toLowerCase());
          if (y) {
            fix.push(y);
            return byEnglish(y);
          }
        }
        fix.push(x);
        return r;
      });
  const hits = pinyin
    ? [
        ...new Set(
          [...py.map((r) => r.hits[0]), ...py.flatMap((r) => r.hits.slice(1, 6))].filter(Boolean),
        ),
      ]
    : [...new Set(en.map((r) => r.hits[0]).filter(Boolean))];
  return {
    kind: pinyin ? 'pinyin' : 'english',
    hits,
    other: 0,
    loose: !pinyin,
    ...(!pinyin && fix.join(' ') !== words.join(' ') && { fixed: fix.join(' ') }),
  };
}
/** Nothing matches as typed. fixed is the spelling that was searched instead. */
function guess(q) {
  const x = q.toLowerCase().trim(),
    hits = loosely(x),
    en = hits.length && shortened(hits[0].p, plain(x)) ? '' : spelled(x);
  if (en && !(hits.length && common(hits[0]) < 3000 && distance(x, en) > 1))
    return { kind: 'english', hits: byEnglish(en).hits, other: 0, fixed: en };
  return { kind: 'pinyin', hits, other: 0, ...(hits.length && { fixed: pretty(hits[0].p) }) };
}
/** mode: 'auto' picks pinyin or English and reports the other so the UI can offer a switch. kind is the Chinese being learned.
 *  loose means no entry matched the whole query, so meaning is a better guide than spelling. */
export function search(raw, mode = 'auto', kind = 'cmn') {
  const local = kind in KINDS && kind !== 'twn',
    typed = /[\u3105-\u312f]/.test(raw) ? fromZhuyin(raw.trim()) : raw;
  const q = realHan(typed.trim()).replace(/[\uff10-\uff19\uff21-\uff3a\uff41-\uff5a]/g, (c) =>
    c.normalize('NFKC'),
  );
  if (!q) return { kind: 'empty', hits: [], other: 0 };
  if (isHan(q) && /[a-zü]/i.test(q)) {
    const hits = take(D.words.filter((w) => mixed(w, q)).map((w) => [rank(w), w]));
    if (hits.length) return { kind: 'han', hits, other: 0 };
    const [, han, en] = /^([^a-z]+?)\s+([a-z ]+)$/i.exec(q) ?? []; // "打 play": 打 words about playing
    const some = en
      ? take(
          D.words
            .filter(
              (w) =>
                (w.s.includes(han) || w.t.includes(han)) &&
                lower(w).some((d) => d.includes(en.toLowerCase())),
            )
            .map((w) => [rank(w), w]),
        )
      : [];
    if (some.length) return { kind: 'han', hits: some, other: 0 };
  }
  if (
    isHan(q) ||
    (/[*?＊？]/.test(q) && !/^[a-z' ]+\?$/i.test(q)) ||
    (/^\d/.test(q) && D.by.has(q.toUpperCase()))
  ) {
    const hits = byHan(q.replace(/\s/g, ''));
    return { kind: 'han', hits, other: 0 };
  }
  let py = local ? bySound(q, kind) : byPinyin(q);
  const en = byEnglish(q),
    hasTone = parseQuery(q).some((x) => x[1]) || (local && /[1-9]/.test(q));
  if (!py.hits.length && !en.hits.length) py = local ? byPinyin(q) : bySound(q, 'can'); // sik6 faan6 is clearly Cantonese, whatever the setting says
  if (!py.hits.length && !en.exact && mode === 'auto') {
    const spaced = /\s/.test(q),
      close = spaced && loosely(q)[0],
      sounds = close && common(close) < 5000,
      r =
        sounds || (!spaced && en.hits.length < 3)
          ? guess(q)
          : spaced && !en.hits.length
            ? phrase(q)
            : null;
    if (r?.hits.length) return r;
  }
  if (
    mode === 'auto' &&
    !hasTone &&
    !local &&
    py.hits.length &&
    !en.exact &&
    Math.min(...py.hits.slice(0, 9).map(common)) > 20000
  ) {
    // sanghai is 桑海 to the letter, but 上海 is likelier
    const near = loosely(q)
      .filter((w) => common(w) < 5000)
      .slice(0, 8);
    if (near.length)
      return {
        kind: 'pinyin',
        hits: [...new Set([...near, ...py.hits])],
        other: en.hits.length,
        fixed: pretty(near[0].p),
      };
  }
  // Many English words also spell pinyin. "house" is hou + se, but no common word sounds like that, so English wins
  const english =
    !py.hits.length || (!hasTone && en.exact && (!py.aligned || py.best > en.best * 5));
  const chosen = mode !== 'auto' ? mode : english ? 'english' : 'pinyin';
  const [main, rest] = chosen === 'pinyin' ? [py, en] : [en, py],
    hits = main.hits;
  // "song" is 送 and also 歌, so the best answer from the other language comes second
  const second = mode === 'auto' && !hasTone && en.exact && rest.best < 3000 && rest.hits[0];
  return {
    kind: chosen,
    hits:
      second && hits[0] !== second
        ? [hits[0], second, ...hits.slice(1).filter((w) => w !== second)]
        : hits,
    other: rest.hits.length,
    ...(chosen === 'english' && !en.exact && { loose: true }),
  };
}
/** Puts words that match in meaning, [[word number, closeness], ...], together with those that match in spelling. */
export function merge(result, meant) {
  const points = new Map(),
    add = (list, weight) =>
      list.forEach((w, i) => points.set(w, (points.get(w) ?? 0) + weight / (10 + i)));
  add(
    meant
      .map(([i, s]) => [
        s -
          Math.log2(common(D.words[i])) * 0.012 -
          (minor(D.words[i]) ? 0.1 : 0) -
          (regional(D.words[i]) ? 0.08 : 0),
        D.words[i],
      ])
      .sort((a, b) => b[0] - a[0])
      .map((x) => x[1]),
    1.5,
  );
  add(result.hits.slice(0, 60), 1);
  return { ...result, hits: [...points].sort((a, b) => b[1] - a[1]).map((x) => x[0]) };
}
export function examples(w, limit = 6, traditional = false, cantonese = false) {
  const out = [];
  for (const e of D.ex)
    if (
      e.s.includes(w.s) &&
      e.s.length > w.s.length + 1 &&
      (w.s.length > 1 || segment(e.s).includes(w.s))
    ) {
      out.push(e);
      if (out.length > 60) break;
    }
  const good = (e) =>
    (traditional && e.s === e.zh ? 1 : 0) +
    Math.abs(e.s.length - 12) / 20 +
    (!e.yue === cantonese ? 2 : 0);
  return out.sort((a, b) => good(a) - good(b)).slice(0, limit);
}
export function containing(w, limit = 24) {
  return take(
    D.words
      .filter((x) => x !== w && x.s !== w.s && x.s.length <= 5 && x.s.includes(w.s))
      .map((x) => [rank(x), x]),
  ).slice(0, limit);
}

// Parts: 海 is made of 氵 and 每, and 每 of 𠂉 and 母
const memo = new Map();
export function partsOf(c, depth = 0) {
  if (memo.has(c)) return memo.get(c);
  const out = new Set();
  for (const x of D.chars[c]?.[2] ?? '')
    if (!/[\u2ff0-\u2fff？]/.test(x) && x !== c) {
      out.add(x);
      if (depth < 6) partsOf(x, depth + 1).forEach((y) => out.add(y));
    }
  memo.set(c, out);
  return out;
}
export const directParts = (c) =>
  [...(D.chars[c]?.[2] ?? '')].filter((x) => !/[\u2ff0-\u2fff？]/.test(x) && x !== c);
const NAMES = {
  氵: 'water',
  亻: 'person man',
  扌: 'hand',
  讠: 'speech',
  訁: 'speech',
  艹: 'grass plant',
  忄: 'heart',
  钅: 'metal gold',
  釒: 'metal gold',
  纟: 'silk',
  糹: 'silk',
  饣: 'food eat',
  飠: 'food eat',
  犭: 'dog animal',
  灬: 'fire',
  刂: 'knife',
  辶: 'walk',
  宀: 'roof',
  疒: 'sickness',
  礻: 'spirit',
  衤: 'clothes',
  阝: 'mound city',
  冫: 'ice',
  彳: 'step',
  囗: 'enclosure',
  攵: 'strike',
  木: 'tree wood',
  日: 'sun day',
  月: 'moon flesh',
  口: 'mouth',
  女: 'woman',
  子: 'child',
  土: 'earth',
  山: 'mountain',
  竹: 'bamboo',
  '⺮': 'bamboo',
  马: 'horse',
  火: 'fire',
  心: 'heart',
  目: 'eye',
  石: 'stone',
  田: 'field',
  贝: 'shell money',
  车: 'cart',
  门: 'gate door',
  雨: 'rain',
  足: 'foot',
  '𧾷': 'foot',
  力: 'power',
  大: 'big',
  王: 'king jade',
};
export const PART_TILES = [
  ...'氵亻扌讠艹忄钅纟饣犭灬刂辶宀疒衤木日月口女子土山马火心目石田贝车门雨力大王',
].map((c) => [c, NAMES[c].split(' ')[0]]);
let used = null;
/** "water every", "shui mei" and "氵每" all find 海. */
export function byParts(q, limit = 36) {
  if (!used) {
    used = new Map();
    for (const c in D.chars) for (const x of partsOf(c)) used.set(x, (used.get(x) ?? 0) + 1);
  }
  const tokens = q
    .toLowerCase()
    .trim()
    .split(/[\s+,]+/)
    .filter(Boolean)
    .flatMap((x) => (isHan(x) || /[^\x00-\x7f]/.test(x) ? [...x] : [x]));
  if (!tokens.length) return [];
  const sets = tokens.map((x) => {
    if (/[^\x00-\x7f]/.test(x)) return new Set([x]);
    const out = new Set(),
      re = new RegExp(`(^|[^a-z])${x.replace(/[^a-z]/g, '')}`);
    const whole = new RegExp(`${re.source}($|[^a-z])`);
    for (const c of used.keys()) {
      const [d = '', p = ''] = D.chars[c] ?? [];
      if (
        whole.test(NAMES[c] ?? '') ||
        whole.test(d.toLowerCase().split(/[;,]/)[0]) ||
        p.split(', ').some((y) => plain(y.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) === x)
      )
        out.add(c);
    }
    if (!out.size)
      for (const c of used.keys())
        if (re.test(NAMES[c] ?? '') || re.test((D.chars[c]?.[0] ?? '').toLowerCase())) out.add(c);
    return out;
  });
  const hits = [];
  for (const c in D.chars) {
    if (!D.by.has(c)) continue;
    const have = partsOf(c);
    have.size || have.add(c);
    const free = new Set(have);
    if (
      sets.every((s) => {
        for (const x of free)
          if (s.has(x)) {
            free.delete(x);
            return true;
          }
        return false;
      })
    )
      hits.push([-charFreq(c) * 10 + have.size, c]);
  }
  return take(hits).slice(0, limit);
}

const MARKS = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' };
export const HAN = /[\u3400-\u9fff\u{20000}-\u{3ffff}]/u;

/** PDFs often hold look-alikes such as ⽂ (a radical symbol) where 文 is meant. */
export const realHan = (text) => text.replace(/[\u2e80-\u2fdf\uf900-\ufaff]/g, (c) => c.normalize('NFKC'));

/** "hai3" → { text: "hǎi", tone: 3 }. Anything that is not a syllable comes back unchanged with tone 0. */
export function syllable(raw) {
  const m = /^([a-zü]+)([1-5])$/i.exec(raw);
  if (!m) return { text: raw, tone: 0 };
  const tone = +m[2], s = m[1];
  if (tone === 5) return { text: s, tone };
  const low = s.toLowerCase();
  let i = low.search(/[ae]/);
  if (i < 0) i = low.indexOf('ou');
  if (i < 0) i = Math.max(...[...'iouü'].map((v) => low.lastIndexOf(v)));
  if (i < 0) return { text: s, tone }; // m2, ng4: no vowel to carry the mark
  const mark = MARKS[low[i]][tone - 1];
  return { text: s.slice(0, i) + (s[i] === low[i] ? mark : mark.toUpperCase()) + s.slice(i + 1), tone };
}
export const syllables = (p) => p.split(' ').filter(Boolean).map(syllable);
export const pretty = (p) => syllables(p).map((s) => s.text).join(' ');
export const plain = (p) => p.toLowerCase().replace(/ü/g, 'v').replace(/[^a-z]/g, '');

/** Letters with the tone the user asked for (0 = any): "xué xi2" → [["x",0],["u",0],["e",2],["x",0],["i",2]] */
export function parseQuery(q) {
  const out = [];
  for (const c of q.toLowerCase().replace(/u:/g, 'ü').normalize('NFD')) {
    const last = out[out.length - 1], mark = '\u0304\u0301\u030c\u0300'.indexOf(c);
    if (/[a-z]/.test(c)) out.push([c, 0]);
    else if (!last) continue;
    else if (mark >= 0) last[1] = mark + 1;
    else if (c === '\u0308' && last[0] === 'u') last[0] = 'v';
    else if (/[1-5]/.test(c)) last[1] = +c;
  }
  return out;
}
/** Does numbered pinyin start with the parsed query, tones included? Returns 0 no, 1 prefix, 2 ends on a syllable, 3 whole word. */
export function matches(p, query) {
  let i = 0;
  for (const s of p.toLowerCase().split(' ')) {
    const tone = +(/[1-5]$/.exec(s)?.[0] ?? 0);
    for (const c of plain(s)) {
      if (i === query.length) return 1;
      if (c !== query[i][0] || (query[i][1] && query[i][1] !== tone)) return 0;
      i++;
    }
    if (i === query.length) return p.toLowerCase().trimEnd().endsWith(s) && plain(p).length === i ? 3 : 2;
  }
  return 0;
}

// Zhuyin, the phonetic letters used in Taiwan. Each pinyin syllable has exactly one spelling.
const INITIALS = Object.entries({ zh: 'ㄓ', ch: 'ㄔ', sh: 'ㄕ', b: 'ㄅ', p: 'ㄆ', m: 'ㄇ', f: 'ㄈ', d: 'ㄉ', t: 'ㄊ', n: 'ㄋ', l: 'ㄌ', g: 'ㄍ', k: 'ㄎ', h: 'ㄏ', j: 'ㄐ', q: 'ㄑ', x: 'ㄒ', r: 'ㄖ', z: 'ㄗ', c: 'ㄘ', s: 'ㄙ' });
const FINALS = { a: 'ㄚ', o: 'ㄛ', e: 'ㄜ', ai: 'ㄞ', ei: 'ㄟ', ao: 'ㄠ', ou: 'ㄡ', an: 'ㄢ', en: 'ㄣ', ang: 'ㄤ', eng: 'ㄥ', er: 'ㄦ', i: 'ㄧ', ia: 'ㄧㄚ', io: 'ㄧㄛ', ie: 'ㄧㄝ', iai: 'ㄧㄞ', iao: 'ㄧㄠ', iu: 'ㄧㄡ', ian: 'ㄧㄢ', in: 'ㄧㄣ', iang: 'ㄧㄤ', ing: 'ㄧㄥ', u: 'ㄨ', ua: 'ㄨㄚ', uo: 'ㄨㄛ', uai: 'ㄨㄞ', ui: 'ㄨㄟ', uan: 'ㄨㄢ', un: 'ㄨㄣ', uang: 'ㄨㄤ', ong: 'ㄨㄥ', ü: 'ㄩ', üe: 'ㄩㄝ', üan: 'ㄩㄢ', ün: 'ㄩㄣ', iong: 'ㄩㄥ' };
const ALONE = { yi: 'i', ya: 'ia', yo: 'io', ye: 'ie', yai: 'iai', yao: 'iao', you: 'iu', yan: 'ian', yin: 'in', yang: 'iang', ying: 'ing', wu: 'u', wa: 'ua', wo: 'uo', wai: 'uai', wei: 'ui', wan: 'uan', wen: 'un', wang: 'uang', weng: 'ong', yu: 'ü', yue: 'üe', yuan: 'üan', yun: 'ün', yong: 'iong', r: 'er' };
const TONES = ['', '', 'ˊ', 'ˇ', 'ˋ', '˙'];
/** "xue2" → "ㄒㄩㄝˊ". Anything that is not a pinyin syllable comes back unchanged. */
export function zhuyin(raw) {
  const [, s, tone] = /^([a-zü]+)([1-5])$/.exec(raw.toLowerCase()) ?? [];
  if (!s) return raw;
  const [a, z] = ALONE[s] ? ['', ''] : INITIALS.find(([k]) => s.startsWith(k)) ?? ['', ''], rest = ALONE[s] ?? s.slice(a.length);
  const f = /^(zh|ch|sh|r|z|c|s)$/.test(a) && rest === 'i' ? '' : FINALS[/^[jqx]$/.test(a) ? rest.replace(/^u/, 'ü') : rest];
  return f === undefined ? raw : tone === '5' ? '˙' + z + f : z + f + TONES[tone];
}
let back;
/** Zhuyin someone typed, as numbered pinyin: "ㄒㄩㄝˊㄒㄧˊ" → "xue2 xi2". A missing tone mark is read as any tone. */
export function fromZhuyin(text) {
  if (!back) { back = new Map(); for (const [a, z] of [['', ''], ...INITIALS]) for (const f of Object.keys(FINALS)) { const s = a ? a + (/^[jqx]$/.test(a) ? f.replace('ü', 'u') : f) : Object.keys(ALONE).find((k) => ALONE[k] === f && k !== 'r') ?? f; back.set(z + FINALS[f], s); } for (const a of ['zh', 'ch', 'sh', 'r', 'z', 'c', 's']) back.set(INITIALS.find((x) => x[0] === a)[1], a + 'i'); }
  const out = []; let i = 0;
  while (i < text.length) {
    const soft = text[i] === '˙'; if (soft) i++;
    let n = Math.min(3, text.length - i); while (n && !back.has(text.slice(i, i + n))) n--;
    if (!n) { i++; continue; }
    const s = back.get(text.slice(i, i + n)), t = 'ˊˇˋ˙'.indexOf(text[i + n] || ' '); i += n;
    out.push(s + (soft ? 5 : t >= 0 ? t + 2 : '')); if (t >= 0) i++;
  }
  return out.join(' ');
}

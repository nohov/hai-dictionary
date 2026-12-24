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

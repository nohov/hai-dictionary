import { parseQuery, plain } from './pinyin.js';

/** Edits between two words, counting swapped neighbours as one. Gives up above max. */
export function distance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let two = [], one = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], two[j - 2] + 1);
      if (row[j] < low) low = row[j];
    }
    if (low > max) return max + 1;
    two = one; one = row;
  }
  return one[b.length];
}
/** Sounds learners and many native speakers mix up: zh/z, ch/c, sh/s, n/l, -ng/-n. */
export const blur = (s) => s.replace(/([zcs])h/g, '$1').replace(/ng/g, 'n').replace(/^l/, 'n').replace(/v/g, 'u');
/** Every syllable shortened to at least its first letter: xh, xhuan and xihuan all fit xi3 huan5. */
export function shortened(p, q) {
  const syl = p.split(' ').map(plain);
  const fits = (k, i) => {
    if (k === syl.length) return i === q.length;
    const s = syl[k]; let n = 0; while (n < s.length && s[n] === q[i + n]) n++;
    for (; n > 0; n--) if (fits(k + 1, i + n)) return true;
    return false;
  };
  return syl.length > 1 && fits(0, 0);
}
/** Characters and pinyin together: "喜huan", "wo爱ni". */
export function mixed(w, q) {
  const parts = q.replace(/\s/g, '').match(/[\u3400-\u9fff\u{20000}-\u{3ffff}]|[^\u3400-\u9fff\u{20000}-\u{3ffff}]+/gu) ?? [], syl = w.p.split(' '), s = [...w.s], t = [...w.t];
  if (syl.length !== s.length) return false;
  let k = 0;
  for (const [i, x] of parts.entries()) {
    if (x === s[k] || x === t[k]) { k++; continue; }
    const want = parseQuery(x); let j = 0; if (!want.length) return false;
    while (j < want.length) {
      if (k >= syl.length) return false;
      const y = plain(syl[k]), tone = +(/[1-5]$/.exec(syl[k])?.[0] ?? 0); let n = 0;
      while (n < y.length && j < want.length && want[j][0] === y[n]) { if (want[j][1] && want[j][1] !== tone) return false; n++; j++; }
      if (!n || (n < y.length && (j < want.length || i < parts.length - 1))) return false;
      k++;
    }
  }
  return true;
}

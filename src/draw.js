// Handwriting matching. Compares each drawn stroke with the reference strokes of about 9,500 characters.
const AB = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
const N = 6;
let refs = null;
export function initShapes(json) {
  const at = Object.fromEntries([...AB].map((c, i) => [c, i]));
  refs = Object.entries(json).map(([char, strokes]) => ({
    char,
    strokes: strokes.map((s) => Float32Array.from(s, (c) => at[c])),
  }));
}
function resample(points) {
  const d = [0];
  for (let i = 1; i < points.length; i++)
    d.push(d[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const out = new Float32Array(N * 2),
    total = d[d.length - 1];
  for (let k = 0, j = 1; k < N; k++) {
    const t = (total * k) / (N - 1);
    while (j < d.length - 1 && d[j] < t) j++;
    const a = points[j - 1] ?? points[0],
      b = points[j] ?? a,
      f = (t - d[j - 1]) / (d[j] - d[j - 1] || 1) || 0;
    out[k * 2] = a[0] + (b[0] - a[0]) * f;
    out[k * 2 + 1] = a[1] + (b[1] - a[1]) * f;
  }
  return out;
}
/** Scale strokes so their bounding box fills a unit square; long thin shapes such as 一 keep their proportions. */
function fit(strokes) {
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const s of strokes)
    for (let i = 0; i < s.length; i += 2) {
      x0 = Math.min(x0, s[i]);
      x1 = Math.max(x1, s[i]);
      y0 = Math.min(y0, s[i + 1]);
      y1 = Math.max(y1, s[i + 1]);
    }
  const big = Math.max(x1 - x0, y1 - y0) || 1,
    w = Math.max(x1 - x0, big / 2.5),
    h = Math.max(y1 - y0, big / 2.5);
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  return strokes.map((s) => {
    const o = new Float32Array(s.length);
    for (let i = 0; i < s.length; i += 2) {
      o[i] = (s[i] - cx) / w;
      o[i + 1] = (s[i + 1] - cy) / h;
    }
    return o;
  });
}
function distance(a, b) {
  let same = 0,
    back = 0;
  for (let i = 0; i < N; i++) {
    const x = a[i * 2],
      y = a[i * 2 + 1],
      j = N - 1 - i;
    same += Math.hypot(x - b[i * 2], y - b[i * 2 + 1]);
    back += Math.hypot(x - b[j * 2], y - b[j * 2 + 1]);
  }
  const ends = (o) =>
    Math.hypot(a[10] - a[0] - o * (b[10] - b[0]), a[11] - a[1] - o * (b[11] - b[1])); // direction and length
  return Math.min(same / N + ends(1) * 0.35, back / N + ends(-1) * 0.35 + 0.08);
}
const MISS = 0.42;
/** Pair strokes, nearest first, so stroke order does not matter. */
function cost(ink, ref) {
  const pairs = [];
  for (let i = 0; i < ink.length; i++)
    for (let j = 0; j < ref.length; j++) {
      const d = distance(ink[i], ref[j]);
      if (d < MISS * 2) pairs.push([d, i, j]);
    }
  pairs.sort((a, b) => a[0] - b[0]);
  const a = new Set(),
    b = new Set();
  let sum = 0;
  for (const [d, i, j] of pairs)
    if (!a.has(i) && !b.has(j)) {
      a.add(i);
      b.add(j);
      sum += d;
    }
  return (
    (sum + (ink.length - a.size + ref.length - b.size) * MISS) / Math.max(ink.length, ref.length)
  );
}
/** Quick first pass: each drawn stroke against its nearest reference stroke, end points only. */
function rough(ink, ref) {
  let sum = 0;
  for (const a of ink) {
    let best = 9;
    for (const b of ref) {
      const d =
        Math.abs(a[0] - b[0]) +
        Math.abs(a[1] - b[1]) +
        Math.abs(a[10] - b[10]) +
        Math.abs(a[11] - b[11]);
      if (d < best) best = d;
      const e =
        Math.abs(a[0] - b[10]) +
        Math.abs(a[1] - b[11]) +
        Math.abs(a[10] - b[0]) +
        Math.abs(a[11] - b[1]) +
        0.2;
      if (e < best) best = e;
    }
    sum += best;
  }
  return sum / ink.length;
}
const KEEP = 250;
/** strokes: [[[x, y], …], …] → best characters first. frequency breaks near ties. */
export function recognize(strokes, frequency = () => 0, limit = 9) {
  if (!refs || !strokes.length) return [];
  const ink = fit(strokes.map(resample)),
    n = ink.length,
    near = [];
  for (const r of refs) {
    const m = r.strokes.length;
    if (m < n - 2) continue;
    if (m <= n + 3)
      near.push([
        rough(ink, (r.full ??= fit(r.strokes))) + Math.abs(m - n) * 0.12,
        r.char,
        r.full,
        0,
      ]);
    if (m > n)
      near.push([
        rough(ink, ((r.part ??= {})[n] ??= fit(r.strokes.slice(0, n)))) + 0.15,
        r.char,
        r.part[n],
        0.04 + Math.min(0.1, (m - n) * 0.012),
      ]); // unfinished character
  }
  const best = new Map();
  for (const [, char, ref, extra] of near.sort((a, b) => a[0] - b[0]).slice(0, KEEP)) {
    const c = cost(ink, ref) + extra - Math.log10(1 + frequency(char)) * 0.012;
    if (c < (best.get(char) ?? 9)) best.set(char, c);
  }
  return [...best]
    .sort((a, b) => a[1] - b[1])
    .slice(0, limit)
    .map((f) => f[0]);
}
/**
 * Joins whole-shape readings with stroke-order fallback.
 * seen: [[text, confidence]] (supports both single characters and multi-character words).
 * opts: number (limit) or { limit, isWord, prefix } for dictionary-aware reranking.
 */
export function blend(seen, strokes, opts = 9) {
  const { limit = 9, isWord, prefix = '' } = typeof opts === 'number' ? { limit: opts } : opts;
  const ranked = seen
    .map(([text, prob]) => {
      let score = prob;
      const multi = [...text].length > 1;
      if (multi && prob >= 0.12 && isWord?.(text)) score = prob * 1.45 + 0.15;
      else if (!multi && prefix && prob >= 0.08 && isWord?.(prefix + text)) score = prob + 0.12;
      return [text, prob, score];
    })
    .sort((a, b) => b[2] - a[2]);

  const hasMulti = ranked[0] && [...ranked[0][0]].length > 1 && ranked[0][1] >= 0.35;
  if (hasMulti) {
    return [...new Set(ranked.filter((x, i) => i === 0 || x[1] >= 0.04).map((x) => x[0]))].slice(
      0,
      Math.min(limit, 5),
    );
  }

  const single = ranked.filter((x) => [...x[0]].length === 1);
  const sure = single.filter((x) => x[1] >= 0.5),
    rest = single.filter((x) => x[1] < 0.5 && x[1] > 0.001),
    out = sure.map((x) => x[0]);
  for (let i = 0; i < limit; i++) out.push(strokes[i], rest[i]?.[0]);
  return [...new Set(out)].filter(Boolean).slice(0, limit);
}

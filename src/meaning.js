/** Search by meaning: "feeling homesick" finds 想家. Each word piece has a list of numbers; a definition is the average of its pieces,
 *  and two texts mean similar things when their averages point the same way. Runs on this computer, nothing is sent anywhere. */
let table, ids, dim, doc, owner, count = 0;
const COMMON = new Set('a an the to of or and in on for with by be is are as at it its that this from used etc e g i esp usu ie eg sb sth'.split(' '));
export function initMeaning(bin, vocab) { table = new Int8Array(bin); ids = new Map(vocab.split('\n').map((x, i) => [x, i])); dim = table.length / ids.size; }
const cache = new Map();
/** WordPiece, the way the model was trained: homesickness is home + ##sick + ##ness. */
function pieces(word) {
  let out = cache.get(word); if (out) return out;
  out = [];
  for (let i = 0; i < word.length;) {
    let n = word.length - i, id;
    for (; n > 0; n--) if ((id = ids.get((i ? '##' : '') + word.slice(i, i + n))) !== undefined) break;
    if (!n) { out = []; break; }
    out.push(id); i += n;
  }
  cache.set(word, out);
  return out;
}
const sum = new Float64Array(1024);
/** Writes the direction of a text into out at position at. False when it has no known words. */
function embed(text, out, at, scale) {
  sum.fill(0, 0, dim); let any = false;
  const words = text.toLowerCase().normalize('NFD').match(/[a-z]+|[0-9]/g) ?? [], main = words.filter((w) => !COMMON.has(w));
  for (const w of main.length ? main : words) for (const id of pieces(w)) { any = true; for (let k = 0, p = id * dim; k < dim; k++) sum[k] += table[p + k]; }
  if (!any) return false;
  let n = 0; for (let k = 0; k < dim; k++) n += sum[k] * sum[k];
  n = scale / Math.sqrt(n || 1); for (let k = 0; k < dim; k++) out[at + k] = Math.max(-127, Math.min(127, Math.round(sum[k] * n)));
  return true;
}
/** texts: the definitions of word i, joined by "/". Every separate meaning gets its own direction. */
export function indexMeaning(texts, first = 0) {
  const all = []; texts.forEach((t, i) => { for (const g of t ? t.split('/').slice(0, 6) : []) if (/[a-z]{2}/i.test(g) && !g.startsWith('CL:')) all.push([i + first, g.replace(/\[[^\]]*\]/g, '').slice(0, 160)]); });
  doc = new Int8Array(all.length * dim); owner = new Uint32Array(all.length); count = 0;
  for (const [i, g] of all) if (embed(g, doc, count * dim, 400)) owner[count++] = i;
  return count;
}
/** The words closest in meaning: [[word number, closeness 0 to 1], ...], best first. */
export function near(text, limit = 60) {
  const q = new Float32Array(dim), real = (text.toLowerCase().match(/[a-z]{3,}/g) ?? []).some((w) => pieces(w).length === 1); // letters mashed together mean nothing
  if (!count || !real || !embed(text, q, 0, 400)) return [];
  const best = new Map(), score = new Float32Array(count);
  for (let i = 0, p = 0; i < count; i++) { let s = 0; for (let k = 0; k < dim; k += 4, p += 4) s += doc[p] * q[k] + doc[p + 1] * q[k + 1] + doc[p + 2] * q[k + 2] + doc[p + 3] * q[k + 3]; score[i] = s / 160000; }
  const floor = Float32Array.from(score).sort()[Math.max(0, count - limit * 4)];
  for (let i = 0; i < count; i++) if (score[i] >= floor && score[i] > (best.get(owner[i]) ?? 0)) best.set(owner[i], score[i]);
  return [...best].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

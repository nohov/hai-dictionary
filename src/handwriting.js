import { blend, recognize } from './draw.js';

function isWideMulti(ink) {
  if (ink.length < 3) return false;
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const s of ink)
    for (const [x, y] of s) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  return (x1 - x0) / Math.max(y1 - y0, 1) > 1.45;
}

/** Whole-shape reading in a worker (single chars and multi-char words), plus stroke matching for unfinished/rare single chars. */
export function handwriting(start, base) {
  let worker,
    asked = 0;
  const waiting = new Map();
  const ask = (ink) =>
    new Promise((done) => {
      if (!worker) {
        worker = start();
        worker.onmessage = ({ data }) => {
          waiting.get(data.id)?.(data.hits);
          waiting.delete(data.id);
        };
        worker.onerror = () => {
          waiting.forEach((f) => f([]));
          waiting.clear();
          worker = null;
        };
      }
      waiting.set(++asked, done);
      worker.postMessage({ id: asked, ink, base });
    });
  let latest = 0;
  return (ink, frequency, show, opts = {}) => {
    const me = ++latest;
    const wide = isWideMulti(ink);
    const strokes = wide ? [] : recognize(ink, frequency);
    const late = !wide && ink.length && setTimeout(() => me === latest && show(strokes), 400);
    if (!ink.length) show([]);
    ask(ink).then((seen) => {
      clearTimeout(late);
      if (me === latest && ink.length) show(blend(seen, strokes, opts));
    }); // an empty drawing still loads the reader
  };
}

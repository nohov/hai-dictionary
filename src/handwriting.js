import { blend, recognize } from './draw.js';
/** Whole-shape reading in a worker, plus stroke matching for unfinished and rare characters. Returns read(ink, frequency, show); show can run twice while the reader is still loading. */
export function handwriting(start, base) {
  let worker, asked = 0; const waiting = new Map();
  const ask = (ink) => new Promise((done) => {
    if (!worker) { worker = start(); worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data.hits); waiting.delete(data.id); }; worker.onerror = () => { waiting.forEach((f) => f([])); waiting.clear(); worker = null; }; }
    waiting.set(++asked, done); worker.postMessage({ id: asked, ink, base });
  });
  let latest = 0;
  return (ink, frequency, show) => {
    const me = ++latest, strokes = recognize(ink, frequency), late = ink.length && setTimeout(() => me === latest && show(strokes), 400);
    if (!ink.length) show([]);
    ask(ink).then((seen) => { clearTimeout(late); if (me === latest && ink.length) show(blend(seen, strokes)); }); // an empty drawing still loads the reader
  };
}

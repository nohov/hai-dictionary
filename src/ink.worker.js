import { initInk, readInk } from './ink.js';
// Reads handwriting away from the page, so drawing never stutters
let ready;
const open = async (base) => { const get = async (n) => { const r = await fetch(base + n); if (!r.ok) throw new Error(n); return r; }; const [model, list] = await Promise.all([get('ink.onnx').then((r) => r.arrayBuffer()), get('ink.txt').then((r) => r.text())]); await initInk(new Uint8Array(model), list); };
let line = Promise.resolve(); // one at a time
onmessage = ({ data: { base, id, ink } }) => { line = line.then(async () => { try { await (ready ??= open(base)); postMessage({ id, hits: ink.length ? await readInk(ink) : [] }); } catch (e) { ready = null; console.warn('Handwriting:', e.message); postMessage({ id, hits: [] }); } }); };

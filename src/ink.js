// Reads a drawn character by its whole shape, so joined strokes, stroke order and stroke count do not matter.
// The model is PP-OCRv5 (PaddleOCR, Apache-2.0), cut down by scripts/build-ink.py.
import * as ort from 'onnxruntime-web/wasm';
const H = 48, W = 96, PEN = 2.5;
let session, chars;
export async function initInk(model, list, wasm) {
  ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error'; if (wasm) ort.env.wasm.wasmBinary = wasm;
  session = await ort.InferenceSession.create(model); chars = [...list];
}
/** Draws the strokes as black lines on white, centred, the way the model was trained to see text. */
function paint(strokes, pad, out, at) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const s of strokes) for (const [x, y] of s) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const k = (H - 2 * pad) / Math.max(x1 - x0, y1 - y0, 1), ink = new Float32Array(W * H), r = PEN / 2 + 0.5;
  for (const s of strokes) {
    let a = null;
    for (const [i, p] of s.entries()) {
      const b = [(p[0] - (x0 + x1) / 2) * k + W / 2, (p[1] - (y0 + y1) / 2) * k + H / 2], from = a ?? b, dx = b[0] - from[0], dy = b[1] - from[1], len = dx * dx + dy * dy;
      if (a && len < 0.5 && i < s.length - 1) continue; // a mouse reports far more points than the picture can show
      for (let y = Math.max(0, Math.floor(Math.min(from[1], b[1]) - r)); y <= Math.min(H - 1, Math.max(from[1], b[1]) + r); y++) for (let x = Math.max(0, Math.floor(Math.min(from[0], b[0]) - r)); x <= Math.min(W - 1, Math.max(from[0], b[0]) + r); x++) {
        const t = len ? Math.max(0, Math.min(1, ((x + 0.5 - from[0]) * dx + (y + 0.5 - from[1]) * dy) / len)) : 0;
        const v = r - Math.hypot(x + 0.5 - from[0] - t * dx, y + 0.5 - from[1] - t * dy); if (v > ink[y * W + x]) ink[y * W + x] = Math.min(1, v);
      }
      a = b;
    }
  }
  for (let c = 0; c < 3; c++) for (let i = 0; i < ink.length; i++) out[at + c * W * H + i] = 1 - 2 * ink[i];
}
/** strokes: [[[x, y], …], …] → [[character, how sure from 0 to 1], …], best first. */
export async function readInk(strokes, limit = 9) {
  const size = 3 * W * H, x = new Float32Array(size * 2); paint(strokes, 4, x, 0); paint(strokes, 8, x, size); // two sizes: slightly better than one
  const { data, dims } = Object.values(await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', x, [2, 3, H, W]) }))[0], n = dims[2], best = new Float32Array(n);
  for (let i = 0; i < data.length; i++) if (data[i] > best[i % n]) best[i % n] = data[i];
  return [...best.keys()].slice(1).sort((a, b) => best[b] - best[a]).slice(0, limit).map((i) => [chars[i - 1], best[i]]); // 0 means "nothing here"
}

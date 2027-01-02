// Reads a drawn character OR a whole multi-character word by its shape, so joined strokes,
// stroke order, and stroke count do not matter.
// The model is PP-OCRv5 (PaddleOCR, Apache-2.0), cut down by scripts/build-ink.py.
import * as ort from 'onnxruntime-web/wasm';

const H = 48;
const PEN = 2.5;
let session;
let chars;

export async function initInk(model, list, wasm) {
  ort.env.wasm.numThreads = 1;
  ort.env.logLevel = 'error';
  if (wasm) ort.env.wasm.wasmBinary = wasm;
  session = await ort.InferenceSession.create(model);
  chars = [...list];
}

function bounds(strokes) {
  let x0 = 1e9;
  let y0 = 1e9;
  let x1 = -1e9;
  let y1 = -1e9;
  for (const s of strokes) {
    for (const [x, y] of s) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return { x0, y0, x1, y1, bw: Math.max(x1 - x0, 1), bh: Math.max(y1 - y0, 1) };
}

/** Draws the strokes as black lines on white, centred, the way the model was trained to see text. */
function paint(strokes, box, pad, W, out, at) {
  const { x0, y0, x1, y1, bw, bh } = box;
  const wide = strokes.length > 1 && bw / bh > 1.55;
  let k = wide ? (H - 2 * pad) / bh : (H - 2 * pad) / Math.max(bw, bh);
  if (bw * k + 2 * pad > W) k = (W - 2 * pad) / bw;

  const ink = new Float32Array(W * H);
  const r = PEN / 2 + 0.5;
  for (const s of strokes) {
    let a = null;
    for (const [i, p] of s.entries()) {
      const b = [(p[0] - (x0 + x1) / 2) * k + W / 2, (p[1] - (y0 + y1) / 2) * k + H / 2];
      const from = a ?? b;
      const dx = b[0] - from[0];
      const dy = b[1] - from[1];
      const len = dx * dx + dy * dy;
      if (a && len < 0.5 && i < s.length - 1) continue;
      for (
        let y = Math.max(0, Math.floor(Math.min(from[1], b[1]) - r));
        y <= Math.min(H - 1, Math.max(from[1], b[1]) + r);
        y++
      ) {
        for (
          let x = Math.max(0, Math.floor(Math.min(from[0], b[0]) - r));
          x <= Math.min(W - 1, Math.max(from[0], b[0]) + r);
          x++
        ) {
          const t = len
            ? Math.max(0, Math.min(1, ((x + 0.5 - from[0]) * dx + (y + 0.5 - from[1]) * dy) / len))
            : 0;
          const v = r - Math.hypot(x + 0.5 - from[0] - t * dx, y + 0.5 - from[1] - t * dy);
          if (v > ink[y * W + x]) ink[y * W + x] = Math.min(1, v);
        }
      }
      a = b;
    }
  }
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < ink.length; i++) out[at + c * W * H + i] = 1 - 2 * ink[i];
  }
}

const logAdd = (a, b) =>
  a === -Infinity
    ? b
    : b === -Infinity
      ? a
      : a > b
        ? a + Math.log1p(Math.exp(b - a))
        : b + Math.log1p(Math.exp(a - b));

/** CTC prefix beam search over one [T, V] probability slice -> [[text, prob], ...]. */
function ctcBeam(data, baseOffset, T, V, beamWidth = 12, topK = 6) {
  let beams = new Map([['', [0, -Infinity]]]);
  for (let t = 0; t < T; t++) {
    const off = baseOffset + t * V;
    const top = [];
    for (let c = 1; c < V; c++) {
      const p = data[off + c];
      if (p < 0.005) continue;
      if (top.length < topK) {
        top.push([c, p]);
        top.sort((a, b) => b[1] - a[1]);
      } else if (p > top[top.length - 1][1]) {
        top[top.length - 1] = [c, p];
        top.sort((a, b) => b[1] - a[1]);
      }
    }
    const pBlank = Math.log(Math.max(data[off], 1e-9));
    const next = new Map();
    const add = (str, pb, pnb) => {
      const cur = next.get(str);
      if (!cur) next.set(str, [pb, pnb]);
      else {
        cur[0] = logAdd(cur[0], pb);
        cur[1] = logAdd(cur[1], pnb);
      }
    };
    for (const [str, [pb, pnb]] of beams) {
      const pTot = logAdd(pb, pnb);
      add(str, pTot + pBlank, -Infinity);
      const lastChar = str ? [...str].at(-1) : '';
      for (const [c, prob] of top) {
        const ch = chars[c - 1];
        const lp = Math.log(Math.max(prob, 1e-9));
        if (ch === lastChar) {
          add(str, -Infinity, pnb + lp);
          add(str + ch, -Infinity, pb + lp);
        } else {
          add(str + ch, -Infinity, pTot + lp);
        }
      }
    }
    beams = new Map(
      [...next.entries()]
        .sort((a, b) => logAdd(b[1][0], b[1][1]) - logAdd(a[1][0], a[1][1]))
        .slice(0, beamWidth),
    );
  }
  return [...beams.entries()]
    .filter(([s]) => s.length > 0)
    .map(([s, [pb, pnb]]) => [s, Math.exp(logAdd(pb, pnb))])
    .sort((a, b) => b[1] - a[1]);
}

/** strokes: [[[x, y], …], …] → [[text, confidence], …], best first. Supports single chars and multi-char words. */
export async function readInk(strokes, limit = 9) {
  const box = bounds(strokes);
  const wide = strokes.length > 1 && box.bw / box.bh > 1.55;
  const targetW = wide
    ? Math.min(384, Math.max(96, Math.ceil(((box.bw * (H - 8)) / box.bh + 16) / 16) * 16))
    : 96;

  const size = 3 * targetW * H;
  const x = new Float32Array(size * 2);
  paint(strokes, box, 4, targetW, x, 0);
  paint(strokes, box, 8, targetW, x, size);

  const { data, dims } = Object.values(
    await session.run({
      [session.inputNames[0]]: new ort.Tensor('float32', x, [2, 3, H, targetW]),
    }),
  )[0];
  const [, T, V] = dims;
  const stride = T * V;

  if (wide) {
    // Combine CTC beam search across both padding scales for genuinely wide multi-char drawings.
    const scores = new Map();
    for (let b = 0; b < 2; b++) {
      for (const [text, prob] of ctcBeam(data, b * stride, T, V)) {
        scores.set(text, Math.max(scores.get(text) ?? 0, prob));
      }
    }
    const sorted = [...scores.entries()].sort((a, b) => b[1] - a[1]);
    // Only return multi-character mode if the model itself strongly sees 2+ characters (not 二/三).
    if (sorted[0] && [...sorted[0][0]].length > 1 && sorted[0][1] >= 0.35) {
      return sorted
        .filter(([s, p], i) => i === 0 || ([...s].length > 1 && p >= 0.04))
        .slice(0, Math.min(limit, 5));
    }
  }

  // Single-character mode: peak single-character logits only (zero multi-character radical splits like 女子/日月).
  const best = new Float32Array(V);
  for (let i = 0; i < data.length; i++) {
    const c = i % V;
    if (data[i] > best[c]) best[c] = data[i];
  }
  return [...best.keys()]
    .slice(1)
    .sort((a, b) => best[b] - best[a])
    .slice(0, limit)
    .map((i) => [chars[i - 1], best[i]]);
}

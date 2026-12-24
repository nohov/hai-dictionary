(() => {
  const HAN = /[\u3400-\u9fff]/;
  let on = true, box = null, root = null, mark = null, shown = null, last = '', asked = 0, timer = 0;
  chrome.storage.local.get('off').then((v) => { on = !v.off; });
  chrome.storage.onChanged.addListener((c) => { if (c.off) { on = !c.off.newValue; if (!on) hide(); } });

  const CSS_TEXT = `:host{all:initial}.p{position:fixed;z-index:2147483647;width:max-content;max-width:min(340px,92vw);max-height:300px;overflow:auto;box-sizing:border-box;padding:12px 14px;border-radius:9px;border:1px solid #dcdcdc;background:#fff;color:#1a1a1a;font:14px/1.5 -apple-system,"Segoe UI",sans-serif;box-shadow:0 6px 24px #0003}
  .w+.w{margin-top:10px;padding-top:10px;border-top:1px solid #e8e8e8}.h{display:flex;flex-wrap:wrap;gap:0 10px;align-items:baseline}.c{font-size:26px;line-height:1.3;font-family:"PingFang SC","Microsoft YaHei",sans-serif}.a{color:#5c5c61;font-size:17px}.t1{color:#c62828}.t2{color:#197030}.t3{color:#1f4fd1}.t4{color:#8224a8}.t5,.t0{color:#5c5c61}
  button{font:inherit;font-size:13px;margin:6px 8px 0 0;padding:3px 10px;border:0;border-radius:3px;background:#e8e8e8;color:inherit;cursor:pointer}button.b{background:#0052d9;color:#fff}button:focus-visible{outline:2px solid #0052d9;outline-offset:2px}.m{position:fixed;z-index:2147483646;pointer-events:none;background:#0052d933;border-radius:2px}
  @media(prefers-color-scheme:dark){.p{background:#242424;color:#f2f2f2;border-color:#4b4b4b}.w+.w{border-color:#393939}.a,.t5,.t0{color:#b4b4ba}.t1{color:#ff8a82}.t2{color:#5ccb78}.t3{color:#8ab4ff}.t4{color:#d69bff}button{background:#393939}}`;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  function hide() { box?.remove(); box = root = shown = mark = null; last = ''; asked++; }

  async function save(i = 0) {
    const w = shown?.words[i]; if (!w) return;
    const saved = await chrome.runtime.sendMessage({ type: 'save', word: { id: w.id, s: w.s, d: w.d } }).catch(() => null);
    if (saved === null || !shown) return;
    w.saved = saved; draw();
  }
  function draw() {
    const { words, range } = shown;
    if (!box) { box = el('div'); root = box.attachShadow({ mode: 'closed' }); (document.body ?? document.documentElement).append(box); }
    const style = el('style'); style.textContent = CSS_TEXT;
    const p = el('div', 'p'); p.setAttribute('role', 'status');
    words.forEach((w, i) => {
      const d = el('div', 'w'), h = el('div', 'h'), py = el('span'), b = el('button', w.saved ? '' : 'b', w.saved ? 'Saved' : i ? 'Save' : 'Save (S)');
      h.append(el('span', 'c', w.s)); if (w.t !== w.s) h.append(el('span', 'a', w.t));
      for (const s of w.py) py.append(el('span', `t${s.tone}`, `${s.text} `));
      b.onclick = () => save(i);
      h.append(py); d.append(h, el('div', '', w.d), b); p.append(d);
    });
    mark = [...range.getClientRects()].map((r) => { const m = el('div', 'm'); Object.assign(m.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` }); return m; });
    root.replaceChildren(style, ...mark, p);
    const r = range.getBoundingClientRect(), size = p.getBoundingClientRect(), below = r.bottom + 6 + size.height < innerHeight;
    p.style.left = `${Math.max(8, Math.min(r.left, innerWidth - size.width - 8))}px`;
    p.style.top = `${below ? r.bottom + 6 : Math.max(8, r.top - size.height - 6)}px`;
    shown.area = p.getBoundingClientRect();
  }
  // shortcut: looks inside one text node, so a word split by a link or bold text is seen as two. Join nodes if that proves common.
  function under(x, y) {
    const at = document.caretPositionFromPoint?.(x, y), node = at?.offsetNode;
    if (node?.nodeType !== 3) return null;
    for (const i of [at.offset, at.offset - 1]) {
      if (i < 0 || i >= node.length || !HAN.test(node.data[i])) continue;
      const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + 1);
      const b = r.getBoundingClientRect();
      if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) return { node, i };
    }
    return null;
  }
  async function look(x, y) {
    if (shown) { const a = shown.area, r = shown.range.getBoundingClientRect(); // room to move from the word into the panel
      if (x >= Math.min(a.left, r.left) - 4 && x <= a.right + 4 && y >= Math.min(a.top, r.top) && y <= Math.max(a.bottom, r.bottom) && !(y >= r.top && y <= r.bottom)) return; }
    const hit = under(x, y);
    if (!hit) return shown ? hide() : undefined;
    const from = Math.max(0, hit.i - 40), text = hit.node.data.slice(from, hit.i + 40), id = `${hit.i}|${text}`;
    if (id === last) return;
    last = id;
    const mine = ++asked, found = await chrome.runtime.sendMessage({ type: 'find', text, i: hit.i - from }).catch(() => null);
    if (mine !== asked) return;
    if (!found || !hit.node.isConnected || hit.node.length < from + found.at + found.n) return hide();
    const range = document.createRange(); range.setStart(hit.node, from + found.at); range.setEnd(hit.node, from + found.at + found.n);
    shown = { words: found.words, range }; draw();
  }
  addEventListener('mousemove', (e) => { if (!on || e.buttons) return; clearTimeout(timer); timer = setTimeout(look, 60, e.clientX, e.clientY); }, { passive: true });
  addEventListener('scroll', () => { if (shown) hide(); }, { passive: true, capture: true });
  addEventListener('keydown', (e) => {
    if (!shown || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.composedPath()[0], typing = t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
    if (e.key === 'Escape') hide();
    else if (e.key.toLowerCase() === 's' && !typing) { e.preventDefault(); e.stopImmediatePropagation(); save(); }
  }, true);
})();

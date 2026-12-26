import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, Dialog, Input, Popup, Radio, RadioGroup, Select, Slider, Switch, Textarea } from 'tdesign-react';
import { ChevronLeftIcon, DeleteIcon, FileIcon } from 'tdesign-icons-react';
import { isHan, lookup, segment, sentenceAt } from './dict.js';
import { paragraphs, readFile } from './files.js';
import { docs, set, useStore } from './store.js';
import { Entry, fail, reading, undoable, useStatus } from './ui.jsx';

const tokens = (text) => { let i = 0; return segment(text).map((x) => ({ x, i: (i += x.length) - x.length })); };
function step(paras, sel, dir) {
  for (let p = sel.p; p >= 0 && p < paras.length; p += dir) {
    const all = tokens(paras[p]).filter((t) => isHan(t.x) && lookup(t.x).length);
    const hit = p !== sel.p ? all.at(dir > 0 ? 0 : -1) : dir > 0 ? all.find((t) => t.i >= sel.i + sel.n) : all.findLast((t) => t.i < sel.i);
    if (hit) return { p, i: hit.i, n: hit.x.length };
  }
  return sel;
}
function stretch(text, sel, dir) {
  for (let n = sel.n + dir; n > 0 && n <= 12 && sel.i + n <= text.length; n += dir) if (lookup(text.slice(sel.i, sel.i + n)).length) return { ...sel, n };
  return sel;
}
/** Text nodes of a paragraph, without the pinyin above it. */
function pieces(el) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, (n) => (n.parentElement.tagName === 'RT' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)), out = [];
  for (let at = 0, n; (n = walk.nextNode()); at += n.length) out.push([n, at]);
  return out;
}
/** One range per text node, so marks never cover the pinyin. */
const rangesOf = (parts, i, n) => parts.filter(([node, at]) => at < i + n && at + node.length > i).map(([node, at]) => { const r = new Range(); r.setStart(node, Math.max(0, i - at)); r.setEnd(node, Math.min(node.length, i + n - at)); return r; });
const Para = memo(({ text, list, show }) => <p>{!show ? text : list.map(({ x, i }) => {
  const [w] = isHan(x) ? lookup(x) : [], s = w && show(x) ? reading(w).list : [], chars = [...x];
  return chars.length === s.length ? chars.map((c, k) => <ruby key={i + k}>{c}<rt className={`t${s[k].tone}`}>{s[k].text}</rt></ruby>) : x;
})}</p>);
const AROUND = 6;
function Doc({ doc, onBack, onSelect }) {
  const { readerSize, readerPinyin, marks, hsk, script } = useStore('settings'), status = useStatus(), marked = useStore('known'), [options, setOptions] = useState(false);
  const box = useRef(null), [sel, setSel] = useState(null), [word, setWord] = useState(null), [view, setView] = useState([0, 20]), timer = useRef(0), frame = useRef(0), cache = useRef(new Map()), place = useRef(doc.pos);
  const put = (k) => (v) => set('settings', (s) => ({ ...s, [k]: v }));
  const split = (p) => { if (!cache.current.has(p)) cache.current.set(p, tokens(doc.paras[p])); return cache.current.get(p); };
  const real = (t) => isHan(t.x) && lookup(t.x).length > 0;
  const sentence = sel && sentenceAt(doc.paras[sel.p], sel.i);
  const choose = (s) => { setSel(s); const [w] = lookup(doc.paras[s.p].slice(s.i, s.i + s.n)); setWord(w); onSelect(w, sentenceAt(doc.paras[s.p], s.i)); };
  // Only the paragraphs on screen are split, marked and given pinyin, so a whole book opens at once
  const look = () => {
    const all = box.current?.children; if (!all?.length) return;
    const { top, bottom } = box.current.getBoundingClientRect(), first = (test) => { let a = 0, b = all.length - 1; while (a < b) { const m = (a + b) >> 1; if (test(all[m].getBoundingClientRect())) b = m; else a = m + 1; } return a; };
    const next = [first((r) => r.bottom > top + 10), first((r) => r.bottom > bottom)];
    place.current = next[0];
    setView((v) => (v[0] === next[0] && v[1] === next[1] ? v : next));
  };
  useEffect(() => { if (doc.pos) box.current.children[doc.pos]?.scrollIntoView(); box.current.focus({ preventScroll: true }); look(); const seen = new ResizeObserver(look); seen.observe(box.current); return () => { seen.disconnect(); onSelect(null); if (doc.pos !== place.current) { doc.pos = place.current; docs.put(doc).catch(fail); } clearTimeout(timer.current); cancelAnimationFrame(frame.current); for (const n of ['word', 'new', 'learning']) CSS.highlights?.delete(n); }; }, [doc]);
  useEffect(look, [readerSize, readerPinyin]);
  const show = useMemo(() => (readerPinyin === 'all' ? () => true : (x) => status(x) !== 'known'), [readerPinyin, status]);
  const inView = (p) => p >= view[0] - AROUND && p <= view[1] + AROUND;
  const seen = useMemo(() => { const n = { all: 0, known: 0 }; for (let p = view[0]; p <= Math.min(view[1], doc.paras.length - 1); p++) for (const t of split(p)) if (real(t)) { n.all++; if (status(t.x) === 'known') n.known++; } return n; }, [view, status, doc]);
  useEffect(() => {
    const groups = { new: new Highlight(), learning: new Highlight() };
    if (marks) for (let p = Math.max(0, view[0] - AROUND); p <= Math.min(view[1] + AROUND, doc.paras.length - 1); p++) { const parts = pieces(box.current.children[p]); for (const t of split(p)) if (real(t)) { const g = groups[status(t.x)]; if (g) rangesOf(parts, t.i, t.x.length).forEach((r) => g.add(r)); } }
    for (const n in groups) CSS.highlights?.set(n, groups[n]);
  }, [view, status, marks, readerPinyin, doc]);
  useEffect(() => {
    if (!sel) return;
    const all = rangesOf(pieces(box.current.children[sel.p]), sel.i, sel.n), [r] = all, h = new Highlight(...all); h.priority = 1;
    CSS.highlights?.set('word', h);
    const a = r.getBoundingClientRect(), b = box.current.getBoundingClientRect();
    if (a.top < b.top + 20 || a.bottom > b.bottom - 20) box.current.scrollBy(0, a.top - b.top - b.height / 3);
  }, [sel, view, readerPinyin, status]);
  const click = (e) => {
    const at = document.caretPositionFromPoint(e.clientX, e.clientY), from = at?.offsetNode, el = from?.parentElement;
    const para = el?.closest('.text > p');
    if (!para || !getSelection().isCollapsed) return;
    const p = [...box.current.children].indexOf(para), parts = pieces(para), rt = el.tagName === 'RT';
    const node = rt ? el.parentElement.firstChild : from, hit = parts.find(([n]) => n === node); if (!hit) return;
    let i = rt ? 0 : at.offset;
    if (i > 0) { const r = new Range(); r.setStart(node, i - 1); r.setEnd(node, i); const c = r.getBoundingClientRect(); if (e.clientX <= c.right && e.clientX >= c.left) i--; } // the caret rounds to the nearer side
    const t = split(p).find((x) => hit[1] + i >= x.i && hit[1] + i < x.i + x.x.length);
    if (t && real(t)) choose({ p, i: t.i, n: t.x.length });
  };
  const keys = (e) => {
    const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!dir || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    if (!sel) return choose(step(doc.paras, { p: view[0], i: 0, n: 0 }, 1));
    choose(e.shiftKey ? stretch(doc.paras[sel.p], sel, dir) : step(doc.paras, sel, dir));
  };
  const scrolled = () => {
    cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(look);
    clearTimeout(timer.current); timer.current = setTimeout(() => { doc.pos = place.current; docs.put(doc).catch(fail); }, 400);
  };
  const panel = <div className="settings view">
    <div className="set"><span>Text size</span><Slider min={16} max={40} value={readerSize} onChange={put('readerSize')} /></div>
    <div className="set"><span>Pronunciation above</span><RadioGroup variant="default-filled" value={readerPinyin} onChange={put('readerPinyin')}><Radio.Button value="off">Off</Radio.Button><Radio.Button value="new">Not known</Radio.Button><Radio.Button value="all">All</Radio.Button></RadioGroup></div>
    <div className="set"><span>Mark words I don’t know</span><Switch size="large" aria-label="Mark words I don’t know" value={marks} onChange={put('marks')} /></div>
    <div className="set"><span>I already know HSK words up to</span><Select style={{ width: 110 }} value={hsk} onChange={put('hsk')} options={[0, 1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: n, label: n === 0 ? 'None' : n === 7 ? 'All' : `HSK ${n}` }))} /></div>
    <p className="legend"><span className="k new">New</span><span className="k learning">Saved, still learning</span><span>Plain: known</span></p>
  </div>;
  return <div className="reader"><section>
    <div className="rbar"><Button className="back" aria-label="Documents" variant="text" theme="default" icon={<ChevronLeftIcon />} onClick={onBack}>Documents</Button><strong>{doc.title}</strong>{seen.all > 0 && (hsk || Object.keys(marked).length ? <span className="dim">{Math.round((seen.known / seen.all) * 100)}% known<span className="wide"> on this page</span></span> : <Button theme="primary" variant="text" onClick={() => setOptions(true)}>Set your level</Button>)}<Popup trigger="click" placement="bottom-right" visible={options} onVisibleChange={setOptions} content={panel}><Button theme="default">View</Button></Popup></div>
    <div className="text" ref={box} tabIndex={0} role="document" aria-label={doc.title} data-pinyin={readerPinyin !== 'off' || undefined} lang={script === 'trad' ? 'zh-Hant' : 'zh-Hans'} style={{ fontSize: readerSize }} onClick={click} onKeyDown={keys} onScroll={scrolled}>{doc.paras.map((p, i) => { const on = readerPinyin !== 'off' && inView(i); return <Para key={i} text={p} list={on ? split(i) : null} show={on ? show : null} />; })}</div>
  </section><aside className="scroll" aria-live="polite">{word ? <Entry w={word} sentence={sentence} onOpen={(w) => { setWord(w); onSelect(w, sentence); }} compact /> : <p className="dim pad16">Click a word to look it up.</p>}</aside></div>;
}
let last = null; // the open document, kept while you visit other screens
export default function Reader({ onSelect, opener }) {
  const [list, setList] = useState(null), [doc, setDoc] = useState(last), [paste, setPaste] = useState(null), [busy, setBusy] = useState(false), file = useRef(null);
  const refresh = () => docs.all().then((d) => setList(d.sort((a, b) => b.at - a.at)), fail);
  useEffect(() => { last = doc; refresh(); }, [doc]);
  opener.current = () => file.current.click();
  const add = async ({ title, paras }) => { const d = { id: crypto.randomUUID(), title, paras, pos: 0, at: Date.now() }; await docs.put(d); setDoc(d); };
  const open = async (f) => { if (!f) return; setBusy(true); try { await add(await readFile(f)); } catch (e) { fail(e); } finally { setBusy(false); file.current.value = ''; } };
  const input = <input ref={file} type="file" hidden accept=".txt,.md,.pdf,.epub,.docx" onChange={(e) => open(e.target.files[0])} />;
  if (doc) return <>{input}<Doc key={doc.id} doc={doc} onSelect={onSelect} onBack={() => setDoc(null)} /></>;
  return <div className="page scroll" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); open(e.dataTransfer.files[0]); }}>{input}
    <div className="title"><h2>Reader</h2>{list?.length > 0 && <div className="btns"><Button size="large" loading={busy} onClick={() => file.current.click()}>Open file</Button><Button size="large" theme="default" onClick={() => setPaste({ title: '', text: '' })}>Paste text</Button></div>}</div>
    {list?.length === 0 && <div className="blank"><h2>Read something in Chinese</h2><p className="dim">Open or drop a TXT, PDF, EPUB or Word file. Click any word to look it up.</p><div className="btns"><Button size="large" loading={busy} onClick={() => file.current.click()}>Open file</Button><Button size="large" theme="default" onClick={() => setPaste({ title: '', text: '' })}>Paste text</Button></div></div>}
    {list?.length > 0 && <Card>{list.map((d) => <div className="doc" key={d.id}><Button block variant="text" theme="default" icon={<FileIcon />} onClick={() => { const x = { ...d, at: Date.now() }; docs.put(x).catch(fail); setDoc(x); }}><span className="lbl2">{d.title}</span></Button><Button variant="text" theme="default" shape="square" aria-label={`Remove ${d.title}`} icon={<DeleteIcon />} onClick={() => docs.remove(d.id).then(() => { refresh(); undoable('Document removed from Hai', () => docs.put(d).then(refresh, fail)); }, fail)} /></div>)}</Card>}
    {paste && <Dialog visible header="Paste text" confirmBtn={{ content: 'Read', disabled: !paste.text.trim() }} cancelBtn="Cancel" onClose={() => setPaste(null)} onConfirm={() => { const paras = paragraphs(paste.text); setPaste(null); add({ title: paste.title.trim() || paras[0].slice(0, 16), paras }).catch(fail); }}>
      <div className="stack"><Input value={paste.title} onChange={(title) => setPaste((p) => ({ ...p, title }))} placeholder="Title (optional)" /><Textarea value={paste.text} onChange={(text) => setPaste((p) => ({ ...p, text }))} autosize={{ minRows: 8, maxRows: 14 }} placeholder="Chinese text" /></div></Dialog>}
  </div>;
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Input, RadioGroup, Radio } from 'tdesign-react';
import { CloseIcon } from 'tdesign-icons-react';
import { byParts, charFreq, D, PART_TILES } from './dict.js';
import { handwriting } from './handwriting.js';
import { K } from './ui.jsx';

const read = handwriting(() => new Worker(new URL('./ink.worker.js', import.meta.url), { type: 'module' }), new URL('data/', document.baseURI).href);
export default function Find({ onPick, onClose }) {
  const [mode, setMode] = useState('draw'), [ink, setInk] = useState([]), [parts, setParts] = useState('');
  const pad = useRef(null), live = useRef(null), root = useRef(null);
  const [drawn, setDrawn] = useState([]), made = useMemo(() => byParts(parts), [parts]), found = mode === 'draw' ? drawn : made;
  useEffect(() => { let live = true; read(ink, charFreq, (x) => live && setDrawn(x)); return () => { live = false; }; }, [ink]);
  useEffect(() => { (mode === 'draw' ? pad.current : root.current.querySelector('input[type=text]'))?.focus(); }, [mode]);
  const pick = (c) => { onPick(c); setInk([]); setParts(''); };
  const at = (e) => { const b = pad.current.getBoundingClientRect(); return [(e.clientX - b.left) * 240 / b.width, (e.clientY - b.top) * 240 / b.height]; };
  const d = (s) => 'M' + s.map((p) => p.join(' ')).join('L') + (s.length === 1 ? 'l.1 0' : '');
  const down = (e) => { if (e.button) return; pad.current.setPointerCapture(e.pointerId); live.current = { points: [at(e)], el: pad.current.querySelector('.live') }; live.current.el.setAttribute('d', d(live.current.points)); };
  const move = (e) => { if (!live.current) return; for (const x of e.nativeEvent.getCoalescedEvents?.() ?? [e]) live.current.points.push(at(x)); live.current.el.setAttribute('d', d(live.current.points)); };
  const up = () => { if (!live.current) return; const { points, el } = live.current; live.current = null; el.setAttribute('d', ''); setInk((s) => [...s, points]); };
  const keys = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
    if (mode === 'draw' && e.target === pad.current) {
      if (e.key === 'Backspace') { e.preventDefault(); setInk((s) => s.slice(0, -1)); }
      else if (/^[1-9]$/.test(e.key) && !e.metaKey && !e.ctrlKey && found[e.key - 1]) { e.preventDefault(); pick(found[e.key - 1]); }
      else if (e.key === 'Enter' && found[0]) pick(found[0]);
    }
  };
  return <div className="find" role="dialog" aria-label="Find a character" ref={root} onKeyDown={keys}>
    <div className="findtop"><RadioGroup variant="default-filled" value={mode} onChange={setMode}><Radio.Button value="draw">Draw</Radio.Button><Radio.Button value="parts">Parts</Radio.Button></RadioGroup>
      <Button variant="text" shape="square" theme="default" aria-label={`Close (${K('Esc', 'Esc')})`} icon={<CloseIcon />} onClick={onClose} /></div>
    <div className="findbody">
      {mode === 'draw' ? <div>
        <svg ref={pad} viewBox="0 0 240 240" className="pad" tabIndex={0} role="application" aria-label="Drawing area. Use the Parts tab to search without drawing." onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <path className="guide" d="M120 0V240M0 120H240" />{ink.map((s, i) => <path key={i} className="ink" d={d(s)} />)}<path className="ink live" d="" /></svg>
        <div className="btns"><Button size="small" theme="default" title="Backspace" disabled={!ink.length} onClick={() => setInk((s) => s.slice(0, -1))}>Undo</Button><Button size="small" theme="default" disabled={!ink.length} onClick={() => setInk([])}>Clear</Button></div>
      </div> : <div>
        <Input value={parts} onChange={setParts} onEnter={() => found[0] && pick(found[0])} placeholder="water every" clearable aria-label="Parts" />
        <div className="tiles">{PART_TILES.map(([c, name]) => <Button key={c} size="small" theme="default" variant="outline" onClick={() => setParts((p) => `${p} ${c}`.trim())}><span lang="zh">{c}</span>&nbsp;{name}</Button>)}</div>
      </div>}
      <div><div className="cands">{found.map((c, i) => <button key={c} onClick={() => pick(c)} title={[D.chars[c]?.[1].split(',')[0], D.chars[c]?.[0]].filter(Boolean).join(': ')}><span lang="zh">{c}</span><small>{mode === 'draw' ? i + 1 : D.chars[c]?.[1].split(',')[0]}</small></button>)}</div>
        <p className="dim" role="status">{mode === 'draw' ? (ink.length ? '' : 'Draw a character here. Joined strokes are fine.') : !parts.trim() ? 'Type part names, pinyin or the parts themselves.' : found.length ? 'Enter picks the first match.' : 'No character has all of these parts.'}</p></div>
    </div>
  </div>;
}

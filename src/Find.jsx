import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Input, RadioGroup, Radio } from 'tdesign-react';
import { CloseIcon } from 'tdesign-icons-react';
import { byParts, charFreq, D, lookup, PART_TILES, pinyinOf } from './dict.js';
import { handwriting } from './handwriting.js';
import { pretty } from './pinyin.js';
import { K } from './ui.jsx';

const PAD_W = 520;
const PAD_H = 220;

const read = handwriting(
  () => new Worker(new URL('./ink.worker.js', import.meta.url), { type: 'module' }),
  new URL('data/', document.baseURI).href,
);

function candReading(text) {
  if ([...text].length === 1) return D.chars[text]?.[1]?.split(',')[0] ?? '';
  const hit = lookup(text)[0];
  return pretty(hit?.p || pinyinOf(text));
}

function candTitle(text) {
  if ([...text].length === 1) {
    return [D.chars[text]?.[1].split(',')[0], D.chars[text]?.[0]].filter(Boolean).join(': ');
  }
  const hit = lookup(text)[0];
  return hit ? `${pretty(hit.p)}: ${hit.d.split('/').slice(0, 2).join('; ')}` : text;
}

export default function Find({ onPick, onClose, prefix = '' }) {
  const [mode, setMode] = useState('draw'),
    [ink, setInk] = useState([]),
    [parts, setParts] = useState('');
  const pad = useRef(null),
    live = useRef(null),
    root = useRef(null);
  const [drawn, setDrawn] = useState([]),
    made = useMemo(() => byParts(parts), [parts]),
    found = mode === 'draw' ? drawn : made;

  useEffect(() => {
    let active = true;
    read(ink, charFreq, (x) => active && setDrawn(x), {
      isWord: (w) => D.by.has(w),
      prefix,
    });
    return () => {
      active = false;
    };
  }, [ink, prefix]);

  useEffect(() => {
    (mode === 'draw' ? pad.current : root.current.querySelector('input[type=text]'))?.focus();
  }, [mode]);

  const pick = (c) => {
    onPick(c);
    setInk([]);
    setParts('');
    if ([...c].length > 1) onClose();
  };

  const at = (e) => {
    const b = pad.current.getBoundingClientRect();
    return [((e.clientX - b.left) * PAD_W) / b.width, ((e.clientY - b.top) * PAD_H) / b.height];
  };
  const d = (s) => 'M' + s.map((p) => p.join(' ')).join('L') + (s.length === 1 ? 'l.1 0' : '');
  const down = (e) => {
    if (e.button) return;
    pad.current.setPointerCapture(e.pointerId);
    live.current = { points: [at(e)], el: pad.current.querySelector('.live') };
    live.current.el.setAttribute('d', d(live.current.points));
  };
  const move = (e) => {
    if (!live.current) return;
    for (const x of e.nativeEvent.getCoalescedEvents?.() ?? [e]) live.current.points.push(at(x));
    live.current.el.setAttribute('d', d(live.current.points));
  };
  const up = () => {
    if (!live.current) return;
    const { points, el } = live.current;
    live.current = null;
    el.setAttribute('d', '');
    setInk((s) => [...s, points]);
  };
  const keys = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    }
    if (mode === 'draw' && e.target === pad.current) {
      if (e.key === 'Backspace') {
        e.preventDefault();
        setInk((s) => s.slice(0, -1));
      } else if (/^[1-9]$/.test(e.key) && !e.metaKey && !e.ctrlKey && found[e.key - 1]) {
        e.preventDefault();
        pick(found[e.key - 1]);
      } else if (e.key === 'Enter' && found[0]) pick(found[0]);
    }
  };

  return (
    <div className="find" role="dialog" aria-label="Find a character" ref={root} onKeyDown={keys}>
      <div className="findtop">
        <RadioGroup variant="default-filled" value={mode} onChange={setMode}>
          <Radio.Button value="draw">Draw</Radio.Button>
          <Radio.Button value="parts">Parts</Radio.Button>
        </RadioGroup>
        <Button
          variant="text"
          shape="square"
          theme="default"
          aria-label={`Close (${K('Esc', 'Esc')})`}
          icon={<CloseIcon />}
          onClick={onClose}
        />
      </div>
      {mode === 'draw' ? (
        <div className="finddraw">
          <div className="cands draw-cands">
            {found.map((c, i) => (
              <button
                key={c}
                className={[...c].length > 1 ? 'multi' : undefined}
                onClick={() => pick(c)}
                title={candTitle(c)}
              >
                <span lang="zh">{c}</span>
                <small>{[...c].length > 1 ? candReading(c) || i + 1 : i + 1}</small>
              </button>
            ))}
          </div>
          <svg
            ref={pad}
            viewBox={`0 0 ${PAD_W} ${PAD_H}`}
            className="pad wide-pad"
            tabIndex={0}
            role="application"
            aria-label="Drawing area for one character or a whole word. Use the Parts tab to search without drawing."
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            <path
              className="guide"
              d={`M0 ${PAD_H / 2}H${PAD_W}M${Math.round(PAD_W / 3)} 0V${PAD_H}M${Math.round((PAD_W * 2) / 3)} 0V${PAD_H}`}
            />
            {ink.map((s, i) => (
              <path key={i} className="ink" d={d(s)} />
            ))}
            <path className="ink live" d="" />
          </svg>
          <div className="drawbar">
            <div className="btns">
              <Button
                size="small"
                theme="default"
                title="Backspace"
                disabled={!ink.length}
                onClick={() => setInk((s) => s.slice(0, -1))}
              >
                Undo
              </Button>
              <Button
                size="small"
                theme="default"
                disabled={!ink.length}
                onClick={() => setInk([])}
              >
                Clear
              </Button>
            </div>
            <p className="dim" role="status">
              {ink.length
                ? 'Click a match or press 1–9.'
                : 'Write one character or a whole word across the pad.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="findbody">
          <div>
            <Input
              value={parts}
              onChange={setParts}
              onEnter={() => found[0] && pick(found[0])}
              placeholder="water every"
              clearable
              aria-label="Parts"
            />
            <div className="tiles">
              {PART_TILES.map(([c, name]) => (
                <Button
                  key={c}
                  size="small"
                  theme="default"
                  variant="outline"
                  onClick={() => setParts((p) => `${p} ${c}`.trim())}
                >
                  <span lang="zh">{c}</span>&nbsp;{name}
                </Button>
              ))}
            </div>
          </div>
          <div>
            <div className="cands">
              {found.map((c) => (
                <button key={c} onClick={() => pick(c)} title={candTitle(c)}>
                  <span lang="zh">{c}</span>
                  <small>{D.chars[c]?.[1].split(',')[0]}</small>
                </button>
              ))}
            </div>
            <p className="dim" role="status">
              {!parts.trim()
                ? 'Type part names, pinyin or the parts themselves.'
                : found.length
                  ? 'Enter picks the first match.'
                  : 'No character has all of these parts.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

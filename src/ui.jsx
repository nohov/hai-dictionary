import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Button, Card, Dialog, Dropdown, MessagePlugin, Tag, Tooltip } from 'tdesign-react';
import { BookmarkIcon, CheckCircleIcon, ChevronDownIcon, CopyIcon, Edit1Icon, SoundIcon, TextboxIcon } from 'tdesign-icons-react';
import HanziWriter from 'hanzi-writer';
import { D, containing, defs, directParts, examples, gloss, measures, isHan, key, lookup, segment } from './dict.js';
import { pretty, syllables } from './pinyin.js';
import { cardOf, dropCard, get, record, saveCard, saveSentence, setKnown, statuses, useStore } from './store.js';

export const mac = (window.desk?.platform ?? (/Mac/.test(navigator.userAgent) ? 'darwin' : 'win32')) === 'darwin';
export const K = (m, w) => (mac ? m : w);
export const head = (w) => (get('settings').script === 'trad' ? w.t : w.s);
const lang = () => (get('settings').script === 'trad' ? 'zh-Hant' : 'zh-Hans');
const system = matchMedia('(prefers-color-scheme: dark)'), watch = (f) => { system.addEventListener('change', f); return () => system.removeEventListener('change', f); };
export function useDark() { const { theme } = useStore('settings'), dark = useSyncExternalStore(watch, () => system.matches); return theme === 'system' ? dark : theme === 'dark'; }
/** One notification at a time, at the bottom, so it never covers the search box or an entry. */
export const notify = (kind, content, duration = 3000) => { MessagePlugin.closeAll(); return MessagePlugin[kind]({ content, duration, placement: 'bottom' }); };
export const fail = (e) => notify('error', e.name === 'QuotaExceededError' ? 'Storage is full, so this was not saved. Export a backup and delete some cards.' : e.message, 8000);

export const Pinyin = ({ p }) => <span className="py">{syllables(p).map((s, i) => <span key={i} className={`t${s.tone}`}>{s.text} </span>)}</span>;
export function Han({ w, className = 'han' }) {
  const { colorChars } = useStore('settings'), text = head(w), tones = syllables(w.p);
  const chars = [...text];
  return <span className={className} lang={lang()} style={{ '--n': chars.length }}>{colorChars && chars.length === tones.length ? chars.map((c, i) => <span key={i} className={`t${tones[i].tone}`}>{c}</span>) : text}</span>;
}
/** Chinese text where every known word opens its entry. */
export const Zh = ({ text, onWord }) => <span lang={lang()} className="zh">{segment(text).map((x, i) => (isHan(x) && lookup(x).length ? <button key={i} className="lk" onClick={(e) => onWord(x, e)}>{x}</button> : x))}</span>;
function Definition({ text, onWord }) {
  const out = []; let at = 0;
  for (const m of text.matchAll(/([\u3400-\u9fff]+)(?:\|([\u3400-\u9fff]+))?(?:\[([^\]]+)\])?/g)) {
    out.push(text.slice(at, m.index), <span key={m.index}><Zh text={get('settings').script === 'trad' ? m[1] : m[2] ?? m[1]} onWord={onWord} />{m[3] && <span className="py"> {pretty(m[3].replace(/u:/g, 'ü'))}</span>}</span>);
    at = m.index + m[0].length;
  }
  return <>{out}{text.slice(at)}</>;
}
const POS = { n: 'noun', v: 'verb', a: 'adjective', d: 'adverb', c: 'conjunction', p: 'preposition', m: 'number', q: 'measure word', r: 'pronoun', u: 'particle', y: 'particle', e: 'interjection' };
export function Tags({ w }) {
  const names = [...new Set((w.pos ?? []).map((x) => POS[x[0]]).filter(Boolean))].slice(0, 3);
  return <span className="tags">{names.map((n) => <Tag key={n}>{n}</Tag>)}{!!w.hsk && <Tag>HSK {w.hsk === 7 ? '7–9' : w.hsk}</Tag>}</span>;
}
export function speak(text) {
  const u = new SpeechSynthesisUtterance(text), all = speechSynthesis.getVoices();
  const v = all.find((x) => /^zh[-_]CN/i.test(x.lang)) ?? all.find((x) => /^(zh|cmn)/i.test(x.lang));
  if (all.length && !v) return notify('warning', K('No Chinese voice is installed. Add one in System Settings > Accessibility > Spoken Content.', 'No Chinese voice is installed. Add one in Settings > Time & language > Speech.'));
  if (v) u.voice = v;
  u.lang = 'zh-CN'; u.rate = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u);
}
const undoable = (text, undo) => { const m = notify('success', <span>{text} <Button size="small" variant="text" theme="primary" onClick={() => { undo(); m.then((x) => x.close()); }}>Undo</Button></span>, 5000); };
export function unsave(w) { try { undoable('Card removed', dropCard(key(w))); } catch (e) { fail(e); } }
export function save(w, cat) {
  try {
    const undo = saveCard(w, cat); undoable(`Saved to ${cat ?? get('lastCat')}`, undo);
    record(w);
  } catch (e) { fail(e); }
}
export function keepSentence(text, w, en) {
  try {
    const undo = saveSentence(text, w, en);
    if (!undo) return notify('info', 'This sentence is already saved');
    undoable(`Sentence saved to ${get('lastCat')}`, undo);
  } catch (e) { fail(e); }
}
export const useStatus = () => { const cards = useStore('cards'), known = useStore('known'), { hsk } = useStore('settings'); return useMemo(() => statuses(cards, known, hsk), [cards, known, hsk]); };
export function toggleKnown(w) { try { setKnown(w.s, statuses(get('cards'), get('known'), get('settings').hsk)(w.s) !== 'known'); } catch (e) { fail(e); } }
export function copyEntry(w) { navigator.clipboard.writeText(`${w.s}${w.t === w.s ? '' : ` [${w.t}]`} ${pretty(w.p)}\n${defs(w).join('\n')}`).then(() => notify('success', 'Entry copied'), () => notify('error', 'Could not copy')); }

const cssColor = (name) => { const s = document.createElement('i'); s.style.color = `var(${name})`; document.body.append(s); const c = getComputedStyle(s).color; s.remove(); return c; };
/** One character: click to watch the strokes, or write it yourself with quiz. */
export function Strokes({ char, size = 116, quiz = false, onDone }) {
  const box = useRef(null), writer = useRef(null), [missing, setMissing] = useState(false), dark = useDark();
  const done = useRef(onDone); done.current = onDone;
  useEffect(() => {
    let live = true; setMissing(false);
    const w = writer.current = HanziWriter.create(box.current, char, {
      width: size, height: size, padding: size * 0.06, showCharacter: !quiz, showOutline: true, strokeAnimationSpeed: 1.6, delayBetweenStrokes: 120, drawingWidth: 28, showHintAfterMisses: 2,
      strokeColor: cssColor('--ink'), radicalColor: cssColor('--td-brand-color'), outlineColor: cssColor('--td-component-border'), drawingColor: cssColor('--ink'), highlightColor: cssColor('--td-brand-color'),
      charDataLoader: (c, ok, no) => fetch(`data/strokes/${c.codePointAt(0).toString(16)}.json`).then((r) => { if (!r.ok) throw r; return r.json(); }).then(ok).catch(() => { if (live) setMissing(true); no?.(); }),
      onLoadCharDataError: () => {},
    });
    if (quiz) w.quiz({ onComplete: (r) => live && done.current?.(r.totalMistakes) });
    const el = box.current;
    return () => { live = false; w.cancelQuiz?.(); el.replaceChildren(); };
  }, [char, size, quiz, dark]); // the drawing keeps the colors it was made with
  if (missing) return <span className="dim">No stroke data for {char}</span>;
  return quiz ? <div className="grid" ref={box} style={{ width: size, height: size }} /> : <button className="grid" aria-label={`Play stroke order for ${char}`} style={{ width: size, height: size }} ref={box} onClick={() => writer.current?.animateCharacter()} />;
}
export function Practice({ w, onClose }) {
  const chars = [...head(w)].filter(isHan), [i, setI] = useState(0), [round, setRound] = useState(0), [result, setResult] = useState(null), size = Math.max(180, Math.min(280, innerHeight - 270));
  const go = (n) => { setI(n); setResult(null); setRound((r) => r + 1); };
  return <Dialog visible width={400} header={`Write ${head(w)}`} onClose={onClose} footer={null}>
    <div className="practice"><p className="dim"><Pinyin p={w.p} /> · character {i + 1} of {chars.length}</p>
      <Strokes key={round} char={chars[i]} size={size} quiz onDone={setResult} />
      <p role="status">{result === null ? 'Draw each stroke in order. Two misses show a hint.' : result ? `Done, with ${result} missed ${result === 1 ? 'stroke' : 'strokes'}.` : 'Perfect.'}</p>
      <div className="btns">{i + 1 < chars.length ? <Button theme={result === null ? 'default' : 'primary'} onClick={() => go(i + 1)}>Next character</Button> : result !== null && <Button onClick={onClose}>Finish</Button>}<Button theme="default" onClick={() => go(i)}>Start over</Button></div>
    </div></Dialog>;
}
export function Row({ w, on, ...rest }) {
  return <button className="row" aria-current={on || undefined} draggable onDragStart={(e) => { e.dataTransfer.setData('text/x-word', key(w)); e.dataTransfer.setData('text/plain', head(w)); }} {...rest}><span className="line"><Han w={w} className="rh" /><Pinyin p={w.p} /></span><span className="gloss">{gloss(w)}</span></button>;
}
const REMOVE = '\0'; // never a category name
export function EntryCard({ w, onWord, sentence }) {
  const known = useStatus()(w.s) === 'known';
  const cats = useStore('cats'), { script } = useStore('settings'), [writing, setWriting] = useState(false), card = cardOf(w), other = script === 'trad' ? w.s : w.t;
  useEffect(() => setWriting(false), [w]);
  return <Card className="entry">
    <div className="head"><h1><Han w={w} />{other !== head(w) && <span className="alt" lang={script === 'trad' ? 'zh-Hans' : 'zh-Hant'}>{other}</span>}</h1><div><div className="big"><Pinyin p={w.p} /></div><Tags w={w} /></div></div>
    <ol className={defs(w).length === 1 ? 'defs one' : 'defs'}>{defs(w).map((d, i) => <li key={i}><Definition text={d} onWord={onWord} /></li>)}</ol>
    {measures(w) && <p className="cl dim">Measure word: <Definition text={measures(w)} onWord={onWord} /></p>}
    <div className="btns">
      <span className="pair">{!card && <Button icon={<BookmarkIcon />} onClick={() => save(w)}>Save card</Button>}
        <Dropdown trigger="click" minColumnWidth={160} options={[...cats.map((c) => ({ content: c === card?.cat ? `${c} ✓` : c, value: c })), ...(card ? [{ content: 'Remove card', value: REMOVE, theme: 'error' }] : [])]} onClick={(o) => (o.value === REMOVE ? unsave(w) : save(w, o.value))}>
          {card ? <Button theme="default" className="saved" icon={<BookmarkIcon />} suffix={<ChevronDownIcon />} aria-label={`Choose category, saved in ${card.cat}`}>Saved in {card.cat}</Button> : <Button shape="square" aria-label="Choose category" icon={<ChevronDownIcon />} />}</Dropdown></span>
      <Tooltip content={`Listen ${K('⇧⌘P', 'Ctrl+Shift+P')}`}><Button theme="default" icon={<SoundIcon />} aria-label="Listen" onClick={() => speak(w.s)}><span className="txt">Listen</span></Button></Tooltip>
      {isHan(w.s) && <Tooltip content="Practice writing"><Button theme="default" icon={<Edit1Icon />} aria-label="Practice writing" onClick={() => setWriting(true)}><span className="txt">Practice</span></Button></Tooltip>}
      <Tooltip content={`Copy entry ${K('⇧⌘C', 'Ctrl+Shift+C')}`}><Button theme="default" shape="square" aria-label="Copy entry" icon={<CopyIcon />} onClick={() => copyEntry(w)} /></Tooltip>
      {sentence && <Button theme="default" icon={<TextboxIcon />} title={K('⇧⌘D', 'Ctrl+Shift+D')} onClick={() => keepSentence(sentence, w)}>Save sentence</Button>}
      <Button theme={known ? 'success' : 'default'} variant={known ? 'outline' : 'base'} icon={<CheckCircleIcon />} aria-pressed={known} title={K('⌘K', 'Ctrl+K')} onClick={() => toggleKnown(w)}>{known ? 'Known' : 'I know this'}</Button>
    </div>
    {writing && <Practice w={w} onClose={() => setWriting(false)} />}
  </Card>;
}
export function Entry({ w, onOpen, compact, sentence }) {
  const { script } = useStore('settings'), top = useRef(null);
  const [more, setMore] = useState(null);
  useEffect(() => {
    top.current?.closest('.scroll')?.scrollTo(0, 0); setMore(null);
    const a = setTimeout(() => setMore({ ex: examples(w, 6, script === 'trad'), inside: containing(w) }), 0); // slower lookups never hold up the entry
    const b = setTimeout(() => { try { record(w); } catch (e) { fail(e); } }, 2000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [w, script]);
  const onWord = (x, e) => { const [hit] = lookup(x); if (!hit) return; if ((e?.metaKey || e?.ctrlKey) && window.desk) window.desk.newWindow(key(hit)); else onOpen(hit); };
  const also = lookup(w.s).filter((x) => x !== w), chars = [...new Set(head(w))].filter((c) => D.chars[c]);
  return <div ref={top} className="stack"><div className="col">
    <EntryCard w={w} onWord={onWord} sentence={sentence} />
    {also.length > 0 && <Card title="Other readings">{also.map((x) => <Row key={key(x)} w={x} onClick={() => onOpen(x)} />)}</Card>}
    {more?.ex.length > 0 && <Card title="Examples">{more.ex.map((e) => <div className="ex" key={e.id}><Tooltip content="Save sentence"><Button size="small" variant="text" theme="default" shape="square" aria-label={`Save sentence: ${e.en}`} icon={<BookmarkIcon />} onClick={() => keepSentence(script === 'trad' ? e.zh : e.s, w, e.en)} /></Tooltip><p><Zh text={script === 'trad' ? e.zh : e.s} onWord={onWord} /></p><p className="dim">{e.en}</p></div>)}</Card>}
    </div><div className="col">{!compact && chars.length > 0 && <Card title="Characters and stroke order">{chars.map((c) => <div className="char" key={c}><Strokes char={c} /><div><p><button className="lk rh" onClick={(e) => onWord(c, e)}>{c}</button> <span className="py">{D.chars[c][1]}</span></p><p>{D.chars[c][0]}</p>{directParts(c).length > 1 && <p className="dim">Parts: {directParts(c).map((x, i) => <span key={i}>{i > 0 && ' + '}{lookup(x).length ? <Zh text={x} onWord={onWord} /> : x}{D.chars[x]?.[0] && ` ${D.chars[x][0].split(/[;,]/)[0]}`}</span>)}</p>}{D.chars[c][3] && <p className="dim">{D.chars[c][3]}</p>}</div></div>)}</Card>}
    {!compact && more?.inside.length > 0 && <Card title={`Words containing ${head(w)}`}><div className="two">{more.inside.map((x) => <Row key={key(x)} w={x} onClick={(e) => onWord(x.s, e)} />)}</div></Card>}</div>
  </div>;
}

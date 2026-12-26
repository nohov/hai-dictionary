import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, Dropdown, Progress, Select, Table } from 'tdesign-react';
import { CloseIcon, MoreIcon, SoundIcon } from 'tdesign-icons-react';
import { gloss } from './dict.js';
import { GRADES, schedule, wait } from './srs.js';
import { addCards, addDeck, decks, get, parseCards, set, snapshot, toText, useStore, wordOf } from './store.js';
import { DeckDialog, fail, Han, K, notify, Pinyin, Reading, speak, speakWord, undoable } from './ui.jsx';

const download = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };

function Study({ ids, title, onClose, onCard }) {
  const [queue, setQueue] = useState(ids), [shown, setShown] = useState(false), [undo, setUndo] = useState([]), [done, setDone] = useState(0), root = useRef(null);
  const cards = useStore('cards'), card = cards.find((c) => c.id === queue[0]);
  useEffect(() => { onCard(card); return () => onCard(null); }, [card]);
  useEffect(() => { root.current.focus(); }, [queue, shown]);
  useEffect(() => { if (queue.length && !card) setQueue((q) => q.slice(1)); }, [queue, card]); // deleted in another window
  const grade = (g) => {
    try { set('cards', (all) => all.map((c) => (c.id === card.id ? { ...c, ...schedule(c, g) } : c))); } catch (e) { return fail(e); }
    setUndo((u) => [...u, { card, queue, done }]); setShown(false);
    setQueue((q) => (g === 0 ? [...q.slice(1, 6), q[0], ...q.slice(6)] : q.slice(1))); if (g) setDone((n) => n + 1);
  };
  const back = () => { const u = undo.at(-1); if (!u) return; set('cards', (all) => all.map((c) => (c.id === u.card.id ? u.card : c))); setQueue(u.queue); setDone(u.done); setUndo((x) => x.slice(0, -1)); setShown(true); };
  const keys = (e) => {
    if (e.key === 'Escape') onClose();
    else if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); back(); }
    else if (e.metaKey || e.ctrlKey || !card) return;
    else if (e.key === ' ' && !shown) { e.preventDefault(); setShown(true); }
    else if (shown && /^[1-4]$/.test(e.key)) grade(e.key - 1);
  };
  return <div className="study" ref={root} tabIndex={-1} onKeyDown={keys} role="dialog" aria-label={`Study ${title}`}>
    <div className="rbar"><strong>{title}</strong><Progress percentage={Math.round((done / ids.length) * 100)} label={false} /><span className="count">{done} of {ids.length}</span><Button theme="default" variant="text" disabled={!undo.length} onClick={back}>Undo {K('⌘Z', 'Ctrl+Z')}</Button><Button theme="default" variant="text" shape="square" aria-label="Stop studying" icon={<CloseIcon />} onClick={onClose} /></div>
    {card ? <Card className="face"><div aria-live="polite">{card.word ? <Sentence card={card} shown={shown} /> : <><Han w={card} />{shown && <><div className="big"><Reading w={wordOf(card.id) ?? card} /></div><p>{gloss(card, 5)}</p></>}</>}</div>
      {shown && <Button variant="text" theme="default" icon={<SoundIcon />} onClick={() => (card.word ? speak(card.s) : speakWord(card))}>Listen</Button>}</Card>
      : <Card className="face"><h2>Done for now</h2><p className="dim">{done} {done === 1 ? 'card' : 'cards'} studied.</p><Button onClick={onClose}>Done</Button></Card>}
    {card && <div className="answer">{shown ? GRADES.map((g, i) => <Button key={g} theme={i === 2 ? 'primary' : 'default'} onClick={() => grade(i)}><span className="g">{g} <kbd>{i + 1}</kbd><small>{wait(card, i)}</small></span></Button>) : <Button onClick={() => setShown(true)}>Show answer <kbd>Space</kbd></Button>}</div>}
  </div>;
}
/** A sentence card shows the whole sentence with its word marked. The answer adds pinyin, the word and any translation. */
function Sentence({ card, shown }) {
  const w = wordOf(card.word), x = w && [w.s, w.t].find((v) => card.s.includes(v)), i = x ? card.s.indexOf(x) : 0;
  return <><p className="sent" lang="zh">{x ? <>{card.s.slice(0, i)}<mark>{x}</mark>{card.s.slice(i + x.length)}</> : card.s}</p>
    {shown && <><p><Pinyin p={card.p} /></p>{card.d && <p>{card.d}</p>}{w && <p><Han w={w} className="rh" /> <Reading w={w} /> {gloss(w)}</p>}</>}</>;
}
export default function Cards({ cat, setCat, onOpen, setBusy, onCard, onSearch }) {
  const all = useStore('cards'), cats = useStore('cats'), [study, setStudy] = useState(null), [name, setName] = useState(null), [pick, setPick] = useState([]), file = useRef(null);
  const list = useMemo(() => (cat ? all.filter((c) => c.cat === cat) : all), [all, cat]), due = list.filter((c) => c.due <= Date.now());
  useEffect(() => setPick([]), [cat]);
  useEffect(() => () => setBusy(false), []); // studying can end because another window opened a word here
  const begin = (from) => { setStudy(from.map((c) => c.id).sort(() => Math.random() - 0.5)); setBusy(true); };
  const load = async (f) => { if (!f) return; try { const r = addCards(parseCards(await f.text())); notify('success', `${r.added} ${r.added === 1 ? "card" : "cards"} added${r.skipped ? `, ${r.skipped} already saved` : ''}`); } catch (e) { fail(e instanceof SyntaxError ? new Error('This backup file is damaged. Nothing was changed.') : e); } finally { file.current.value = ''; } };
  const put = (to) => { // a new name, or a new deck when there was no old one
    const old = name; setName(null);
    try { if (old) { set('cats', (c) => c.map((x) => (x === old ? to : x))); set('cards', (c) => c.map((x) => (x.cat === old ? { ...x, cat: to } : x))); if (get('lastCat') === old) set('lastCat', to); } else addDeck(to); setCat(to); } catch (e) { fail(e); }
  };
  const act = (text, keys, change) => { const undo = snapshot(...keys); try { change(); undoable(text, undo); } catch (e) { undo(); fail(e); } };
  const drop = () => { act(`Deck deleted. Its cards moved to Unfiled.`, ['cards', 'cats', 'lastCat'], () => { set('cards', (c) => c.map((x) => (x.cat === cat ? { ...x, cat: 'Unfiled' } : x))); set('cats', (c) => c.filter((x) => x !== cat)); if (get('lastCat') === cat) set('lastCat', 'Unfiled'); }); setCat(null); };
  const own = cat && cat !== 'Unfiled', MORE = [
    ...(own ? [{ content: 'Rename deck', act: () => setName(cat) }, { content: 'Delete deck', act: drop, theme: 'error', divider: true }] : []),
    { content: 'Import cards', act: () => file.current.click() }, ...(all.length ? [{ content: 'Export as text, for other apps', act: () => download('hai-cards.txt', toText(list), 'text/plain') }, { content: 'Export full backup', act: () => download('hai-backup.json', JSON.stringify({ cards: get('cards') }), 'application/json') }] : [])].map((o, value) => ({ ...o, value }));
  if (study) return <Study onCard={onCard} ids={study} title={cat ?? 'All cards'} onClose={() => { setStudy(null); setBusy(false); }} />;
  const open = (c) => onOpen(wordOf(c.word ?? c.id) ?? { ...c, pos: [] });
  return <div className="page scroll">
    <div className="title"><div><h2>{cat ?? 'All cards'}</h2><p className="dim">{list.length} {list.length === 1 ? 'card' : 'cards'}{due.length > 0 && `, ${due.length} to study`}</p></div>
      <div className="btns">{list.length > 0 && <Button size="large" theme={due.length ? 'primary' : 'default'} onClick={() => begin(due.length ? due : list)}>{due.length ? `Study ${due.length}` : 'Study ahead'}</Button>}<Button size="large" theme="default" onClick={() => setName('')}>New deck</Button><Dropdown trigger="click" minColumnWidth={200} options={MORE} onClick={(o) => MORE[o.value].act()}><Button size="large" theme="default" shape="square" aria-label="More" icon={<MoreIcon />} /></Dropdown></div></div>
    <Select className="catpick" aria-label="Deck" value={cat ?? ''} onChange={(v) => setCat(v || null)} options={[{ label: 'All cards', value: '' }, ...cats.map((c) => ({ label: c, value: c }))]} /><input ref={file} type="file" hidden accept=".txt,.tsv,.json" onChange={(e) => load(e.target.files[0])} />
    {pick.length > 0 && <div className="btns picked"><span>{pick.length} selected</span><Dropdown trigger="click" options={decks().map((c) => ({ content: c, value: c }))} onClick={(o) => { act(`Moved to ${o.value}`, ['cards', 'lastCat'], () => { set('cards', (c) => c.map((x) => (pick.includes(x.id) ? { ...x, cat: o.value } : x))); set('lastCat', o.value); }); setPick([]); }}><Button size="small" theme="default">Move to</Button></Dropdown><Button size="small" theme="danger" variant="outline" onClick={() => { act(`${pick.length} ${pick.length === 1 ? 'card' : 'cards'} deleted`, ['cards'], () => set('cards', (c) => c.filter((x) => !pick.includes(x.id)))); setPick([]); }}>Delete</Button></div>}
    {!list.length ? <div className="blank"><h2>{cat ? 'This deck is empty' : 'No flashcards yet'}</h2><p className="dim">Look up a word, then press Save.</p><Button size="large" onClick={onSearch}>Look up a word</Button></div> : <Table rowKey="id" data={list} selectedRowKeys={pick} onSelectChange={setPick} pagination={list.length > 50 ? { defaultPageSize: 50, showPageSize: false } : undefined} columns={[
      { colKey: 'row-select', type: 'multiple', width: 46 },
      { colKey: 's', title: 'Word', width: '42%', cell: ({ row }) => <><button className="lk" onClick={() => open(row)}>{row.word ? <span className="zh" lang="zh">{row.s}</span> : <Han w={row} className="rh" />}</button> {!row.word && <Reading w={wordOf(row.id) ?? row} />}</> },
      { colKey: 'd', title: 'Definition', ellipsis: true, cell: ({ row }) => gloss(row) || (row.word ? `For ${row.word.split('|')[1]}` : '') },
      { colKey: 'due', title: 'Next', width: 84, cell: ({ row }) => (!row.reps && !row.lapses ? 'New' : row.due <= Date.now() ? 'Due' : new Date(row.due).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) }]} />}
    {name !== null && <DeckDialog old={name} onSave={put} onClose={() => setName(null)} />}
  </div>;
}

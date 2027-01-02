import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Button, Card, Dialog, Dropdown, Input, MessagePlugin, Tag, Tooltip } from 'tdesign-react';
import {
  BookmarkIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  CopyIcon,
  Edit1Icon,
  SoundIcon,
  TextboxIcon,
} from 'tdesign-icons-react';
import HanziWriter from 'hanzi-writer';
import {
  D,
  KINDS,
  SOURCES,
  containing,
  defs,
  directParts,
  examples,
  gloss,
  measures,
  isHan,
  key,
  lookup,
  onExtras,
  others,
  segment,
  sound,
} from './dict.js';
import { pretty, syllables, zhuyin } from './pinyin.js';
import {
  addDeck,
  cardOf,
  decks,
  dropCard,
  get,
  record,
  saveCard,
  saveSentence,
  setKnown,
  statuses,
  useStore,
} from './store.js';

export const platform =
  window.desk?.platform ??
  (/Mac/.test(navigator.userAgent)
    ? 'darwin'
    : /Win/.test(navigator.userAgent)
      ? 'win32'
      : 'linux');
export const mac = platform === 'darwin';
export const win = platform === 'win32';
export const K = (m, w) => (mac ? m : w);
export const head = (w) => (get('settings').script === 'trad' ? w.t : w.s);
const lang = () => (get('settings').script === 'trad' ? 'zh-Hant' : 'zh-Hans');
const system = matchMedia('(prefers-color-scheme: dark)'),
  watch = (f) => {
    system.addEventListener('change', f);
    return () => system.removeEventListener('change', f);
  };
export function useDark() {
  const { theme } = useStore('settings'),
    dark = useSyncExternalStore(watch, () => system.matches);
  return theme === 'system' ? dark : theme === 'dark';
}
/** One notification at a time, at the bottom, so it never covers the search box or an entry. */
export const notify = (kind, content, duration = 5000) => {
  MessagePlugin.closeAll();
  return MessagePlugin[kind]({
    content,
    duration: Math.min(duration, 5000),
    placement: 'bottom',
  });
};
export const fail = (e) =>
  notify(
    'error',
    e.name === 'QuotaExceededError'
      ? 'Storage is full, so this was not saved. Export a backup and delete some cards.'
      : e.message,
    5000,
  );

export const Pinyin = ({ p }) => (
  <span className="py">
    {syllables(p).map((s, i) => (
      <span key={i} className={`t${s.tone}`}>
        {s.text}{' '}
      </span>
    ))}
  </span>
);
const mandarin = (p, zhu) =>
  syllables(p).map((s, i) => ({
    text: zhu ? zhuyin(p.split(' ').filter(Boolean)[i]) : s.text,
    tone: s.tone,
  }));
const spoken = (r) =>
  r.split(' ').map((x) => ({ text: x, tone: /^[a-z]+[1-6]$/i.test(x) ? +x.at(-1) : 0 }));
/** How to say a word in the Chinese being learned. from is set when only another kind of Chinese is on record. */
export function reading(w, kind = get('settings').kind) {
  const r = kind in KINDS && kind !== 'twn' ? sound(w, kind) : '';
  if (r) return { list: spoken(kind === 'can' ? r.split(' / ')[0] : r) };
  if (w.p)
    return {
      list: mandarin(w.p, kind === 'zhu'),
      from: kind in KINDS && kind !== 'twn' ? 'Mandarin' : '',
    };
  const other = Object.keys(KINDS).find((k) => sound(w, k));
  return other ? { list: spoken(sound(w, other)), from: KINDS[other][0] } : { list: [] };
}
export function Reading({ w }) {
  const { kind } = useStore('settings'),
    { list, from } = reading(w, kind);
  return (
    <span className={from ? 'py other' : 'py'}>
      {list.map((s, i) => (
        <span key={i} className={`t${s.tone}`}>
          {s.text}{' '}
        </span>
      ))}
      {from && <small>{from}</small>}
    </span>
  );
}
/** Every definition says where it was copied from, and links to that dictionary's page for the word. */
export const Source = ({ w, n }) => (
  <a className="src" href={SOURCES[n].url(w)} target="_blank" rel="noreferrer">
    {SOURCES[n].name}
  </a>
);
export function Han({ w, className = 'han' }) {
  const { colorChars, kind } = useStore('settings'),
    text = head(w),
    tones = reading(w, kind).list;
  const chars = [...text];
  return (
    <span className={className} lang={lang()} style={{ '--n': chars.length }}>
      {colorChars && chars.length === tones.length
        ? chars.map((c, i) => (
            <span key={i} className={`t${tones[i].tone}`}>
              {c}
            </span>
          ))
        : text}
    </span>
  );
}
/** Chinese text where every known word opens its entry. */
export const Zh = ({ text, onWord }) => (
  <span lang={lang()} className="zh">
    {segment(text).map((x, i) =>
      isHan(x) && lookup(x).length ? (
        <button key={i} className="lk" onClick={(e) => onWord(x, e)}>
          {x}
        </button>
      ) : (
        x
      ),
    )}
  </span>
);
function Definition({ text, onWord }) {
  const out = [];
  let at = 0;
  for (const m of text.matchAll(/([\u3400-\u9fff]+)(?:\|([\u3400-\u9fff]+))?(?:\[([^\]]+)\])?/g)) {
    out.push(
      text.slice(at, m.index),
      <span key={m.index}>
        <Zh text={get('settings').script === 'trad' ? m[1] : (m[2] ?? m[1])} onWord={onWord} />
        {m[3] && <span className="py"> {pretty(m[3].replace(/u:/g, 'ü'))}</span>}
      </span>,
    );
    at = m.index + m[0].length;
  }
  return (
    <>
      {out}
      {text.slice(at)}
    </>
  );
}
const POS = {
  n: 'noun',
  v: 'verb',
  a: 'adjective',
  d: 'adverb',
  c: 'conjunction',
  p: 'preposition',
  m: 'number',
  q: 'measure word',
  r: 'pronoun',
  u: 'particle',
  y: 'particle',
  e: 'interjection',
};
export function Tags({ w }) {
  const names = [...new Set((w.pos ?? []).map((x) => POS[x[0]]).filter(Boolean))].slice(0, 3);
  return (
    <span className="tags">
      {names.map((n) => (
        <Tag key={n}>{n}</Tag>
      ))}
      {!!w.hsk && <Tag>HSK {w.hsk === 7 ? '7–9' : w.hsk}</Tag>}
    </span>
  );
}
/** Computers have Mandarin and Cantonese voices, and none for the other kinds. */
let cachedVoices = [];
function loadVoices() {
  if (typeof speechSynthesis === 'undefined') return [];
  const list = speechSynthesis.getVoices();
  if (list.length) cachedVoices = list;
  return cachedVoices;
}
if (typeof speechSynthesis !== 'undefined') {
  loadVoices();
  speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
}
function voiceHelp(yue) {
  const langName = yue ? 'Cantonese' : 'Chinese';
  if (mac)
    return `No ${langName} voice is installed. Add ${yue ? 'Chinese (Hong Kong)' : 'Chinese'} in System Settings > Accessibility > Spoken Content.`;
  if (win)
    return `No ${langName} voice is installed. Add ${yue ? 'Chinese (Hong Kong)' : 'Chinese (Simplified)'} in Settings > Time & language > Speech.`;
  return `No ${langName} voice is available in this browser or system. Install a Chinese speech voice (e.g. speech-dispatcher / espeak-ng) or use a browser with Chinese TTS voices.`;
}
export const speakWord = (w) => {
  const yue = get('settings').kind === 'can' || (!w.p && w.jy);
  speak(yue ? (w.t ?? w.s) : w.s, yue);
};
export function speak(text, yue = get('settings').kind === 'can') {
  if (typeof speechSynthesis === 'undefined') return notify('warning', voiceHelp(yue), 5000);
  const run = () => {
    const all = loadVoices();
    const v = yue
      ? all.find((x) => /^(zh[-_]HK|yue)/i.test(x.lang))
      : (all.find((x) => /^zh[-_]CN/i.test(x.lang)) ??
        all.find((x) => /^(zh(?![-_]HK)|cmn)/i.test(x.lang)));
    if (all.length && !v) return notify('warning', voiceHelp(yue), 5000);
    const u = new SpeechSynthesisUtterance(text);
    if (v) u.voice = v;
    u.lang = yue ? 'zh-HK' : 'zh-CN';
    u.rate = 0.9;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  };
  if (loadVoices().length) run();
  else setTimeout(run, 150); // Chromium often populates getVoices() asynchronously on first use
}
export const undoable = (text, undo) => {
  const m = notify(
    'success',
    <span>
      {text}{' '}
      <Button
        size="small"
        variant="text"
        theme="primary"
        onClick={() => {
          undo();
          m.then((x) => x.close());
        }}
      >
        Undo
      </Button>
    </span>,
    5000,
  );
};
export function unsave(w) {
  try {
    undoable('Card removed', dropCard(key(w)));
  } catch (e) {
    fail(e);
  }
}
export function save(w, cat) {
  try {
    const undo = saveCard(w, cat);
    undoable(`Saved to ${cat ?? get('lastCat')}`, undo);
    record(w);
  } catch (e) {
    fail(e);
  }
}
export function keepSentence(text, w, en) {
  try {
    const undo = saveSentence(text, w, en);
    if (!undo) return notify('info', 'This sentence is already saved');
    undoable(`Sentence saved to ${get('lastCat')}`, undo);
  } catch (e) {
    fail(e);
  }
}
export const useStatus = () => {
  const cards = useStore('cards'),
    known = useStore('known'),
    { hsk } = useStore('settings');
  return useMemo(() => statuses(cards, known, hsk), [cards, known, hsk]);
};
export function toggleKnown(w) {
  try {
    setKnown(w.s, statuses(get('cards'), get('known'), get('settings').hsk)(w.s) !== 'known');
  } catch (e) {
    fail(e);
  }
}
export function copyEntry(w) {
  navigator.clipboard
    .writeText(
      `${w.s}${w.t === w.s ? '' : ` [${w.t}]`} ${reading(w)
        .list.map((x) => x.text)
        .join(' ')}\n${defs(w).join('\n')}`,
    )
    .then(
      () => notify('success', 'Entry copied'),
      () => notify('error', 'Could not copy'),
    );
}

const cssColor = (name) => {
  const s = document.createElement('i');
  s.style.color = `var(${name})`;
  document.body.append(s);
  const c = getComputedStyle(s).color;
  s.remove();
  return c;
};
/** One character: click to watch the strokes, or write it yourself with quiz. */
export function Strokes({ char, size = 116, quiz = false, onDone }) {
  const box = useRef(null),
    writer = useRef(null),
    [missing, setMissing] = useState(false),
    dark = useDark();
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let live = true;
    setMissing(false);
    const w = (writer.current = HanziWriter.create(box.current, char, {
      width: size,
      height: size,
      padding: size * 0.06,
      showCharacter: !quiz,
      showOutline: true,
      strokeAnimationSpeed: 1.6,
      delayBetweenStrokes: 120,
      drawingWidth: 28,
      showHintAfterMisses: 2,
      strokeColor: cssColor('--ink'),
      radicalColor: cssColor('--td-brand-color'),
      outlineColor: cssColor('--td-component-border'),
      drawingColor: cssColor('--ink'),
      highlightColor: cssColor('--td-brand-color'),
      charDataLoader: (c, ok, no) =>
        fetch(`data/strokes/${c.codePointAt(0).toString(16)}.json`)
          .then((r) => {
            if (!r.ok) throw r;
            return r.json();
          })
          .then(ok)
          .catch(() => {
            if (live) setMissing(true);
            no?.();
          }),
      onLoadCharDataError: () => {},
    }));
    if (quiz) w.quiz({ onComplete: (r) => live && done.current?.(r.totalMistakes) });
    const el = box.current;
    return () => {
      live = false;
      w.cancelQuiz?.();
      el.replaceChildren();
    };
  }, [char, size, quiz, dark]); // the drawing keeps the colors it was made with
  if (missing) return <span className="dim">No stroke data for {char}</span>;
  return quiz ? (
    <div className="grid" ref={box} style={{ width: size, height: size }} />
  ) : (
    <button
      className="grid"
      aria-label={`Play stroke order for ${char}`}
      style={{ width: size, height: size }}
      ref={box}
      onClick={() => writer.current?.animateCharacter()}
    />
  );
}
export function Practice({ w, onClose }) {
  const chars = [...head(w)].filter(isHan),
    [i, setI] = useState(0),
    [round, setRound] = useState(0),
    [result, setResult] = useState(null),
    size = Math.max(180, Math.min(280, innerHeight - 270));
  const go = (n) => {
    setI(n);
    setResult(null);
    setRound((r) => r + 1);
  };
  return (
    <Dialog visible width={400} header={`Write ${head(w)}`} onClose={onClose} footer={null}>
      <div className="practice">
        <p className="dim">
          <Reading w={w} /> · character {i + 1} of {chars.length}
        </p>
        <Strokes key={round} char={chars[i]} size={size} quiz onDone={setResult} />
        <p role="status">
          {result === null
            ? 'Draw each stroke in order.'
            : result
              ? `Done, with ${result} missed ${result === 1 ? 'stroke' : 'strokes'}.`
              : 'Perfect.'}
        </p>
        <div className="btns">
          {i + 1 < chars.length ? (
            <Button theme={result === null ? 'default' : 'primary'} onClick={() => go(i + 1)}>
              Next character
            </Button>
          ) : (
            result !== null && <Button onClick={onClose}>Finish</Button>
          )}
          <Button theme="default" onClick={() => go(i)}>
            Start over
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
export function Row({ w, on, ...rest }) {
  return (
    <button
      className="row"
      aria-current={on || undefined}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/x-word', key(w));
        e.dataTransfer.setData('text/plain', head(w));
      }}
      {...rest}
    >
      <span className="line">
        <Han w={w} className="rh" />
        <Reading w={w} />
      </span>
      <span className="gloss">{gloss(w)}</span>
    </button>
  );
}
const Defs = ({ list, onWord }) => (
  <ol className={list.length === 1 ? 'defs one' : 'defs'}>
    {list.map((d, i) => (
      <li key={i}>
        <Definition text={d} onWord={onWord} />
      </li>
    ))}
  </ol>
);
const shelf = new Map();
const shard = (n) => {
  if (!shelf.has(n))
    shelf.set(
      n,
      fetch(`data/moe/${n}.json`)
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => {
          shelf.delete(n);
          return {};
        }),
    );
  return shelf.get(n);
};
/** The Ministry of Education dictionary may only be shared unchanged, so its text is shown whole and in its own characters. */
function ChineseDefs({ w, onWord, title }) {
  const [found, setFound] = useState(null);
  useEffect(() => {
    let live = true;
    setFound(null);
    shard(w.t.codePointAt(0) % 512).then((x) => live && setFound(x[w.t] ?? []));
    return () => {
      live = false;
    };
  }, [w]);
  if (!found?.length) return null;
  const body = (
    <div className="moe" lang="zh-Hant">
      {found.map(([p, text, near, far], i) => (
        <div key={i}>
          <p className="py dim">{p}</p>
          <p className="body">
            <Zh text={text} onWord={onWord} />
          </p>
          {near && <p className="dim">相似詞：{near}</p>}
          {far && <p className="dim">相反詞：{far}</p>}
        </div>
      ))}
      <p className="from" lang="en">
        <Source w={w} n={3} />
      </p>
    </div>
  );
  return title ? <Card title={title}>{body}</Card> : body;
}
function useExtrasVersion() {
  const [tick, setTick] = useState(0);
  useEffect(() => onExtras(() => setTick((t) => t + 1)), []);
  return tick;
}
function Kinds({ w }) {
  useExtrasVersion();
  const { kind } = useStore('settings'),
    list = Object.keys(KINDS).filter((k) => sound(w, k) && k !== kind);
  if (!list.length) return null;
  return (
    <Card title="In other kinds of Chinese">
      <dl className="kinds">
        {kind !== 'cmn' && kind !== 'zhu' && w.p && (
          <div>
            <dt>Mandarin</dt>
            <dd className="py">{pretty(w.p)}</dd>
          </div>
        )}
        {list.map((k) => (
          <div key={k}>
            <dt title={KINDS[k][1]}>{KINDS[k][0]}</dt>
            <dd className="py">
              {sound(w, k)}
              {k === 'can' && (
                <Button
                  size="small"
                  variant="text"
                  theme="default"
                  shape="square"
                  aria-label="Listen in Cantonese"
                  icon={<SoundIcon />}
                  onClick={() => speak(w.t, true)}
                />
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="from">
        {list.some((k) => k !== 'twn' && k !== 'can') && <Source w={w} n={2} />}
        {list.includes('can') && (
          <a className="src" href={SOURCES[1].url(w)} target="_blank" rel="noreferrer">
            CC-Canto
          </a>
        )}
        {list.includes('twn') && <Source w={w} n={3} />}
      </p>
    </Card>
  );
}
const REMOVE = '\0',
  NEW = '\0new'; // never deck names
/** Names a new deck, or renames one when old is set. */
export function DeckDialog({ old = '', onSave, onClose }) {
  const [name, setName] = useState(old),
    taken = name.trim() !== old && get('cats').includes(name.trim()),
    ok = name.trim() && !taken,
    done = () => {
      if (ok) onSave(name.trim());
    };
  return (
    <Dialog
      visible
      width={400}
      header={old ? 'Rename deck' : 'New deck'}
      confirmBtn={{ content: old ? 'Rename' : 'Create', disabled: !ok }}
      cancelBtn="Cancel"
      onConfirm={done}
      onClose={onClose}
    >
      <Input
        autofocus
        value={name}
        maxlength={40}
        aria-label="Deck name"
        onChange={setName}
        onEnter={done}
        placeholder="Class, week 6"
        status={taken ? 'error' : undefined}
        tips={taken ? 'You already have a deck with this name.' : undefined}
      />
    </Dialog>
  );
}
export function EntryCard({ w, onWord, sentence }) {
  const known = useStatus()(w.s) === 'known';
  const last = useStore('lastCat'),
    cats = useStore('cats') && decks(),
    { script, kind } = useStore('settings'),
    listen = kind in KINDS && kind !== 'can' && w.p ? 'Listen in Mandarin' : 'Listen',
    [writing, setWriting] = useState(false),
    [naming, setNaming] = useState(false),
    card = cardOf(w),
    other = script === 'trad' ? w.s : w.t;
  useEffect(() => setWriting(false), [w]);
  return (
    <Card className="entry">
      <div className="head">
        <h1>
          <Han w={w} />
          {other !== head(w) && (
            <span className="alt" lang={script === 'trad' ? 'zh-Hans' : 'zh-Hant'}>
              {other}
            </span>
          )}
        </h1>
        <div>
          <div className="big">
            <Reading w={w} />
            <Tooltip content={`${listen} ${K('⇧⌘P', 'Ctrl+Shift+P')}`}>
              <Button
                variant="text"
                theme="default"
                shape="square"
                icon={<SoundIcon />}
                aria-label={listen}
                disabled={!w.p && !w.jy}
                onClick={() => speakWord(w)}
              />
            </Tooltip>
          </div>
          <Tags w={w} />
        </div>
      </div>
      {defs(w).length ? (
        <>
          <Defs list={defs(w)} onWord={onWord} />
          <p className="from">
            <Source w={w} n={w.src ?? 0} />
          </p>
        </>
      ) : (
        <ChineseDefs w={w} onWord={onWord} />
      )}
      {measures(w) && (
        <p className="cl dim">
          Measure word: <Definition text={measures(w)} onWord={onWord} />
        </p>
      )}
      <div className="btns">
        <span className="pair">
          {!card && (
            <Button
              icon={<BookmarkIcon />}
              className="saved"
              title={K('⌘D', 'Ctrl+D')}
              onClick={() => save(w)}
            >
              Save to {last}
            </Button>
          )}
          <Dropdown
            trigger="click"
            minColumnWidth={160}
            options={[
              ...cats.map((c) => ({ content: c === card?.cat ? `${c} ✓` : c, value: c })),
              { content: 'New deck…', value: NEW, divider: !!card },
              ...(card
                ? [{ content: 'Remove from flashcards', value: REMOVE, theme: 'error' }]
                : []),
            ]}
            onClick={(o) =>
              o.value === REMOVE ? unsave(w) : o.value === NEW ? setNaming(true) : save(w, o.value)
            }
          >
            {card ? (
              <Button
                theme="default"
                className="saved"
                icon={<BookmarkIcon />}
                suffix={<ChevronDownIcon />}
                aria-label={`Choose deck, saved in ${card.cat}`}
              >
                In {card.cat}
              </Button>
            ) : (
              <Button shape="square" aria-label="Choose deck" icon={<ChevronDownIcon />} />
            )}
          </Dropdown>
        </span>
        {isHan(w.s) && (
          <Tooltip content="Practice writing">
            <Button
              theme="default"
              icon={<Edit1Icon />}
              aria-label="Practice writing"
              onClick={() => setWriting(true)}
            >
              <span className="txt">Practice</span>
            </Button>
          </Tooltip>
        )}
        <Tooltip content={`Copy entry ${K('⇧⌘C', 'Ctrl+Shift+C')}`}>
          <Button
            theme="default"
            shape="square"
            aria-label="Copy entry"
            icon={<CopyIcon />}
            onClick={() => copyEntry(w)}
          />
        </Tooltip>
        {sentence && (
          <Button
            theme="default"
            icon={<TextboxIcon />}
            title={K('⇧⌘D', 'Ctrl+Shift+D')}
            onClick={() => keepSentence(sentence, w)}
          >
            Save sentence
          </Button>
        )}
        <Button
          theme={known ? 'success' : 'default'}
          variant={known ? 'outline' : 'base'}
          icon={<CheckCircleIcon />}
          aria-pressed={known}
          title={K('⌘K', 'Ctrl+K')}
          onClick={() => toggleKnown(w)}
        >
          {known ? 'Known' : 'I know this'}
        </Button>
      </div>
      {naming && (
        <DeckDialog
          onClose={() => setNaming(false)}
          onSave={(name) => {
            setNaming(false);
            try {
              addDeck(name);
            } catch (e) {
              return fail(e);
            }
            save(w, name);
          }}
        />
      )}
      {writing && <Practice w={w} onClose={() => setWriting(false)} />}
    </Card>
  );
}
export function Entry({ w, onOpen, compact, sentence }) {
  const extrasTick = useExtrasVersion();
  const { script, kind } = useStore('settings'),
    top = useRef(null);
  const [more, setMore] = useState(null);
  useEffect(() => {
    top.current?.closest('.scroll')?.scrollTo(0, 0);
    setMore(null);
    const a = setTimeout(
      () =>
        setMore({ ex: examples(w, 6, script === 'trad', kind === 'can'), inside: containing(w) }),
      0,
    ); // slower lookups never hold up the entry
    const b = setTimeout(() => {
      try {
        record(w);
      } catch (e) {
        fail(e);
      }
    }, 2000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [w, script, kind, extrasTick]);
  const onWord = (x, e) => {
    const [hit] = lookup(x);
    if (!hit) return;
    if ((e?.metaKey || e?.ctrlKey) && window.desk) window.desk.newWindow(key(hit));
    else onOpen(hit);
  };
  const also = lookup(w.s).filter((x) => x !== w),
    chars = [...new Set(head(w))].filter((c) => D.chars[c]);
  return (
    <div ref={top} className="stack">
      <div className="col">
        <EntryCard w={w} onWord={onWord} sentence={sentence} />
        {others(w).map(([n, list]) => (
          <Card key={n} title={<Source w={w} n={n} />}>
            <Defs list={list} onWord={onWord} />
          </Card>
        ))}
        {also.length > 0 && (
          <Card title="Other readings">
            {also.map((x) => (
              <Row key={key(x)} w={x} onClick={() => onOpen(x)} />
            ))}
          </Card>
        )}
        {more?.ex.length > 0 && (
          <Card title="Examples">
            {more.ex.map((e) => (
              <div className="ex" key={e.zh}>
                <Tooltip content="Save sentence">
                  <Button
                    size="small"
                    variant="text"
                    theme="default"
                    shape="square"
                    aria-label={`Save sentence: ${e.en}`}
                    icon={<BookmarkIcon />}
                    onClick={() => keepSentence(script === 'trad' ? e.zh : e.s, w, e.en)}
                  />
                </Tooltip>
                <p>
                  <Zh text={script === 'trad' ? e.zh : e.s} onWord={onWord} />
                </p>
                <p className="dim">
                  {e.en}{' '}
                  <a
                    className="src"
                    href={
                      typeof e.id === 'number'
                        ? `https://tatoeba.org/en/sentences/show/${e.id}`
                        : SOURCES[2].url({ t: e.id })
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    {typeof e.id === 'number' ? 'Tatoeba' : 'Wiktionary'}
                  </a>
                  {e.yue && ' · Cantonese'}
                </p>
              </div>
            ))}
          </Card>
        )}
        {!compact && defs(w).length > 0 && (
          <ChineseDefs w={w} onWord={onWord} title="Defined in Chinese" />
        )}
      </div>
      <div className="col">
        <Kinds w={w} />
        {!compact && chars.length > 0 && (
          <Card title="Characters and stroke order">
            {chars.map((c) => (
              <div className="char" key={c}>
                <Strokes char={c} />
                <div>
                  <p>
                    <button className="lk rh" onClick={(e) => onWord(c, e)}>
                      {c}
                    </button>{' '}
                    <span className="py">{D.chars[c][1]}</span>
                  </p>
                  <p>{D.chars[c][0]}</p>
                  {directParts(c).length > 1 && (
                    <p className="dim">
                      Parts:{' '}
                      {directParts(c).map((x, i) => (
                        <span key={i}>
                          {i > 0 && ' + '}
                          {lookup(x).length ? <Zh text={x} onWord={onWord} /> : x}
                          {D.chars[x]?.[0] && ` ${D.chars[x][0].split(/[;,]/)[0]}`}
                        </span>
                      ))}
                    </p>
                  )}
                  {D.chars[c][3] && <p className="dim">{D.chars[c][3]}</p>}
                </div>
              </div>
            ))}
            <p className="from">
              <a
                className="src"
                href="https://github.com/skishore/makemeahanzi"
                target="_blank"
                rel="noreferrer"
              >
                Make Me a Hanzi
              </a>
            </p>
          </Card>
        )}
        {!compact && more?.inside.length > 0 && (
          <Card title={`Words containing ${head(w)}`}>
            <div className="two">
              {more.inside.map((x) => (
                <Row key={key(x)} w={x} onClick={(e) => onWord(x.s, e)} />
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Card,
  Dialog,
  Input,
  Link,
  Radio,
  RadioGroup,
  Select,
  Switch,
  Tooltip,
} from 'tdesign-react';
import {
  BookIcon,
  BookmarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  CreditcardIcon,
  DownloadIcon,
  Edit1Icon,
  AddIcon,
  HistoryIcon,
  PinIcon,
  ScanIcon,
  SearchIcon,
  SettingIcon,
} from 'tdesign-icons-react';
import Cards from './Cards.jsx';
import Find from './Find.jsx';
import Reader from './Reader.jsx';
import { D, KINDS, key, merge, search } from './dict.js';
import { isShortcutHelpKey, SHORTCUT_GROUPS } from './shortcuts.js';
import {
  addCards,
  addDeck,
  applyExternalSync,
  exportSyncState,
  get,
  set,
  snapshot,
  useStore,
  wordCard,
  wordOf,
} from './store.js';
import {
  copyEntry,
  DeckDialog,
  Entry,
  EntryCard,
  fail,
  K,
  keepSentence,
  mac,
  notify,
  platform,
  Row,
  save,
  speakWord,
  toggleKnown,
  undoable,
  useDark,
  win,
} from './ui.jsx';

const params = new URLSearchParams(location.search);
if (['cmn', 'zhu', ...Object.keys(KINDS)].includes(params.get('kind')))
  set('settings', (s) => ({ ...s, kind: params.get('kind') })); // the website's Hokkien page opens in Hokkien
const recent = (history, n) =>
  [...new Set(history.map((h) => h.id))].slice(0, n).map(wordOf).filter(Boolean);
const move = (hits, cur, d) => hits[Math.max(0, Math.min(hits.length - 1, hits.indexOf(cur) + d))];

const ZOOMS = [
  [1, 'Normal'],
  [1.15, 'Large'],
  [1.3, 'Larger'],
  [1.5, 'Largest'],
];
function useTheme() {
  const { theme, font, zoom, kind } = useStore('settings'),
    dark = useDark();
  D.kind = kind;
  useEffect(() => {
    window.desk?.theme(theme);
  }, [theme]);
  useLayoutEffect(() => {
    document.documentElement.setAttribute('theme-mode', dark ? 'dark' : 'light');
  }, [dark]); // before anything reads the new colors
  useEffect(() => {
    window.desk?.zoom(zoom);
    document.documentElement.style.setProperty('--zoom', zoom);
  }, [zoom]);
  useEffect(
    () =>
      window.desk?.onCmd((c) => {
        const at = ZOOMS.findIndex(([z]) => z === get('settings').zoom),
          to = { zoomin: at + 1, zoomout: at - 1, zoomreset: 0 }[c];
        if (ZOOMS[to]) set('settings', (s) => ({ ...s, zoom: ZOOMS[to][0] }));
      }),
    [],
  );
  useEffect(() => {
    document.documentElement.dataset.font = font;
    document.documentElement.dataset.os = mac ? 'mac' : win ? 'win' : 'linux';
  }, [font]);
}
const Pick = ({ k, options }) => (
  <RadioGroup
    variant="default-filled"
    value={useStore('settings')[k]}
    onChange={(v) => set('settings', (s) => ({ ...s, [k]: v }))}
  >
    {options.map(([v, l]) => (
      <Radio.Button key={v} value={v}>
        {l}
      </Radio.Button>
    ))}
  </RadioGroup>
);
const pretty = (keys) =>
  mac
    ? keys
        .replace('Control', '⌃')
        .replace('Alt', '⌥')
        .replace('Shift', '⇧')
        .replace('Command', '⌘')
        .replaceAll('+', '')
    : keys.replace('Control', 'Ctrl');
/** Click it, then press the new shortcut. Backspace turns the shortcut off. */
function KeyField({ label, value, bad, onChange }) {
  const [on, setOn] = useState(false);
  const down = (e) => {
    if (['Tab', 'Escape', 'Enter', ' '].includes(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey)
      return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Backspace' || e.key === 'Delete') return onChange('');
    const [, name] = /^(?:Key|Digit)?([A-Z0-9]|F\d+)$/.exec(e.code) ?? [],
      mods = [
        e.ctrlKey && 'Control',
        e.altKey && 'Alt',
        e.shiftKey && 'Shift',
        mac && e.metaKey && 'Command',
      ].filter(Boolean);
    if (name && mods.some((m) => m !== 'Shift')) onChange([...mods, name].join('+'));
  };
  return (
    <div className="set">
      <span>
        {label}
        {bad && <small className="bad">In use by another app</small>}
      </span>
      <Button
        theme="default"
        variant="outline"
        className="keys"
        aria-label={`${label}: ${value ? pretty(value) : 'off'}. Press new keys to change it.`}
        onFocus={() => setOn(true)}
        onBlur={() => setOn(false)}
        onKeyDown={down}
      >
        {on ? `${value ? pretty(value) : 'Off'} · press new keys` : value ? pretty(value) : 'Off'}
      </Button>
    </div>
  );
}
const LEARN = [
  { value: 'cmn', label: 'Mandarin, pinyin' },
  { value: 'zhu', label: 'Mandarin, zhuyin' },
  ...Object.entries(KINDS)
    .filter(([k]) => k !== 'twn')
    .map(([value, [name]]) => ({ value, label: name })),
];
const Learning = () => (
  <Select
    className="learn"
    aria-label="Chinese you are learning"
    value={useStore('settings').kind}
    options={LEARN}
    onChange={(v) => set('settings', (s) => ({ ...s, kind: v }))}
  />
);
// The licenses ask for these names. They stay folded away until someone wants them.
const CREDITS = [
  [
    'English definitions',
    [
      ['CC-CEDICT', 'https://cc-cedict.org', 'CC BY-SA 4.0'],
      ['CC-Canto', 'https://cantonese.org', 'by Pleco, CC BY-SA 3.0'],
      ['Wiktionary', 'https://en.wiktionary.org', 'CC BY-SA 4.0'],
      ['Unihan', 'https://www.unicode.org/charts/unihan.html', 'Unicode License'],
    ],
  ],
  [
    'Chinese definitions',
    [
      [
        '中華民國教育部《重編國語辭典修訂本》',
        'https://dict.revised.moe.edu.tw',
        'CC BY-ND 3.0 TW',
      ],
    ],
  ],
  ['Examples', [['Tatoeba', 'https://tatoeba.org', 'CC BY 2.0 FR, some converted to simplified']]],
  [
    'Strokes and parts',
    [
      [
        'Make Me a Hanzi',
        'https://github.com/skishore/makemeahanzi',
        'Arphic Public License, LGPL',
      ],
    ],
  ],
  [
    'Handwriting',
    [
      ['PaddleOCR', 'https://github.com/PaddlePaddle/PaddleOCR', 'Apache 2.0, shortened'],
      ['ONNX Runtime', 'https://onnxruntime.ai', 'MIT'],
    ],
  ],
  [
    'Search',
    [
      ['Chinese Open WordNet', 'https://bond-lab.github.io/cow/', ''],
      ['WordNet', 'https://wordnet.princeton.edu', ''],
      ['potion-base-8M', 'https://huggingface.co/minishlab/potion-base-8M', 'MIT'],
      ['complete-hsk-vocabulary', 'https://github.com/drkameleon/complete-hsk-vocabulary', 'MIT'],
    ],
  ],
  ['Interface', [['TDesign', 'https://tdesign.tencent.com', 'MIT']]],
];
function Settings({ onClose }) {
  const s = useStore('settings'),
    put = (k) => (v) => set('settings', (x) => ({ ...x, [k]: v }));
  const [keys, setKeys] = useState(null),
    [syncDir, setSyncDir] = useState(''),
    [checking, setChecking] = useState(false),
    [updateInfo, setUpdateInfo] = useState(null);
  useEffect(() => {
    window.desk?.shortcuts().then(setKeys);
    window.desk?.syncGet?.().then((d) => setSyncDir(d || ''));
  }, []);
  const shortcut = (k, label) => (
    <KeyField
      label={label}
      value={keys.keys[k]}
      bad={keys.keys[k] && !keys.active[k]}
      onChange={(v) => window.desk.shortcuts({ ...keys.keys, [k]: v }).then(setKeys, fail)}
    />
  );
  const pickSync = async () => {
    try {
      const folder = await window.desk.syncChoose();
      if (!folder) return;
      setSyncDir(folder);
      const existing = await window.desk.syncRead();
      if (existing) applyExternalSync(existing);
      await window.desk.syncWrite(exportSyncState());
      notify('success', 'Sync folder connected');
    } catch (e) {
      fail(e);
    }
  };
  const clearSync = async () => {
    try {
      await window.desk.syncClear();
      setSyncDir('');
      notify('info', 'Sync folder disconnected');
    } catch (e) {
      fail(e);
    }
  };
  const checkUpdate = async () => {
    setChecking(true);
    try {
      setUpdateInfo(await window.desk.checkUpdate());
    } catch (e) {
      fail(e);
    } finally {
      setChecking(false);
    }
  };
  return (
    <Dialog visible header="Settings" width={560} footer={null} onClose={onClose}>
      <div className="settings">
        <div className="set">
          <span>Appearance</span>
          <Pick
            k="theme"
            options={[
              ['system', 'System'],
              ['light', 'Light'],
              ['dark', 'Dark'],
            ]}
          />
        </div>
        <div className="set">
          <span>Interface size</span>
          <Pick k="zoom" options={ZOOMS} />
        </div>
        <div className="set">
          <span>I’m learning</span>
          <Learning />
        </div>
        <div className="set">
          <span>Characters</span>
          <Pick
            k="script"
            options={[
              ['simp', 'Simplified'],
              ['trad', 'Traditional'],
            ]}
          />
        </div>
        <div className="set">
          <span>Chinese font</span>
          <Pick
            k="font"
            options={[
              ['sans', 'Modern'],
              ['kai', 'Kai'],
              ['song', 'Song'],
            ]}
          />
        </div>
        <div className="set">
          <span>Color characters by tone</span>
          <Switch
            size="large"
            aria-label="Color characters by tone"
            value={s.colorChars}
            onChange={put('colorChars')}
          />
        </div>
        {keys && (
          <>
            {shortcut('quick', 'Quick lookup from any app')}
            {(mac || win) && shortcut('capture', 'Read text on screen')}
          </>
        )}
        {window.desk?.syncChoose && (
          <div className="set">
            <span>
              Sync folder
              <small>{syncDir || 'Mirror cards to iCloud Drive, Dropbox, or Syncthing'}</small>
            </span>
            <div className="btns">
              <Button theme="default" variant="outline" onClick={pickSync}>
                {syncDir ? 'Change' : 'Choose folder'}
              </Button>
              {syncDir && (
                <Button theme="default" variant="text" onClick={clearSync}>
                  Turn off
                </Button>
              )}
            </div>
          </div>
        )}
        {window.desk?.checkUpdate && (
          <div className="set">
            <span>
              Updates
              <small>
                {updateInfo ? (
                  updateInfo.upToDate ? (
                    `Hai ${updateInfo.current} is up to date.`
                  ) : (
                    <>
                      Hai {updateInfo.latest} is available.{' '}
                      <Link href={updateInfo.url} target="_blank">
                        Download
                      </Link>
                    </>
                  )
                ) : (
                  'Checks GitHub only when you ask'
                )}
              </small>
            </span>
            <Button theme="default" variant="outline" loading={checking} onClick={checkUpdate}>
              Check now
            </Button>
          </div>
        )}
        <details className="dim credits">
          <summary>Sources and licenses</summary>
          <dl>
            {CREDITS.map(([what, list]) => (
              <div key={what}>
                <dt>{what}</dt>
                <dd>
                  {list.map(([name, url, terms]) => (
                    <span key={name}>
                      <Link href={url} target="_blank">
                        {name}
                      </Link>{' '}
                      {terms}
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
          <p>Hai is independent and not connected with Pleco.</p>
        </details>
      </div>
    </Dialog>
  );
}
function History({ onOpen, onClear }) {
  const h = useStore('history'),
    days = Object.groupBy(h, (x) =>
      new Date(x.at).toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }),
    );
  return (
    <div className="page scroll">
      <div className="title">
        <h2>History</h2>
        {h.length > 0 && (
          <Button
            variant="text"
            theme="default"
            onClick={() => {
              const undo = snapshot('history');
              set('history', []);
              onClear?.();
              undoable('History cleared', undo);
            }}
          >
            Clear history
          </Button>
        )}
      </div>
      {h.length ? (
        <>
          {Object.entries(days).map(([d, list]) => (
            <Card key={d} title={d}>
              <div className="two">
                {list.map((x) => {
                  const w = wordOf(x.id);
                  return w && <Row key={x.id + x.at} w={w} onClick={() => onOpen(w)} />;
                })}
              </div>
            </Card>
          ))}
        </>
      ) : (
        <div className="blank">
          <h2>Nothing here yet</h2>
          <p className="dim">Words you look up appear here.</p>
        </div>
      )}
    </div>
  );
}
/** Search box. While a Chinese input method is composing, keys and unfinished text belong to it. */
export function SearchBox({ q, setQ, onKey, inputRef }) {
  return (
    <Input
      ref={inputRef}
      className="q"
      size="large"
      value={q}
      clearable
      aria-label="Search"
      placeholder="Characters, pinyin or English"
      prefixIcon={<SearchIcon />}
      spellCheck={false}
      onChange={(v, c) => {
        setQ(v, !!c?.e?.nativeEvent?.isComposing);
      }}
      onCompositionend={(v) => setQ(v, false)}
      onKeydown={(v, { e }) => {
        if (!e.nativeEvent.isComposing) onKey(e);
      }}
    />
  );
}
/** Holds the typed text, and the last finished text that search uses. */
function useQuery(initial = '') {
  const [text, setText] = useState(initial),
    [query, setQuery] = useState(initial),
    [mode, setMode] = useState('auto'),
    { kind } = useStore('settings');
  const change = useCallback((v, composing) => {
    setText(v);
    if (!composing) {
      setQuery(v);
      setMode('auto');
    }
  }, []);
  const found = useMemo(() => search(query, mode, kind), [query, mode, kind]),
    [meant, setMeant] = useState(null);
  useEffect(() => {
    // typing goes on while the background worker compares English meanings (never run English vectors on pinyin)
    if (!found.loose || found.kind !== 'english' || query.trim().length < 4) return;
    let live = true;
    const t = setTimeout(
      () =>
        meaning(found.fixed ?? query).then(
          (hits) => live && hits.length && setMeant({ found, hits }),
        ),
      120,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [found]);
  return {
    text,
    query,
    mode,
    setMode,
    change,
    result: useMemo(
      () => (meant?.found === found ? merge(found, meant.hits) : found),
      [found, meant],
    ),
  };
}
let helper,
  asked = 0;
const waiting = new Map();
function meaning(text) {
  if (!helper) {
    helper = new Worker(new URL('./meaning.worker.js', import.meta.url), { type: 'module' });
    helper.onmessage = ({ data }) => {
      waiting.get(data.id)?.(data.hits);
      waiting.delete(data.id);
    };
    helper.onerror = () => {
      waiting.forEach((done) => done([]));
      waiting.clear();
      helper = null;
    };
  }
  return new Promise((done) => {
    waiting.set(++asked, done);
    helper.postMessage({ id: asked, text, base: new URL('data/', document.baseURI).href });
  });
}
const Switcher = ({ r, setMode }) =>
  (r.kind === 'pinyin' || r.kind === 'english') &&
  r.other > 0 && (
    <RadioGroup size="small" variant="default-filled" value={r.kind} onChange={setMode}>
      <Radio.Button value="pinyin">{KINDS[get('settings').kind]?.[0] ?? 'Pinyin'}</Radio.Button>
      <Radio.Button value="english">English</Radio.Button>
    </RadioGroup>
  );

/** One line of the sidebar. Words can be dropped on a category. */
function NavItem({ icon, label, n, k, on, onGo, onWord }) {
  const [over, setOver] = useState(false);
  return (
    <Tooltip content={k ? `${label} ${k}` : label} placement="right">
      <Button
        block
        variant="text"
        className={`nav${on ? ' on' : ''}${over ? ' over' : ''}`}
        theme="default"
        icon={icon}
        aria-label={label}
        aria-current={on ? 'page' : undefined}
        onClick={onGo}
        {...(onWord && {
          onDragOver: (e) => {
            if (e.dataTransfer.types.includes('text/x-word')) {
              e.preventDefault();
              setOver(true);
            }
          },
          onDragLeave: () => setOver(false),
          onDrop: (e) => {
            e.preventDefault();
            setOver(false);
            const w = wordOf(e.dataTransfer.getData('text/x-word'));
            if (w) onWord(w);
          },
        })}
      >
        <span className="lbl">{label}</span>
        {!!n && <span className="n">{n > 999 ? '999+' : n}</span>}
      </Button>
    </Tooltip>
  );
}
const VIEWS = ['dict', 'reader', 'cards', 'history'],
  start = params.get('view');
function listenForShortcutHelp(setOpen) {
  const onKeyDown = (e) => {
    if (!isShortcutHelpKey(e)) return;
    const target = e.target;
    const plainQuestion = e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey;
    const typing =
      target?.isContentEditable ||
      target?.closest?.('input, textarea, select, [contenteditable="true"]');
    if (plainQuestion && typing) return;
    e.preventDefault();
    setOpen(true);
  };
  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
function ShortcutHelp({ onClose }) {
  const [globalKeys, setGlobalKeys] = useState(null);
  useEffect(() => {
    if (!window.desk?.shortcuts) {
      setGlobalKeys(false);
      return;
    }
    let live = true;
    window.desk
      .shortcuts()
      .then(({ keys }) => {
        if (live) setGlobalKeys(keys ?? {});
      })
      .catch(() => {
        if (live) setGlobalKeys(false);
      });
    return () => {
      live = false;
    };
  }, []);
  const globalKey = (name) => {
    if (globalKeys === false) return 'Desktop app only';
    if (!globalKeys) return 'Loading…';
    return globalKeys[name] ? pretty(globalKeys[name]) : 'Off';
  };
  return (
    <Dialog
      visible
      header="Keyboard shortcuts"
      width="min(620px, calc(100vw - 24px))"
      footer={null}
      onClose={onClose}
    >
      <div className="shortcuts">
        <p className="shortcut-note">
          Press <kbd>?</kbd> or <kbd>{mac ? '⌘/' : 'Ctrl+/'}</kbd> in the main window to open this
          guide. Menu shortcuts apply in the desktop app; Reader arrow-key navigation also works in
          the browser.
        </p>
        {SHORTCUT_GROUPS.map(({ title, items }) => (
          <section className="shortcut-group" key={title}>
            <h3>{title}</h3>
            <div className="shortcut-list">
              {items.map(({ label, mac: macKeys, other }) => (
                <div className="shortcut-row" key={label}>
                  <span>{label}</span>
                  <div className="shortcut-keys">
                    <kbd>{mac ? macKeys : other}</kbd>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
        <section className="shortcut-group">
          <h3>Quick Lookup</h3>
          <div className="shortcut-row">
            <span>Open from any app</span>
            <div className="shortcut-keys">
              <kbd>{globalKey('quick')}</kbd>
            </div>
          </div>
          {(mac || win) && (
            <div className="shortcut-row">
              <span>Read text on screen</span>
              <div className="shortcut-keys">
                <kbd>{globalKey('capture')}</kbd>
              </div>
            </div>
          )}
          <p className="shortcut-note">Change these global shortcuts in Settings.</p>
        </section>
      </div>
    </Dialog>
  );
}
export function Main() {
  useTheme();
  const S = useQuery(),
    history = useStore('history'),
    cards = useStore('cards'),
    cats = useStore('cats'),
    settings = useStore('settings');
  const [view, setView] = useState(VIEWS.includes(start) ? start : 'dict'),
    [cat, setCat] = useState(null),
    [finding, setFinding] = useState(false),
    [settingsOpen, setSettings] = useState(false),
    [shortcutsOpen, setShortcutsOpen] = useState(false),
    [studying, setStudying] = useState(false),
    [naming, setNaming] = useState(false),
    [confirmRecent, setConfirmRecent] = useState(false);
  const [nav, setNav] = useState(() => {
      const w = wordOf(params.get('word') ?? '');
      return { stack: w ? [w] : [], i: w ? 0 : -1 };
    }),
    readerWord = useRef(null),
    opener = useRef(null),
    input = useRef(null),
    entry = useRef(null),
    list = useRef(null);
  const cur = nav.stack[nav.i],
    hits = S.query.trim() ? S.result.hits : recent(history, 30);
  const go = (w) =>
    setNav(({ stack, i }) =>
      stack[i] === w
        ? { stack, i }
        : { stack: [...stack.slice(Math.max(0, i - 99), i + 1), w], i: Math.min(i, 99) + 1 },
    );
  const shown = useRef(0);
  useEffect(() => {
    shown.current = Date.now();
  }, [cur]);
  // Typing and arrowing do not fill up Back, but a word you stopped to read stays in it
  const replace = (w) =>
    Date.now() - shown.current > 2000
      ? go(w)
      : setNav(({ stack, i }) =>
          i < 0 ? { stack: [w], i: 0 } : { stack: stack.with(i, w).slice(0, i + 1), i },
        );
  const open = (w) => {
    setView('dict');
    go(w);
  };
  useEffect(() => {
    if (S.query.trim() && S.result.hits[0]) replace(S.result.hits[0]);
    list.current?.scrollTo(0, 0);
  }, [S.result]);
  const type = (v, composing) => {
    S.change(v, composing);
    if (v) setView('dict');
  };
  const focusSearch = () => {
    const el = document.querySelector('.q input');
    el?.focus();
    el?.select();
  };
  // Words sent by the browser extension. Only words in the dictionary are accepted.
  const links = async () => {
    for (const { action, ids } of (await window.desk?.links()) ?? []) {
      const words = ids.map(wordOf).filter(Boolean);
      if (!words.length) notify('warning', 'That word is not in the dictionary');
      else if (action === 'word') open(words[0]);
      else
        try {
          const r = addCards(words.map((w) => wordCard(w)));
          setCat(null);
          setView('cards');
          notify(
            'success',
            `${r.added} ${r.added === 1 ? 'word' : 'words'} added from your browser${r.skipped ? `, ${r.skipped} already saved` : ''}`,
            6000,
          );
        } catch (e) {
          fail(e);
        }
    }
  };
  useEffect(() => {
    if (!window.desk) return;
    const t = setTimeout(() => meaning(''), 1500);
    return () => clearTimeout(t);
  }, []); // the app has the files already, the website waits until they are needed
  const cmd = useRef(null);
  cmd.current = (name) => {
    if (studying && name !== 'play') return;
    const w = studying || view === 'reader' ? readerWord.current?.w : view === 'dict' ? cur : null;
    ({
      search: focusSearch,
      find: () => setFinding((f) => !f),
      settings: () => setSettings(true),
      dict: () => setView('dict'),
      reader: () => setView('reader'),
      cards: () => {
        setCat(null);
        setView('cards');
      },
      history: () => setView('history'),
      openfile: () => {
        setView('reader');
        setTimeout(() => opener.current?.(), 50);
      },
      back: () => setNav((n) => ({ ...n, i: Math.max(Math.min(0, n.i), n.i - 1) })),
      forward: () => setNav((n) => ({ ...n, i: Math.min(n.stack.length - 1, n.i + 1) })),
      save: () => w && save(w),
      play: () => w && speakWord(w),
      copy: () => w && copyEntry(w),
      known: () => w && toggleKnown(w),
      sentence: () =>
        view === 'reader' &&
        w &&
        readerWord.current.sentence &&
        keepSentence(readerWord.current.sentence, w),
    })[name]?.();
  };
  useEffect(() => {
    focusSearch();
    const offShortcutHelp = listenForShortcutHelp(setShortcutsOpen);
    const off = [
      window.desk?.onCmd((c) => cmd.current(c)),
      window.desk?.onWord((id) => {
        const w = wordOf(id);
        if (w) open(w);
      }),
      window.desk?.onLink(links),
      window.desk?.onSyncExternal?.((data) => applyExternalSync(data)),
    ];
    window.desk
      ?.syncRead?.()
      .then((data) => {
        if (data) applyExternalSync(data);
      })
      .catch(() => {});
    links();
    if (start && !VIEWS.includes(start)) cmd.current(start);
    return () => {
      offShortcutHelp();
      off.forEach((f) => f?.());
    };
  }, []);
  const keyDown = (e) => {
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (d && hits.length) {
      e.preventDefault();
      const w = move(hits, cur, d);
      replace(w);
      requestAnimationFrame(() =>
        list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }),
      );
    }
    if (e.key === 'Enter' && cur) entry.current?.focus();
  };
  const waiting = {};
  for (const c of cards) if (c.due <= Date.now()) waiting[c.cat] = (waiting[c.cat] ?? 0) + 1;
  const due = Object.values(waiting).reduce((a, b) => a + b, 0),
    blank = !S.query.trim() && !hits.length,
    isRecent = !S.query.trim() && hits.length > 0;
  useEffect(() => {
    if (!isRecent) setConfirmRecent(false);
  }, [isRecent]);
  useEffect(() => {
    if (!confirmRecent) return;
    const t = setTimeout(() => setConfirmRecent(false), 5000);
    const onDown = (e) => {
      if (!e.target?.closest?.('.recent-head')) setConfirmRecent(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setConfirmRecent(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [confirmRecent]);
  const clearRecent = () => {
    const undo = snapshot('history'),
      prevNav = nav;
    setConfirmRecent(false);
    set('history', []);
    setNav({ stack: [], i: -1 });
    undoable('Recent cleared', () => {
      undo();
      setNav(prevNav);
    });
  };
  const dropRecent = (w) => {
    const id = key(w),
      undo = snapshot('history'),
      prevNav = nav;
    set('history', (h) => h.filter((x) => x.id !== id));
    setNav(({ stack, i }) => {
      const next = stack.filter((x) => key(x) !== id);
      return { stack: next, i: Math.min(i, next.length - 1) };
    });
    undoable('Removed from recent', () => {
      undo();
      setNav(prevNav);
    });
  };
  const item = (id, label, icon, k, n) => (
    <NavItem
      label={label}
      icon={icon}
      k={k}
      n={n}
      on={view === id && cat === null}
      onGo={() => {
        setCat(null);
        setView(id);
      }}
    />
  );
  const drag = (e) => {
    const x = e.clientX,
      w = settings.listWidth;
    e.target.setPointerCapture(e.pointerId);
    const m = (v) =>
      set('settings', (s) => ({
        ...s,
        listWidth: Math.max(200, Math.min(520, w + v.clientX - x)),
      }));
    e.target.onpointermove = m;
    e.target.onpointerup = () => {
      e.target.onpointermove = null;
    };
  };
  const nudge = (e) => {
    const d = { ArrowLeft: -20, ArrowRight: 20 }[e.key];
    if (d)
      set('settings', (s) => ({ ...s, listWidth: Math.max(200, Math.min(520, s.listWidth + d)) }));
  };
  return (
    <div className={`app ${window.desk ? (mac ? 'mac' : win ? 'win' : 'linux') : 'web'}`}>
      <header className="top" inert={studying ? '' : undefined}>
        <Button
          variant="text"
          shape="square"
          theme="default"
          aria-label="Back"
          disabled={nav.i < 1}
          icon={<ChevronLeftIcon />}
          onClick={() => cmd.current('back')}
        />
        <Button
          variant="text"
          shape="square"
          theme="default"
          aria-label="Forward"
          disabled={nav.i >= nav.stack.length - 1}
          icon={<ChevronRightIcon />}
          onClick={() => cmd.current('forward')}
        />
        <SearchBox q={S.text} setQ={type} onKey={keyDown} inputRef={input} />
        <Tooltip content={`Find a character ${K('⇧⌘F', 'Ctrl+Shift+F')}`}>
          <Button
            theme="default"
            size="large"
            aria-expanded={finding}
            aria-label="Find a character by drawing or parts"
            icon={<Edit1Icon />}
            onClick={() => setFinding(!finding)}
          >
            <span className="lbl">Draw</span>
          </Button>
        </Tooltip>
        {window.desk && (mac || win) && (
          <Tooltip content="Read text on screen">
            <Button
              theme="default"
              size="large"
              shape="square"
              aria-label="Read text on screen"
              icon={<ScanIcon />}
              onClick={() => window.desk.capture()}
            />
          </Tooltip>
        )}
      </header>
      {finding && (
        <Find
          prefix={/^[\u3400-\u9fff]+$/.test(S.text) ? S.text : ''}
          onClose={() => {
            setFinding(false);
            focusSearch();
          }}
          onPick={(c) => {
            if ([...c].length > 1) return type(c, false);
            type(/^[\u3400-\u9fff]*$/.test(S.text) ? S.text + c : c, false);
          }}
        />
      )}
      <nav className="side" aria-label="Sidebar" inert={studying ? '' : undefined}>
        {item('dict', 'Dictionary', <SearchIcon />, K('⌘1', 'Ctrl+1'))}
        {item('reader', 'Reader', <BookIcon />, K('⌘2', 'Ctrl+2'))}
        {item('cards', 'Flashcards', <CreditcardIcon />, K('⌘3', 'Ctrl+3'), due)}
        {item('history', 'History', <HistoryIcon />, K('⌘4', 'Ctrl+4'))}
        <div className="lbl decks">
          <p>Decks</p>
          <Button
            size="small"
            variant="text"
            theme="default"
            shape="square"
            aria-label="New deck"
            icon={<AddIcon />}
            onClick={() => setNaming(true)}
          />
        </div>
        <div className="cats">
          {cats.map((c) => (
            <NavItem
              key={c}
              label={c}
              n={waiting[c]}
              icon={<BookmarkIcon />}
              on={view === 'cards' && cat === c}
              onGo={() => {
                setCat(c);
                setView('cards');
              }}
              onWord={(w) => save(w, c)}
            />
          ))}
        </div>
        {!window.desk && (
          <Button
            block
            variant="text"
            theme="default"
            className="nav get"
            href="../"
            aria-label="Get the app"
            icon={<DownloadIcon />}
          >
            <span className="lbl">Get the app</span>
          </Button>
        )}
        <Button
          block
          variant="text"
          theme="default"
          className="nav last"
          aria-label="Settings"
          icon={<SettingIcon />}
          onClick={() => setSettings(true)}
        >
          <span className="lbl">Settings</span>
        </Button>
      </nav>
      <main>
        {view === 'dict' && (
          <div
            className={blank ? 'dict blankdict' : 'dict'}
            style={{ '--list': `${settings.listWidth}px` }}
          >
            <div className="list" ref={list}>
              <div
                className={`lhead${isRecent ? ' recent-head' : ''}${confirmRecent ? ' confirming' : ''}`}
              >
                <span className="dim" role="status">
                  {!S.query.trim()
                    ? hits.length
                      ? 'Recent'
                      : ''
                    : `${hits.length === 200 ? '200+' : hits.length} ${hits.length === 1 ? 'result' : 'results'}${S.result.fixed ? ` for “${S.result.fixed}”` : ''}`}
                </span>
                {isRecent ? (
                  confirmRecent ? (
                    <div className="recent-confirm" role="group" aria-label="Confirm clear recent">
                      <Button size="small" theme="danger" onClick={clearRecent}>
                        Are you sure?
                      </Button>
                      <Button
                        size="small"
                        variant="text"
                        theme="default"
                        onClick={() => setConfirmRecent(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="recent-x"
                      aria-label="Clear recent"
                      title="Clear recent"
                      onClick={() => setConfirmRecent(true)}
                    >
                      <CloseIcon size="14px" />
                    </button>
                  )
                ) : (
                  <Switcher r={S.result} setMode={S.setMode} />
                )}
              </div>
              {hits.map((w) =>
                isRecent ? (
                  <div className="row-wrap" key={key(w)}>
                    <Row
                      w={w}
                      on={w === cur}
                      onClick={() => {
                        replace(w);
                      }}
                    />
                    <button
                      type="button"
                      className="row-x"
                      aria-label={`Remove ${w.s} from recent`}
                      title="Remove from recent"
                      onClick={() => dropRecent(w)}
                    >
                      <CloseIcon size="13px" />
                    </button>
                  </div>
                ) : (
                  <Row
                    key={key(w)}
                    w={w}
                    on={w === cur}
                    onClick={() => {
                      replace(w);
                    }}
                  />
                ),
              )}
              {S.query.trim() && !hits.length && (
                <p className="dim pad16">No match for “{S.query.trim()}”.</p>
              )}
            </div>
            <div
              className="split"
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize results"
              aria-valuenow={settings.listWidth}
              aria-valuemin={200}
              aria-valuemax={520}
              tabIndex={0}
              onPointerDown={drag}
              onKeyDown={nudge}
              onDoubleClick={() => set('settings', (s) => ({ ...s, listWidth: 290 }))}
            />
            <article className="scroll" tabIndex={-1} ref={entry} aria-label="Entry">
              {cur ? (
                <Entry w={cur} onOpen={go} />
              ) : (
                <div className="hello">
                  <h2>Look up a word</h2>
                  <p className="dim">Characters, pinyin or English.</p>
                  <div className="btns">
                    {['学习', 'nǐ hǎo', 'ocean'].map((x) => (
                      <Button key={x} theme="default" onClick={() => type(x, false)}>
                        {x}
                      </Button>
                    ))}
                  </div>
                  {due > 0 && (
                    <Button size="large" onClick={() => cmd.current('cards')}>
                      {due} {due === 1 ? 'card' : 'cards'} to study
                    </Button>
                  )}
                  {!history.length && (
                    <p className="set">
                      <span>I’m learning</span>
                      <Learning />
                    </p>
                  )}
                </div>
              )}
            </article>
          </div>
        )}
        {view === 'reader' && (
          <Reader
            opener={opener}
            onSelect={(w, sentence) => {
              readerWord.current = w && { w, sentence };
            }}
          />
        )}
        {view === 'cards' && (
          <Cards
            onSearch={() => {
              setView('dict');
              S.change('', false);
              setTimeout(focusSearch, 0);
            }}
            onCard={(w) => {
              readerWord.current = w && { w };
            }}
            cat={cat}
            setCat={setCat}
            onOpen={open}
            setBusy={setStudying}
          />
        )}
        {view === 'history' && (
          <History onOpen={open} onClear={() => setNav({ stack: [], i: -1 })} />
        )}
      </main>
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
            setCat(name);
            setView('cards');
          }}
        />
      )}
      {settingsOpen && <Settings onClose={() => setSettings(false)} />}
      {shortcutsOpen && <ShortcutHelp onClose={() => setShortcutsOpen(false)} />}
    </div>
  );
}

/** The small panel that opens over other apps. */
export function Quick() {
  useTheme();
  const S = useQuery(params.get('q') ?? ''),
    [cur, setCur] = useState(S.result.hits[0]),
    [pin, setPin] = useState(false),
    [shortcutsOpen, setShortcutsOpen] = useState(false),
    hits = S.result.hits,
    scroller = useRef(null),
    state = useRef({});
  state.current = { cur };
  const focus = () => {
    const el = document.querySelector('.q input');
    el?.focus();
    el?.select();
  };
  useEffect(() => {
    setCur(S.result.hits[0]);
    scroller.current?.scrollTo(0, 0);
  }, [S.result]);
  useEffect(() => {
    focus();
    const offShortcutHelp = listenForShortcutHelp(setShortcutsOpen);
    const off = [
      window.desk?.onQuick((t) => {
        S.change(t, false);
        setTimeout(focus, 0);
      }),
      window.desk?.onCmd((c) => {
        const w = state.current.cur;
        if (w) ({ save, play: () => speakWord(w), copy: copyEntry, known: toggleKnown })[c]?.(w);
      }),
    ];
    return () => {
      offShortcutHelp();
      off.forEach((f) => f?.());
    };
  }, []);
  const keys = (e) => {
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (e.key === 'Escape') {
      if (shortcutsOpen) setShortcutsOpen(false);
      else window.desk?.hideQuick();
    } else if (d && hits.length) {
      e.preventDefault();
      setCur(move(hits, cur, d));
      requestAnimationFrame(() =>
        document.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }),
      );
    } else if (e.key === 'Enter' && cur) window.desk?.openMain(key(cur));
  };
  return (
    <div className="quick">
      <div className="qtop">
        <SearchBox q={S.text} setQ={S.change} onKey={keys} />
        <Tooltip content={pin ? 'Unpin' : 'Keep open'}>
          <Button
            variant={pin ? 'base' : 'text'}
            theme="default"
            shape="square"
            size="large"
            aria-label="Keep panel open"
            aria-pressed={pin}
            icon={<PinIcon />}
            onClick={() => {
              setPin(!pin);
              window.desk?.pinQuick(!pin);
            }}
          />
        </Tooltip>
      </div>
      <div className="scroll" ref={scroller}>
        {cur ? (
          <EntryCard w={cur} onWord={(x) => S.change(x, false)} />
        ) : (
          <p className="dim pad16">
            {S.query ? 'No match.' : 'Copy Chinese text, then press the shortcut.'}
          </p>
        )}
        {hits.length > 1 && (
          <div className="qlist">
            {hits.slice(0, 30).map((w) => (
              <Row key={key(w)} w={w} on={w === cur} onClick={() => setCur(w)} />
            ))}
          </div>
        )}
      </div>
      <footer>
        <span>
          <kbd>{K('⏎', 'Enter')}</kbd> Full entry
        </span>
        <span>
          <kbd>{K('⌘D', 'Ctrl+D')}</kbd> Save
        </span>
        <span>
          <kbd>Esc</kbd> Close
        </span>
      </footer>
      {shortcutsOpen && <ShortcutHelp onClose={() => setShortcutsOpen(false)} />}
    </div>
  );
}

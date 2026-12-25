import { createRoot } from 'react-dom/client';
import { ConfigProvider, Loading } from 'tdesign-react';
import enUS from 'tdesign-react/es/locale/en_US';
import 'tdesign-react/es/style/index.css';
import './app.css';
import { Main, Quick } from './App.jsx';
import { init, search } from './dict.js';
import { initShapes } from './draw.js';

const quick = new URLSearchParams(location.search).get('view') === 'quick';
const root = createRoot(document.getElementById('root'));
const load = (n) => fetch(`data/${n}.json`).then((r) => { if (!r.ok) throw new Error(n); return r.json(); });
root.render(<div className="boot"><Loading text="Opening the dictionary" /></div>);
Promise.all(['words', 'chars', 'examples', 'simp', 'sounds', 'english'].map(load)).then(([words, chars, examples, simp, sounds, english]) => {
  init({ words, chars, examples, simp, sounds, english });
  root.render(<ConfigProvider globalConfig={{ ...enUS, animation: { exclude: ['ripple'] } }}>{quick ? <Quick /> : <Main />}</ConfigProvider>);
  setTimeout(() => search('ready'), 200); // makes the English index before the first keystroke
  if (!quick) load('shapes').then(initShapes);
}).catch((e) => root.render(<p className="boot">The dictionary files could not be read ({e.message}). Reinstall Hai to repair them.</p>));

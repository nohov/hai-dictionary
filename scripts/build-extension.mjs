// Builds the browser extension into release/hai-browser-extension. Run: npm run extension
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'vite';
const out = 'release/hai-browser-extension';
rmSync(out, { recursive: true, force: true });
await build({ configFile: false, publicDir: false, logLevel: 'warn', build: { outDir: out, lib: { entry: 'extension/background.js', name: 'hai', formats: ['iife'], fileName: () => 'background.js' } } });
for (const f of ['manifest.json', 'content.js', 'popup.html', 'popup.js']) cpSync(`extension/${f}`, `${out}/${f}`);
mkdirSync(`${out}/data`);
for (const f of ['chars', 'simp']) cpSync(`public/data/${f}.json`, `${out}/data/${f}.json`);
// CC-CEDICT only: the browser reloads this file after every pause, so it has to stay small
writeFileSync(`${out}/data/words.json`, JSON.stringify(JSON.parse(readFileSync('public/data/words.json')).filter((w) => !w[8]).map((w) => w.slice(0, 8))));
cpSync('build/icon-128.png', `${out}/icon.png`); cpSync('NOTICES.md', `${out}/NOTICES.md`);

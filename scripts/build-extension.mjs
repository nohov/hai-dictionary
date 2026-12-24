// Builds the browser extension into release/hai-browser-extension. Run: npm run extension
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { build } from 'vite';
const out = 'release/hai-browser-extension';
rmSync(out, { recursive: true, force: true });
await build({ configFile: false, publicDir: false, logLevel: 'warn', build: { outDir: out, lib: { entry: 'extension/background.js', name: 'hai', formats: ['iife'], fileName: () => 'background.js' } } });
for (const f of ['manifest.json', 'content.js', 'popup.html', 'popup.js']) cpSync(`extension/${f}`, `${out}/${f}`);
mkdirSync(`${out}/data`);
for (const f of ['words', 'chars', 'simp']) cpSync(`public/data/${f}.json`, `${out}/data/${f}.json`);
cpSync('build/icon-128.png', `${out}/icon.png`); cpSync('NOTICES.md', `${out}/NOTICES.md`);

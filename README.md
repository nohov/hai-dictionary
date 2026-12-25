# Hai

A free Chinese dictionary, reader and flashcard app for Mac and Windows. Works offline, with no account.

**[Try it in your browser](https://nohov.github.io/hai-dictionary/app/)** · **[Download](https://github.com/nohov/hai-dictionary/releases/latest)** · [Website](https://nohov.github.io/hai-dictionary/)

![Reading a Chinese story with unknown words marked](launch/shots/reader.webp)

- Search about 339,000 entries by characters, sound or English, with typos, first letters (`xh`) or a description ("feeling homesick"). Every definition names its source and links to it
- Mandarin (pinyin or zhuyin), Cantonese, Hokkien, Teochew, Hakka, Shanghainese and more
- Find a character by drawing it, or by its parts
- Read TXT, PDF, EPUB and DOCX files with the words you don't know marked
- Save words and sentences as flashcards
- Look up copied text from any app with a shortcut

Found a wrong word split or a bug? Open an issue with the sentence and what you expected. Hai is an independent project. Sources and licenses for the dictionary data are in [NOTICES.md](NOTICES.md).

## Build it

Electron, React and TDesign.

    npm install
    npm start        # build and open the app
    npm test         # search, parts, scheduling and handwriting checks
    npm run mac      # release/mac-arm64/Hai.app and a zip
    npm run win      # release/*.zip for Windows x64
    npm run extension  # release/hai-browser-extension, load it unpacked in Chrome or Edge
    npm run data     # rebuild public/data from data-src
    npm run ocr      # rebuild the Mac text reader (needs Xcode tools)

Tests that drive the real app: `npx electron scripts/smoke.cjs <fixtures> <screenshots>` drives the real app with a temporary profile. So do `npx electron scripts/ux.cjs` (focus, keeping your place, interruptions, interface size) and `PART=0 npx electron scripts/layout.cjs <screenshots>` (every screen at eight sizes; run `PART=1` for the other half).

The name is in `package.json` (`productName`), `electron/main.cjs`, `index.html` and the Settings text.

## License

The code is [GPL-3.0](LICENSE). The dictionary data keeps its own licenses, listed in [NOTICES.md](NOTICES.md).

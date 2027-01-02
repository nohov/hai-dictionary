<div align="center">

<img src="build/icon-128.png" width="96" alt="Hai icon">

# Hai 海

**A free, offline Chinese dictionary, reader, and flashcard app for Mac, Windows, Linux, and the browser.**

[![Release](https://img.shields.io/github/v/release/nohov/hai-dictionary?style=flat-square&color=1f4fd1)](https://github.com/nohov/hai-dictionary/releases/latest)
[![Tests](https://img.shields.io/github/actions/workflow/status/nohov/hai-dictionary/test.yml?branch=main&style=flat-square&label=tests)](https://github.com/nohov/hai-dictionary/actions/workflows/test.yml)
[![License: GPL-3.0](https://img.shields.io/github/license/nohov/hai-dictionary?style=flat-square)](LICENSE)
[![Downloads](https://img.shields.io/github/downloads/nohov/hai-dictionary/total?style=flat-square)](https://github.com/nohov/hai-dictionary/releases)

**[Download](#install)** &nbsp;·&nbsp; **[Try it in your browser](https://nohov.github.io/hai-dictionary/app/)** &nbsp;·&nbsp; **[Website](https://nohov.github.io/hai-dictionary/)** &nbsp;·&nbsp; **[Browser extension](extension/README.md)**

<a href="https://nohov.github.io/hai-dictionary/shots/hai-demo.mp4" title="Watch the demo with sound"><img src=".github/readme/demo.webp" alt="Hai demo: drawing 你 and 好 by hand, reading the entry for 你好, saving it to a deck, and the Anki export menu"></a>

<sub><a href="https://nohov.github.io/hai-dictionary/shots/hai-demo.mp4">Watch the demo with sound (50 seconds)</a></sub>

</div>

<table>
<tr>
<td width="33%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/draw-dark.webp"><img src=".github/readme/draw.webp" alt="A quickly drawn 好, with 好 as the first match"></picture><br><b>Draw it</b><br>Write characters with your mouse or trackpad—joined strokes work offline via on-device recognition.</td>
<td width="33%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/reader-dark.webp"><img src=".github/readme/reader.webp" alt="A Chinese story with unknown words marked"></picture><br><b>Read it</b><br>Open PDF, EPUB, DOCX, or TXT files with unknown words marked by your HSK level and saved cards.</td>
<td width="33%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/study-dark.webp"><img src=".github/readme/study.webp" alt="A flashcard for 安静 with its pinyin and meaning"></picture><br><b>Remember it</b><br>Built-in FSRS flashcards, one-click AnkiConnect push, and Anki/Pleco import & export.</td>
</tr>
</table>

- **339,000 entries with clickable sources** — CC-CEDICT, CC-Canto, Wiktionary, Unihan, and Taiwan's MOE dictionary
- **Forgiving instant search** — characters, pinyin, zhuyin, English, typos, first letters (`xh`), wildcards (`学?`), or meaning (`"feeling homesick"`)
- **Beyond Mandarin** — Cantonese (Jyutping), Hokkien, Teochew, Hakka, Shanghainese, and more
- **Anki & Pleco friendly** — import Pleco card exports, send decks straight to Anki via AnkiConnect, or export Anki `.txt` files
- **Quick Lookup & Screen OCR** — look up copied text from any app or capture Chinese directly off your screen on Mac and Windows
- **100% offline & private** — no account, no telemetry; optionally sync decks via an iCloud Drive, Dropbox, or Syncthing folder

## Install

| Platform | Needs | Direct download |
|---|---|---|
| **Mac (Apple silicon)** | M1 or later | [Hai-0.3.1-mac.dmg](https://github.com/nohov/hai-dictionary/releases/download/v0.3.1/Hai-0.3.1-mac.dmg) |
| **Mac (Intel)** | x86_64 | [Hai-0.3.1-mac-intel.dmg](https://github.com/nohov/hai-dictionary/releases/download/v0.3.1/Hai-0.3.1-mac-intel.dmg) |
| **Windows** | 64-bit (Windows 10/11) | [Hai-0.3.1-setup.exe](https://github.com/nohov/hai-dictionary/releases/download/v0.3.1/Hai-0.3.1-setup.exe) |
| **Linux** | x86_64 | [.AppImage](https://github.com/nohov/hai-dictionary/releases/download/v0.3.1/Hai-0.3.1-linux-x86_64.AppImage) · [.deb](https://github.com/nohov/hai-dictionary/releases/download/v0.3.1/Hai-0.3.1-linux-amd64.deb) |
| **Browser / Phone** | Any modern browser (offline PWA) | [Open Hai](https://nohov.github.io/hai-dictionary/app/) |
| **Browser extension** | Chrome / Edge or Firefox | [Chrome/Edge `.zip`](https://github.com/nohov/hai-dictionary/releases/download/v0.3.1/hai-browser-extension.zip) · [Firefox `.zip`](https://github.com/nohov/hai-dictionary/releases/download/v0.3.1/hai-extension-firefox.zip) ([docs](extension/README.md)) |

<details>
<summary>First-time launch on Mac or Windows (unsigned build)</summary>

Hai is not code-signed with Apple or Microsoft yet, so your computer shows a warning the first time you open it:

- **Mac:** Open the `.dmg`, drag Hai into Applications, and open it. When the warning appears, click **Done**, then go to **System Settings → Privacy & Security**, scroll down, and click **Open Anyway**.
- **Windows:** Open the `.exe`. If SmartScreen appears, click **More info → Run anyway**.

</details>

Package manager manifests (Homebrew, Winget, DFSG-free Linux builds) live in [packaging/](packaging/README.md).

## Is this Pleco for PC?

No. Pleco has no Windows, Mac, or web version, and Hai is an independent open source project not connected with Pleco Software. Hai can import your Pleco flashcards, though it has no native phone app, paid dictionaries, or studio-recorded audio (and about 77,000 literary entries are defined only in Chinese). See [what works on a computer](https://nohov.github.io/hai-dictionary/pleco-for-pc/), [in a browser](https://nohov.github.io/hai-dictionary/pleco-web-version/), and [how the alternatives compare](https://nohov.github.io/hai-dictionary/pleco-alternatives/).

## Help out

- [Report a bug or request a feature](https://github.com/nohov/hai-dictionary/issues/new/choose)
- [Join Discussions](https://github.com/nohov/hai-dictionary/discussions)
- [Build and contribute to Hai](CONTRIBUTING.md) — look for [`good first issue`](https://github.com/nohov/hai-dictionary/labels/good%20first%20issue) labels to jump in

## License

The code is [GPL-3.0](LICENSE). Dictionary datasets keep their own licenses, listed in [NOTICES.md](NOTICES.md). Set `HAI_FREE_ONLY=1` when building to exclude non-DFSG (`CC BY-ND`) data.

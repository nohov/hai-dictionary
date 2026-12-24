# Data and software in Hai

Hai is an independent app. It is not made by, or connected with, Pleco Software.

| What | Source | License |
|---|---|---|
| Dictionary | CC-CEDICT, https://cc-cedict.org | CC BY-SA 4.0 |
| Example sentences | Tatoeba, https://tatoeba.org. Sentence ids are kept in `examples.json`. Traditional sentences are also shown converted to simplified. | CC BY 2.0 FR |
| Character definitions and parts | Make Me a Hanzi `dictionary.txt`, https://github.com/skishore/makemeahanzi | LGPL 3 or later |
| Stroke shapes | Make Me a Hanzi through hanzi-writer-data, from Arphic fonts | Arphic Public License, in `dist/data/ARPHICPL.TXT` |
| Word splitting frequencies | jieba, https://github.com/fxsjy/jieba | MIT |
| HSK levels and word frequency | https://github.com/drkameleon/complete-hsk-vocabulary | MIT |
| Software | TDesign, React, Hanzi Writer, Electron, JSZip | MIT |
| Software | PDF.js | Apache 2.0 |
| Software | Mammoth | BSD 2-Clause |

The word, character and stroke files in `public/data` are converted by `scripts/build-data.py`.

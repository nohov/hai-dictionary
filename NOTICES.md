# Data and software in Hai

Hai is an independent app. It is not made by, or connected with, Pleco Software.

| What | Source | License |
|---|---|---|
| Dictionary | CC-CEDICT, https://cc-cedict.org | CC BY-SA 4.0 |
| Cantonese dictionary, and Cantonese readings for CC-CEDICT | CC-Canto, https://cantonese.org. Copyright (c) 2015-17 Pleco Software Incorporated, who publish it openly. Used under that license; Pleco has no part in Hai. | CC BY-SA 3.0 |
| English definitions, readings in other kinds of Chinese, some examples | Wiktionary, https://en.wiktionary.org, extracted by https://kaikki.org (Ylonen, LREC 2022). Each entry links to its page, which lists its authors. | CC BY-SA 4.0 |
| Chinese definitions | 中華民國教育部（Ministry of Education, R.O.C.）《重編國語辭典修訂本》, version 2015_20260929, https://dict.revised.moe.edu.tw. Definitions are shown whole and unchanged. | CC BY-ND 3.0 TW |
| English words, and Chinese words found only there | The translation tables on Wiktionary's English pages, through https://kaikki.org | CC BY-SA 4.0 |
| Rare character definitions | Unihan, https://www.unicode.org/charts/unihan.html | Unicode License, in `dist/data/LICENSES.txt` |
| Ranking of English searches | Princeton WordNet 3.0 and Chinese Open Wordnet (Copyright 2013, 2014 Francis Bond, Shan Wang), joined by meaning; and word pairs counted in Tatoeba sentences | In `dist/data/LICENSES.txt`; CC BY 2.0 FR |
| Search by meaning | potion-base-8M word vectors, https://huggingface.co/minishlab/potion-base-8M, shortened | MIT |
| Handwriting | PP-OCRv5_mobile_rec, https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_rec_onnx, by the PaddleOCR team. Changed: cut down to Hai's characters and stored in half precision, by `scripts/build-ink.py` | Apache 2.0, in `dist/data/LICENSES.txt` |
| Example sentences | Tatoeba, https://tatoeba.org. Sentence ids are kept in `examples.json`. Traditional sentences are also shown converted to simplified. | CC BY 2.0 FR |
| Character definitions and parts | Make Me a Hanzi `dictionary.txt`, https://github.com/skishore/makemeahanzi | LGPL 3 or later |
| Stroke shapes | Make Me a Hanzi through hanzi-writer-data, from Arphic fonts | Arphic Public License, in `dist/data/ARPHICPL.TXT` |
| Word splitting frequencies | jieba, https://github.com/fxsjy/jieba | MIT |
| HSK levels and word frequency | https://github.com/drkameleon/complete-hsk-vocabulary | MIT |
| Software | TDesign, React, Hanzi Writer, Electron, JSZip, ONNX Runtime | MIT |
| Software | PDF.js | Apache 2.0 |
| Software | Mammoth | BSD 2-Clause |

The word, character and stroke files in `public/data` are converted by `scripts/build-data.py`, `scripts/sources.py` and `scripts/english.py`, which merge entries for the same word and leave the definitions as published.

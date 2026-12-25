"""Pulls the Chinese side of the translation tables on Wiktionary's English pages, from kaikki.org's extract.
python3 scripts/pull-translations.py   (streams 530 MB, keeps about 1%; nothing else is saved)"""
import gzip, json, pathlib, subprocess, sys
URL = 'https://kaikki.org/dictionary/English/kaikki.org-dictionary-English.jsonl.gz'
OUT = pathlib.Path(__file__).parent.parent / 'data-src/translations.jsonl.gz'
CODES = {'cmn', 'zh', 'yue', 'nan', 'nan-hbl', 'hak', 'wuu'}
curl = subprocess.Popen(['curl', '-sfL', '--retry', '3', URL], stdout=subprocess.PIPE)
n = 0
with gzip.open(curl.stdout, 'rb') as f, gzip.open(OUT, 'wt', encoding='utf8') as out:
    for line in f:
        if b'"translations"' not in line: continue
        e = json.loads(line); rows = []
        for i, t in [(None, t) for t in e.get('translations', [])] + [(i, t) for i, s in enumerate(e.get('senses', [])) for t in s.get('translations', [])]:
            code = t.get('code') or t.get('lang_code')
            if code in CODES and t.get('word'): rows.append([code, t['word'], t.get('roman', ''), t.get('sense', ''), t.get('tags', [])])
        if rows: n += 1; out.write(json.dumps([e['word'], e.get('pos', ''), rows], ensure_ascii=False) + '\n')
if curl.wait(): OUT.unlink(); sys.exit('download failed')
print(n, 'English words')

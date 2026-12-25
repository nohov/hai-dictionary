"""Joins Princeton WordNet's English words to Chinese Open WordNet's Chinese ones. Run: python3 scripts/pull-wordnet.py
Output rows: [part of speech, [[English word, place of this meaning among the word's meanings], ...], [Chinese, ...]]"""
import collections, gzip, io, json, pathlib, re, tarfile, urllib.request
OUT = pathlib.Path(__file__).parent.parent / 'data-src/wordnet.jsonl.gz'
get = lambda u: urllib.request.urlopen(u, timeout=60).read()
xml = tarfile.open(fileobj=io.BytesIO(get('https://github.com/omwn/omw-data/releases/download/v1.4/omw-en-1.4.tar.xz'))).extractfile('omw-en/omw-en.xml').read().decode()
tab = get('https://raw.githubusercontent.com/omwn/omw-data/main/wns/cow/wn-data-cmn.tab').decode()
en, zh = collections.defaultdict(list), collections.defaultdict(list)
for entry in re.findall(r'<LexicalEntry .*?</LexicalEntry>', xml, re.S):
    word = re.search(r'writtenForm="([^"]*)"', entry)[1].replace('&apos;', "'").replace('&amp;', '&')
    for k, s in enumerate(re.findall(r'synset="omw-en-(\d+-\w)"', entry)): en[s].append([word, k])
for l in tab.splitlines():
    p = l.split('\t')
    if len(p) == 3 and p[1] == 'cmn:lemma': zh[p[0]].append(p[2].strip())
rows = [[s[-1], en[s], z] for s, z in zh.items() if en[s]]
with gzip.open(OUT, 'wt', encoding='utf-8') as f:
    for r in rows: f.write(json.dumps(r, ensure_ascii=False) + '\n')
print(len(rows), 'meanings')

"""Turns the open data in data-src/ into the files the app loads. Run: npm run data"""
import bz2, collections, gzip, json, os, re, shutil

OUT = 'public/data'
STROKES = 'node_modules/hanzi-writer-data'
os.makedirs(OUT, exist_ok=True)
dump = lambda name, x: json.dump(x, open(f'{OUT}/{name}', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
HAN = re.compile(r'[\u3400-\u9fff\U00020000-\U0003ffff]')

# Words: [traditional, simplified, numbered pinyin, definitions joined by "/", HSK level, frequency rank, parts of speech, uses]
hsk = {}
for w in json.load(open('data-src/hsk.json', encoding='utf-8')):
    level = next((int(l[1:]) for l in w['l'] if l[0] == 'n'), 0)
    hsk[w['s']] = (level, w['q'], w['p'], [f['i']['n'].lower().replace(' ', '') for f in w['f']])
# How often each word is used, for splitting sentences into words
used = {a[0]: int(a[1]) for a in (l.split(' ') for l in open('data-src/jieba.txt', encoding='utf-8')) if len(a) == 3}
words, t2s = [], collections.defaultdict(collections.Counter)
line = re.compile(r'^(\S+) (\S+) \[([^\]]*)\] /(.*)/\s*$')
skipped = 0
for l in gzip.open('data-src/cedict.gz', 'rt', encoding='utf-8'):
    if l.startswith('#'): continue
    m = line.match(l)
    if not m: skipped += 1; continue
    t, s, p, d = m.groups()
    p = p.replace('u:', 'ü')
    level, q, pos, readings = hsk.get(s, (0, 0, [], []))
    if p.lower().replace(' ', '') not in readings: level, pos, q = 0, [], 0
    words.append([t, s, p, d, level, q, pos, used.get(s, 0)])
    if len(t) == len(s):
        for a, b in zip(t, s): t2s[a][b] += 1
as_simp = collections.Counter()  # 么 is the everyday 么 of 什么, and only rarely the traditional form of 幺
for c in t2s.values(): as_simp.update(c)
simp = {a: b for a, c in t2s.items() for b, n in [c.most_common(1)[0]] if a == b or as_simp[a] - c[a] <= n}
to_simp = lambda x: ''.join(simp.get(c, c) for c in x)

# Example sentences: [Chinese, English, Tatoeba id], short ones only
def rows(name):
    with bz2.open(f'data-src/{name}.bz2', 'rt', encoding='utf-8') as f:
        for l in f: yield l.rstrip('\n').split('\t')
zh = {r[0]: r[2] for r in rows('tatoeba') if 3 <= len(r[2]) <= 28 and HAN.search(r[2])}
link = {}
for a, b in rows('links'):
    if a in zh: link.setdefault(a, b)
need = set(link.values())
en = {r[0]: r[2] for r in rows('eng') if r[0] in need}
ex, freq = [], collections.Counter()
for i, e in link.items():
    if e in en:
        ex.append([zh[i], en[e], int(i)])
        freq.update(HAN.findall(to_simp(zh[i])))
ex.sort(key=lambda r: len(r[0]))

# Characters: [definition, pinyin, decomposition, origin hint, frequency]; strokes: 6 points per stroke, 2 letters per point
AB = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'
def six(points):
    d = [0]
    for (a, b), (c, e) in zip(points, points[1:]): d.append(d[-1] + ((a-c)**2 + (b-e)**2) ** .5)
    out = ''
    for k in range(6):
        t, j = d[-1] * k / 5, 1
        while j < len(d) - 1 and d[j] < t: j += 1
        f = (t - d[j-1]) / ((d[j] - d[j-1]) or 1)
        x, y = (points[j-1][n] + (points[j][n] - points[j-1][n]) * f for n in (0, 1))
        out += AB[max(0, min(63, round(x / 1024 * 63)))] + AB[max(0, min(63, round((900 - y) / 1024 * 63)))]
    return out
chars, shapes = {}, {}
for l in open('data-src/mmdict.txt', encoding='utf-8'):
    c = json.loads(l); e = c.get('etymology') or {}
    hint = e.get('hint', '')
    if e.get('type') == 'pictophonetic' and e.get('phonetic'):
        hint = f"{e.get('semantic', '')} gives the meaning{' (' + hint + ')' if hint else ''}, {e['phonetic']} gives the sound" if e.get('semantic') else f"{e['phonetic']} gives the sound"
    chars[c['character']] = [c.get('definition', ''), ', '.join(c['pinyin']), c['decomposition'], hint, freq[simp.get(c['character'], c['character'])]]
shutil.rmtree(f'{OUT}/strokes', ignore_errors=True); os.makedirs(f'{OUT}/strokes')
for f in os.listdir(STROKES):
    if len(f) != 6 or not f.endswith('.json'): continue
    d = json.load(open(f'{STROKES}/{f}', encoding='utf-8'))
    shapes[f[0]] = [six(m) for m in d['medians']]
    shutil.copy(f'{STROKES}/{f}', f'{OUT}/strokes/{ord(f[0]):x}.json')

from sources import add
add(words, ex, simp, used, dump, OUT, HAN)
from english import index
index(words, ex, simp, used, dump, HAN)
shutil.copy(f'{STROKES}/ARPHICPL.TXT', OUT)
for f in ('meaning.bin', 'meaning.txt', 'LICENSES.txt'): shutil.copy(f'data-src/{f}', OUT)
dump('words.json', words); dump('examples.json', ex); dump('chars.json', chars); dump('shapes.json', shapes); dump('simp.json', {a: b for a, b in simp.items() if a != b})
print(f'{len(words)} words ({skipped} lines skipped), {len(ex)} examples, {len(chars)} characters, {len(shapes)} stroke shapes')

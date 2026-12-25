"""Adds CC-Canto, Wiktionary and the Taiwan Ministry of Education dictionary to the CC-CEDICT rows. Definitions are copied as published."""
import collections, gzip, io, json, os, re, shutil, zipfile
from xml.etree.ElementTree import iterparse

CEDICT, CANTO, WIKT, MOE = range(4)
INITIAL = dict(zip('ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙ', 'b p m f d t n l g k h j q x zh ch sh r z c s'.split()))
FINAL = {'': ('i', ''), 'ㄚ': 'a', 'ㄛ': 'o', 'ㄜ': 'e', 'ㄝ': 'e', 'ㄞ': 'ai', 'ㄟ': 'ei', 'ㄠ': 'ao', 'ㄡ': 'ou', 'ㄢ': 'an', 'ㄣ': 'en', 'ㄤ': 'ang', 'ㄥ': 'eng', 'ㄦ': 'er',
         'ㄧ': ('i', 'yi'), 'ㄧㄚ': ('ia', 'ya'), 'ㄧㄛ': ('io', 'yo'), 'ㄧㄝ': ('ie', 'ye'), 'ㄧㄞ': ('iai', 'yai'), 'ㄧㄠ': ('iao', 'yao'), 'ㄧㄡ': ('iu', 'you'), 'ㄧㄢ': ('ian', 'yan'), 'ㄧㄣ': ('in', 'yin'), 'ㄧㄤ': ('iang', 'yang'), 'ㄧㄥ': ('ing', 'ying'),
         'ㄨ': ('u', 'wu'), 'ㄨㄚ': ('ua', 'wa'), 'ㄨㄛ': ('uo', 'wo'), 'ㄨㄞ': ('uai', 'wai'), 'ㄨㄟ': ('ui', 'wei'), 'ㄨㄢ': ('uan', 'wan'), 'ㄨㄣ': ('un', 'wen'), 'ㄨㄤ': ('uang', 'wang'), 'ㄨㄥ': ('ong', 'weng'),
         'ㄩ': ('ü', 'yu'), 'ㄩㄝ': ('üe', 'yue'), 'ㄩㄢ': ('üan', 'yuan'), 'ㄩㄣ': ('ün', 'yun'), 'ㄩㄥ': ('iong', 'yong')}
TONE = {'ˊ': '2', 'ˇ': '3', 'ˋ': '4', '˙': '5'}
def pinyin(zhuyin):
    """ㄒㄩㄝˊ ㄒㄧˊ becomes xue2 xi2. Returns '' for anything it cannot read."""
    out = []
    for z in zhuyin.replace('\u3000', ' ').split():
        z = z.replace('一', 'ㄧ'); tone = next((TONE[c] for c in z if c in TONE), '1'); z = ''.join(c for c in z if c not in TONE)
        r = len(z) > 1 and z.endswith('ㄦ'); z = z[:-1] if r else z
        a = INITIAL.get(z[:1], ''); f = FINAL.get(z[1:] if a else z)
        if f is None or (a and z[1:] == '' and a not in 'zh ch sh r z c s'.split()): return ''
        f = f if isinstance(f, str) else f[0 if a else 1]
        if a in ('j', 'q', 'x'): f = f.replace('ü', 'u')
        out.append(a + f + tone)
        if r: out.append('r5')
    return ' '.join(out)
plain = lambda p: re.sub(r'[^a-zü]', '', p.lower())
def same(a, b):
    a, b = a.lower().split(), b.lower().split()
    return len(a) == len(b) and all(x == y or (x[:-1] == y[:-1] and '5' in (x[-1:], y[-1:])) for x, y in zip(a, b))

N = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
def moe_rows():
    outer = zipfile.ZipFile('data-src/moe-revised.zip'); big = max((i for i in outer.infolist() if i.filename.endswith('.xlsx')), key=lambda i: i.file_size)
    book = zipfile.ZipFile(io.BytesIO(outer.read(big))); shared, names = [], None
    for _, e in iterparse(book.open('xl/sharedStrings.xml')):
        if e.tag == N + 'si': shared.append(''.join(t.text or '' for t in e.iter(N + 't')).replace('_x000D_', '').strip()); e.clear()
    for _, e in iterparse(book.open('xl/worksheets/sheet1.xml')):
        if e.tag != N + 'row': continue
        r = {}
        for c in e:
            v = c.find(N + 'v'); r[re.match('[A-Z]+', c.get('r'))[0]] = '' if v is None else shared[int(v.text)] if c.get('t') == 's' else v.text
        e.clear()
        if names is None: names = r; continue
        yield {names[k]: v for k, v in r.items() if k in names}

def add(words, ex, simp, used, dump, out, han):
    """Rows gain: source, Jyutping, [[source, definitions], ...]. Returns nothing; writes sounds.json and moe/."""
    for w in words: w += [CEDICT, '', []]
    by, sounds = collections.defaultdict(list), collections.defaultdict(dict)
    for i, w in enumerate(words): by[w[0]].append(i)
    ids = {(w[0], w[1], w[2]) for w in words}
    to_simp = lambda x: ''.join(simp.get(c, c) for c in x)
    slash = lambda x: x.replace('/', '／')  # "/" separates definitions in these files; the app shows it as "/" again
    def put(t, s, p, d, src, jy=''):
        rows = by[t]; hit = [i for i in rows if plain(words[i][2]) == plain(p)] if p else rows
        hit = next((i for i in hit if same(words[i][2], p)), hit[0] if hit else None)
        if hit is None:
            if (t, s, p) in ids: return None
            hit = len(words); ids.add((t, s, p)); words.append([t, s, p, d, 0, 0, [], used.get(s, 0), src, jy, []]); by[t].append(hit)
        elif d and d != words[hit][3]:
            old = next((m for m in words[hit][10] if m[0] == src), None)
            if words[hit][8] == src: words[hit][3] += '/' + d
            elif old: old[1] += '/' + d
            else: words[hit][10].append([src, d])
        if jy and not words[hit][9]: words[hit][9] = jy
        return hit

    line = re.compile(r'^(\S+) (\S+) \[([^\]]*)\] \{([^}]*)\}(?: /(.*)/)?')
    def lines(name):
        z = zipfile.ZipFile(f'data-src/{name}.zip')
        for l in io.TextIOWrapper(z.open(next(n for n in z.namelist() if n.endswith('.txt') and '__MACOSX' not in n)), encoding='utf-8-sig'):
            if (m := line.match(l)): yield m.groups()
    read, loose = {}, {}
    for t, s, p, jy, _ in lines('canto-readings'): read[t, p.replace('u:', 'ü').lower()] = jy; loose.setdefault((t, plain(p.replace('u:', 'ü'))), jy)
    for w in words: w[9] = read.get((w[0], w[2].lower())) or loose.get((w[0], plain(w[2])), '')
    for t, s, p, jy, d in lines('cccanto'):
        if d: put(t, s, re.sub(r'([1-5])(?=[a-z])', r'\1 ', re.sub(r'\b([nl])v(?=e?[1-5])', r'\1ü', p.replace('u:', 'ü'))), d, CANTO, jy)

    for l in gzip.open('data-src/wiktionary.jsonl.gz', 'rt', encoding='utf-8'):
        e = json.loads(l); d = '/'.join(map(slash, e['g'])); ps = [p for p in map(pinyin, e['zy']) if p]
        if e['pos'] == 'name': ps = [p[:1].upper() + p[1:] for p in ps]
        if e['s'] == e['t'] and len(e['t']) > 5: e['s'] = to_simp(e['t'])  # sayings are listed without a simplified form
        i = put(e['t'], e['s'], next((p for p in ps if any(plain(words[k][2]) == plain(p) for k in by[e['t']])), ps[0] if ps else ''), d, WIKT)
        if i is None: continue
        for k, r in e['r'].items():
            r = [re.sub(r'([0-9])(?=[a-zA-Z])', r'\1 ', re.sub(r'[₀-₉]', '', x)) for x in r if '^' not in x] if k != 'wuu' else [re.sub(r'[₀-₉]', '', x) for x in r if '^' not in x]
            if not r: continue
            if k == 'can':
                if not words[i][9] or len(e['t']) == 1: words[i][9] = r[0]  # the other lists give 長 one reading for both of its meanings
            elif i not in sounds[k]: sounds[k][i] = ' / '.join(r)
        for zh, en, kind in e['ex']:
            if 3 <= len(zh) <= 28 and han.search(zh): ex.append([zh, en, e['t']] + ([1] if kind == 'can' else []))

    shards, heads = collections.defaultdict(lambda: collections.defaultdict(list)), collections.defaultdict(list)
    for r in moe_rows():
        t, text = r['字詞名'], r.get('釋義', '')
        if not text or not han.search(t): continue
        shards[ord(t[0]) % 512][t].append([r.get('漢語拼音', '').strip(), text, r.get('相似詞', '').strip(), r.get('相反詞', '').strip()])
        heads[t].append((pinyin(r.get('注音一式', '')), r.get('漢語拼音', '').strip()))
    for t, ps in heads.items():
        rows = by[t]
        if not rows:
            if len(t) <= 12 and ps[0][0]: put(t, to_simp(t), ps[0][0], '', MOE)
        elif len(ps) == 1 and ps[0][0] and len(rows) == 1 and words[rows[0]][2] and not same(words[rows[0]][2], ps[0][0]) and len(words[rows[0]][2].split()) == len(ps[0][0].split()): sounds['twn'][rows[0]] = ps[0][1]
    from english import new_words
    new_words(put, lambda t: t in by and by[t], to_simp, han, words)
    shutil.rmtree(f'{out}/moe', ignore_errors=True); os.makedirs(f'{out}/moe')
    for k, v in shards.items(): dump(f'moe/{k}.json', v)
    dump('sounds.json', sounds)
    uniq = lambda d: '/'.join(dict.fromkeys(d.split('/')))
    for w in words:  # leave out empty columns at the end
        if w[8] != CEDICT: w[3] = uniq(w[3])
        for m in w[10]: m[1] = uniq(m[1])
        while w and w[-1] in ('', [], 0) and len(w) > 8: w.pop()
    print('entries by source', collections.Counter(['cedict', 'canto', 'wiktionary', 'moe', 'tables', 'unihan'][w[8] if len(w) > 8 else 0] for w in words), 'Jyutping', sum(len(w) > 9 and bool(w[9]) for w in words), {k: len(v) for k, v in sounds.items()}, 'moe', sum(map(len, heads.values())))

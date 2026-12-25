"""English to Chinese, from three published sources. Nothing here is written by hand:
the translation tables on Wiktionary's English pages, Chinese Open WordNet, and how Tatoeba's translators rendered each word."""
import collections, gzip, json, math, re, unicodedata, zipfile

TABLES, UNIHAN = 4, 5
MARK = {'\u0304': '1', '\u0301': '2', '\u030c': '3', '\u0300': '4'}
def reader(syllables):
    """Turns 'fāshāo' into 'fa1 shao1'. Returns '' unless it splits into exactly n known syllables."""
    def read(roman, n):
        s, tones = '', {}
        for c in unicodedata.normalize('NFD', roman.lower().strip()):
            if c in MARK: tones[len(s) - 1] = MARK[c]
            elif c == '\u0308' and s: s = s[:-1] + 'ü'
            elif 'a' <= c <= 'z': s += c
            elif c in " '’-·": s += ' ' if s and s[-1] != ' ' else ''
            else: return ''
        def split(i, left):
            while i < len(s) and s[i] == ' ': i += 1
            if not left: return [] if i >= len(s) else None
            for k in range(6, 0, -1):
                x = s[i:i + k]
                if len(x) == k and x in syllables and sum(j in tones for j in range(i, i + k)) < 2:
                    rest = split(i + k, left - 1)
                    if rest is not None: return [x + next((tones[j] for j in range(i, i + k) if j in tones), '5')] + rest
        return ' '.join(split(0, n) or []) if n <= 14 and tones else ''
    return read

def new_words(put, known, to_simp, han, words):
    """Words that only appear in the translation tables, and characters that only Unihan explains."""
    read, n = reader({x[:-1] for w in words for x in w[2].lower().split() if re.fullmatch('[a-zü]+[1-5]', x) and w[8] == 0}), 0
    for en, pos, rows in map(json.loads, gzip.open('data-src/translations.jsonl.gz', 'rt', encoding='utf-8')):
        for code, zh, roman, sense, tags in rows:
            if code not in ('cmn', 'zh') or tags_other(tags): continue
            t, s = both(zh, to_simp)
            if not t or not all(map(han.match, t)) or len(t) > 12 or known(t): continue
            p = read(roman.split(',')[0], len(t))
            if not p: continue
            if pos == 'name': p = p[:1].upper() + p[1:]
            note = f' ({sense})' if sense and len(sense) < 90 and '(' not in sense else ''
            put(t, s, p, (en + note).replace('/', '／'), TABLES); n += 1
    z = zipfile.ZipFile('data-src/unihan.zip'); facts = collections.defaultdict(dict)
    for l in z.open('Unihan_Readings.txt'):
        f = l.decode().rstrip('\n').split('\t')
        if len(f) == 3: facts[chr(int(f[0][2:], 16))][f[1]] = f[2]
    english, k = {c for w in words if len(w[0]) == 1 and (w[3] or w[10]) for c in (w[0], w[1])}, 0
    for c, f in facts.items():
        if 'kDefinition' in f and c not in english and han.match(c) and 'kMandarin' in f:
            p = f['kMandarin'].split()[0]; p = read(p, 1) or ''
            if p: put(c, to_simp(c), p, f['kDefinition'].replace('/', '／').replace('; ', '/'), UNIHAN, f.get('kCantonese', '').split(' ')[0]); k += 1
    print('new words from translation tables', n, 'characters explained by Unihan', k)

OTHER = {'Dungan', 'Hokkien', 'Teochew', 'Cantonese', 'Hakka', 'Min', 'Wu', 'Xiang', 'Gan', 'Jin', 'Classical', 'Literary-Chinese', 'dialectal', 'obsolete', 'archaic'}
tags_other = lambda tags: bool(OTHER & set(tags))
def both(zh, to_simp):
    """'發燒 /发烧' holds the traditional and then the simplified form."""
    x = [y.strip() for y in re.split('[/／]', zh) if y.strip()]
    return (x[0], x[-1] if len(x) > 1 and len(x[-1]) == len(x[0]) else to_simp(x[0])) if x else ('', '')

token = re.compile(r"[a-z]+(?:'[a-z]+)?")
def aligned(ex, segment, rounds=5):
    """IBM Model 1: which Chinese word each English word was translated with, learned from whole sentence pairs."""
    pairs = []
    for r in ex:
        if len(r) > 3 or not isinstance(r[2], int): continue  # Tatoeba's Mandarin sentences only
        e, z = list(dict.fromkeys(token.findall(r[1].lower().replace('’', "'")))), segment(r[0])
        if e and z and len(e) <= 14: pairs.append((e + [''], z))  # '' takes the words that have no English side
    t = collections.defaultdict(lambda: 1.0)
    for _ in range(rounds):
        count, total = collections.defaultdict(float), collections.defaultdict(float)
        for e, z in pairs:
            for c in z:
                p = [t[w, c] for w in e]; whole = sum(p)
                for w, x in zip(e, p): count[w, c] += x / whole; total[w] += x / whole
        t = collections.defaultdict(float, {k: v / total[k[0]] for k, v in count.items() if v > 1e-4})
    seen, out = collections.Counter(w for e, _ in pairs for w in e), collections.defaultdict(list)
    for (w, c), p in t.items():
        if w and p >= .04 and seen[w] >= 3: out[w].append((p, c))
    return {w: sorted(v, reverse=True)[:8] for w, v in out.items()}

def index(words, ex, simp, used, dump, han):
    """english.json: {"aunt": "姑姑,1,3,20 阿姨,..."}: word, place in Wiktionary's table, place in WordNet (0 = absent), percent of Tatoeba sentences."""
    to_simp = lambda x: ''.join(simp.get(c, c) for c in x)
    have = {w[1] for w in words}; total = math.log(sum(used.values()))
    cost = {w: total - math.log(max(n, 1)) for w, n in used.items() if w in have}
    def segment(text):
        out = []
        for run in re.findall('[\u3400-\u9fff]+', to_simp(text)):
            best = [(0, 0)]
            for j in range(1, len(run) + 1): best.append(min((best[i][0] + cost.get(run[i:j], 20 if j - i == 1 else 99), i) for i in range(max(0, j - 6), j)))
            j = len(run); part = []
            while j: part.append(run[best[j][1]:j]); j = best[j][1]
            out += part[::-1]
        return list(dict.fromkeys(out))
    # The frequency list was counted in written text, so 你好 looks rare. Words with no rank get one from how often translators' sentences use them
    readings, spoken = collections.Counter(w[1] for w in words if w[3] and not w[2][:1].isupper()), collections.Counter()
    for r in ex:
        if len(r) > 3 or not isinstance(r[2], int): continue
        z = to_simp(r[0]); spoken.update({x for x in segment(z) if len(x) == 2} | {z[i:i + n] for n in (3, 4, 5) for i in range(len(z) - n + 1) if z[i:i + n] in have})
    for w in words:
        if not w[5] and w[3] and readings[w[1]] <= 1 and (len(w) < 9 or w[8] != 1) and spoken[w[1]] >= 4: w[5] = max(300, round(50000 / spoken[w[1]]))
    rows = collections.defaultdict(lambda: collections.defaultdict(lambda: [0, 0, 0]))
    def word(x):
        s = to_simp(x)
        return s if s in have else s[:-1] if len(s) > 2 and s[-1] in '的地' and s[:-1] in have else None
    for en, pos, trans in map(json.loads, gzip.open('data-src/translations.jsonl.gz', 'rt', encoding='utf-8')):
        senses, seen = collections.Counter(), {}
        for code, zh, _, sense, tags in trans:
            if code not in ('cmn', 'zh') or tags_other(tags): continue
            s = word(both(zh, to_simp)[1].strip('.…[] ')); g = seen.setdefault(sense, len(seen)); senses[g] += 1
            if s: r = rows[en.lower()][s]; r[0] = min(r[0] or 99, g * 2 + senses[g])
    for _, ens, zhs in map(json.loads, gzip.open('data-src/wordnet.jsonl.gz', 'rt', encoding='utf-8')):
        for zh in zhs:
            if (s := word(zh.replace('+', ''))):
                for en, k in ens: r = rows[en.lower()][s]; r[1] = min(r[1] or 99, k + 1)
    for en, v in aligned(ex, segment).items():
        for p, s in v:
            if s in have and (p >= .25 or used.get(s, 0) < 150000 or s in rows.get(en, {})): rows[en][s][2] = round(p * 100)  # 的 and 是 turn up beside everything
    dump('english.json', {en: ' '.join(f'{s},{a},{b},{c}' for s, (a, b, c) in sorted(v.items(), key=lambda x: (-x[1][2], x[1][0] or 99, x[1][1] or 99))) for en, v in sorted(rows.items())})
    print(len(rows), 'English words and phrases lead to', len({s for v in rows.values() for s in v}), 'Chinese words')

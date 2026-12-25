"""Keeps the parts of the kaikki.org Wiktionary extract that Hai uses. Nothing is rewritten.
Run: python3 scripts/pull-wiktionary.py kaikki.org-dictionary-Chinese.jsonl.gz   (from https://kaikki.org/dictionary/Chinese/)"""
import gzip, json, re, sys

# Which of Wiktionary's many romanizations to show for each kind of Chinese; the first that matches wins
WANT = {'can': [{'Cantonese', 'Guangzhou', 'Jyutping'}, {'Cantonese', 'Jyutping'}], 'hok': [{'Hokkien', 'POJ'}], 'teo': [{'Teochew', "Peng'im"}], 'hak': [{'Hakka', 'Sixian', 'Phak-fa-su'}, {'Hakka', 'Meixian'}],
        'wuu': [{'Wu', 'Shanghai'}, {'Wu', 'Northern'}], 'cdo': [{'Min-Dong', 'Foochow-Romanized'}], 'cpx': [{'Puxian-Min'}], 'gan': [{'Gan'}], 'hsn': [{'Xiang'}], 'cjy': [{'Jin'}], 'tai': [{'Cantonese', 'Taishan'}], 'sic': [{'Sichuanese', 'Pinyin'}]}
SUPER = str.maketrans('⁰¹²³⁴⁵⁶⁷⁸⁹', '0123456789')
def clean(x):
    x = re.sub(r'\^?\([^)]*\)|\^?\[[^\]]*\]', '', x).translate(SUPER)  # sandhi and phonetic notes
    return re.sub(r'\s+', ' ', x.replace('⁻', '-').replace('*', '')).strip()
def readings(sounds, wants):
    for want in wants:
        out = []
        for s in sounds:
            tags = set(s.get('tags', []))
            if want <= tags and 'Wiktionary-specific' not in tags - {'Wiktionary-specific'} and 'phonetic' not in tags and 'romanization' not in tags:
                r = clean(s['zh_pron'])
                if r and r not in out and not re.search(r'[\u0250-\u02af]', r): out.append(r)
        if out: return out[:3]
n = 0
with gzip.open('data-src/wiktionary.jsonl.gz', 'wt', encoding='utf-8', compresslevel=9) as f:
    for l in gzip.open(sys.argv[1], 'rt', encoding='utf-8'):
        d = json.loads(l)
        if d['pos'] == 'soft-redirect' or d.get('redirects'): continue
        gl, ex = [], []
        for s in d['senses']:
            g = s.get('raw_glosses') or s.get('glosses')
            if g and 'no-gloss' not in s.get('tags', []):
                g = g[-1] if len(g) == 1 or s.get('raw_glosses') else ': '.join(g)
                if g not in gl: gl.append(g)
            for e in s.get('examples', []):
                if e.get('type') == 'example' and 'Simplified-Chinese' not in e.get('tags', []) and e.get('text') and e.get('english'): ex.append([e['text'], e['english'], 'can' if 'Jyutping' in e.get('tags', []) else ''])
        if not gl: continue
        sounds = [s for s in d.get('sounds', []) if s.get('zh_pron')]
        zy = []
        for s in sounds:
            if set(s.get('tags', [])) in ({'Mandarin', 'Bopomofo'}, {'Mandarin', 'Standard', 'Bopomofo'}):
                z = clean(s['zh_pron'])
                if z not in zy: zy.append(z)
        simp = next((x['form'] for x in d.get('forms', []) if set(x.get('tags', [])) == {'Simplified-Chinese'}), d['word'])
        json.dump({'t': d['word'], 's': simp, 'pos': d['pos'], 'zy': zy, 'g': gl, 'ex': ex, 'r': {k: r for k, w in WANT.items() if (r := readings(sounds, w))}}, f, ensure_ascii=False); f.write('\n'); n += 1
print(n, 'entries')

"""Shrinks the open potion-base-8M word vectors (MIT, minishlab on Hugging Face) to one byte per number for the app.
python3 scripts/pull-meaning.py [numbers per word]"""
import array, json, pathlib, struct, sys, urllib.request
DIM = int(sys.argv[1]) if len(sys.argv) > 1 else 128
OUT = pathlib.Path(__file__).parent.parent / 'data-src'
get = lambda n: urllib.request.urlopen(f'https://huggingface.co/minishlab/potion-base-8M/resolve/main/{n}', timeout=60).read()
raw = get('model.safetensors'); n = struct.unpack('<Q', raw[:8])[0]; info = json.loads(raw[8:8 + n])['embeddings']
rows, dim = info['shape']; v = array.array('f'); v.frombytes(raw[8 + n + info['data_offsets'][0]:8 + n + info['data_offsets'][1]])
scale = 127 / sorted(map(abs, v))[int(len(v) * .9995)]
out = array.array('b', (max(-127, min(127, round(v[r * dim + c] * scale))) for r in range(rows) for c in range(DIM)))
vocab = json.loads(get('tokenizer.json'))['model']['vocab']
(OUT / 'meaning.bin').write_bytes(out.tobytes())
(OUT / 'meaning.txt').write_text('\n'.join(sorted(vocab, key=vocab.get)), encoding='utf-8')
print(rows, 'pieces', DIM, 'numbers each')

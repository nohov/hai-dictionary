"""Makes public/data/ink.onnx and ink.txt, the handwriting reader behind the Draw panel.
Source: PP-OCRv5_mobile_rec by the PaddleOCR team, Apache-2.0. This keeps only the characters in Hai's
dictionary and stores the numbers in half precision: 16.5 MB becomes about 6. Needs: pip install onnx numpy.
Run: python3 scripts/build-ink.py"""
import json, re, urllib.request
import numpy as np, onnx
from onnx import helper, numpy_helper as nh, TensorProto
URL = 'https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_rec_onnx/resolve/main/'
get = lambda f: urllib.request.urlopen(URL + f).read()
names = []
for line in get('inference.yml').decode().split('character_dict:\n')[1].split('\n'):
    m = re.match(r'  - (.*)$', line)
    if not m: break
    names.append(m[1])
chars = json.load(open('public/data/chars.json'))
keep = [i + 1 for i, c in enumerate(names) if len(c) == 1 and c in chars]  # 0 is the model's "nothing here"
model = onnx.load_from_string(get('inference.onnx')); graph = model.graph
consts = {n.output[0]: n for n in graph.node if n.op_type == 'Constant'}
last = next(n for n in graph.node if n.op_type == 'MatMul' and 'linear_8.w_0' in n.input)
assert nh.to_array(consts['linear_8.w_0'].attribute[0].t).shape[1] == len(names) + 2, 'the character list does not match the model'
casts = []
for name, node in consts.items():
    a = nh.to_array(node.attribute[0].t)
    if name == 'linear_8.w_0': a = a[:, [0] + keep]
    elif name == 'linear_8.b_0': a = a[..., [0] + keep]
    elif a.dtype != np.float32 or a.size < 1000: continue
    graph.node.remove(node); casts.append(helper.make_node('Constant', [], [name + '.half'], value=nh.from_array(a.astype(np.float16)))); casts.append(helper.make_node('Cast', [name + '.half'], [name], to=TensorProto.FLOAT))
for c in reversed(casts): graph.node.insert(0, c)
used = {i for n in graph.node for i in n.input}
for n in [n for n in graph.node if n.op_type == 'Constant' and n.output[0] not in used]: graph.node.remove(n)
graph.output[0].type.tensor_type.shape.dim[2].dim_value = len(keep) + 1
onnx.checker.check_model(model); onnx.save(model, 'public/data/ink.onnx')
open('public/data/ink.txt', 'w').write(''.join(names[i - 1] for i in keep)); print(len(keep), 'characters')

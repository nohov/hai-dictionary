import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pretty, parseQuery, matches } from '../src/pinyin.js';
import { schedule } from '../src/srs.js';
import * as dict from '../src/dict.js';
import { blend, initShapes, recognize } from '../src/draw.js';
import { initInk, readInk } from '../src/ink.js';
import { indexMeaning, initMeaning, near } from '../src/meaning.js';
import { toAnkiText } from '../src/anki.js';

const load = (n) => JSON.parse(readFileSync(new URL(`../public/data/${n}.json`, import.meta.url)));
const shapes = load('shapes');
before(() => {
  dict.init({
    words: load('words'),
    chars: load('chars'),
    examples: load('examples'),
    simp: load('simp'),
    english: load('english'),
  });
  initShapes(shapes);
});
const top = (q, mode) =>
  dict
    .search(q, mode)
    .hits.slice(0, 5)
    .map((w) => w.s);

test('pinyin marks', () => {
  assert.equal(pretty('xue2 xi2'), 'xué xí');
  assert.equal(pretty('nü3 er2 r5'), 'nǚ ér r');
  assert.equal(pretty('liu4 gui4 Ou1'), 'liù guì Ōu');
  assert.equal(pretty('hao3 xiang3'), 'hǎo xiǎng');
  assert.equal(matches('xue2 xi2', parseQuery('xué xí')), 3);
  assert.equal(matches('xue2 xi2', parseQuery('xue2x')), 1);
  assert.equal(matches('xue3', parseQuery('xué')), 0);
  assert.equal(matches('nü3', parseQuery('nǚ')), 3);
});
test('search', () => {
  for (const q of ['xuexi', 'xue2xi2', 'xué xí', 'xuéxí', '学习', '學習'])
    assert.equal(top(q)[0], '学习', q);
  assert.equal(top('hai3')[0], '海');
  assert.equal(top('women')[0], '我们');
  assert.equal(dict.search('women').kind, 'pinyin');
  assert.ok(dict.search('women').other > 0);
  assert.ok(top('women', 'english').some((s) => /女|妇/.test(s)));
  for (const [q, s] of [
    ['ocean', '海'],
    ['to study', '学'],
    ['library', '图书馆'],
    ['snow', '雪'],
    ['day', '天'],
  ]) {
    const r = dict.search(q);
    assert.equal(r.kind, 'english', q);
    assert.ok(
      top(q).some((x) => x.includes(s)),
      `${q}: ${top(q)}`,
    );
  }
  assert.ok(top('nv3').includes('女'));
  assert.ok(top('学*').every((s) => s.startsWith('学')));
  assert.equal(dict.search('qqvv').hits.length, 0);
  assert.equal(dict.search('(').hits.length, 0);
  assert.equal(top('中⽂')[0], '中文');
  assert.ok(top('我们去海边吧').includes('海边'));
});
test('loose typing', () => {
  for (const [q, s] of [
    ['xh', '喜欢'],
    ['bj', '北京'],
    ['xihaun', '喜欢'],
    ['sanghai', '上海'],
    ['ni hau', '你好'],
    ['喜huan', '喜欢'],
    ['wo爱ni', '我爱你'],
    ['resturant', '餐厅'],
    ['tomorow', '明天'],
    ['wmen', '我们'],
  ])
    assert.equal(top(q)[0], s, `${q}: ${top(q)}`);
  assert.equal(dict.search('freind').fixed, 'friend');
  assert.equal(dict.search('friend').fixed, undefined);
  const pyPhrase = dict.search('mianfei shiyong hai cidian');
  assert.equal(pyPhrase.kind, 'pinyin');
  assert.equal(pyPhrase.loose, false);
  assert.deepEqual(
    pyPhrase.hits.slice(0, 4).map((w) => w.s),
    ['免费', '使用', '还', '词典'],
  );
  assert.ok(pyPhrase.hits.some((w) => w.s === '试用'));
  assert.ok(pyPhrase.hits.some((w) => w.s === '海'));
});
test('cards from a Pleco export', async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem() {} };
  globalThis.window ??= globalThis;
  globalThis.addEventListener ??= () => {};
  const { parseCards } = await import('../src/store.js');
  assert.deepEqual(
    parseCards(
      '\uFEFF//HSK/Travel\r\n骑车[騎車]\tqi2che1\tride a bike\r\n学习[學習]\txue2xi2\t\r\n',
    ).map((c) => [c.s, c.t, c.p, c.d, c.cat]),
    [
      ['骑车', '騎車', 'qi2 che1', 'ride a bike', 'HSK/Travel'],
      ['学习', '學習', 'xue2 xi2', 'to learn; to study', 'HSK/Travel'],
    ],
  );
});
test('by meaning', () => {
  const file = (n) => readFileSync(new URL(`../public/data/${n}`, import.meta.url)),
    bin = file('meaning.bin');
  initMeaning(
    bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length),
    file('meaning.txt').toString(),
  );
  indexMeaning(load('words').map((w) => [w[3], ...(w[10] ?? []).map((m) => m[1])].join('/')));
  for (const [q, s] of [
    ['feeling homesick', '想家'],
    ['fear of heights', '恐高症'],
    ['where is the bathroom', '卫生间'],
    ['birthday caek', '生日蛋糕'],
  ]) {
    const r = dict.search(q);
    assert.ok(
      (r.loose ? dict.merge(r, near(r.fixed ?? q)) : r).hits.slice(0, 6).some((w) => w.s === s),
      q,
    );
  }
  assert.deepEqual(near(''), []);
  assert.deepEqual(near('qqvv'), []);
});
test('reading', () => {
  assert.deepEqual(dict.segment('我每天去图书馆学习。'), [
    '我',
    '每天',
    '去',
    '图书馆',
    '学习',
    '。',
  ]);
  for (const x of [
    '他 在 研究 生命 的 起源',
    '结婚 的 和 尚未 结婚 的',
    '我们 在 野生动物园 玩',
    '乒乓球 拍卖 完 了',
    '發展 中國 家庭 教育',
  ])
    assert.deepEqual(dict.segment(x.replaceAll(' ', '')), x.split(' '));
  assert.deepEqual(dict.segment('ok 𠂉!'), ['o', 'k', ' ', '𠂉', '!']);
  assert.deepEqual(dict.segment(''), []);
  assert.equal(dict.sentenceAt('我来了。“你好吗？”他说。', 6), '“你好吗？”');
  assert.equal(dict.sentenceAt('没有标点', 2), '没有标点');
  assert.equal(dict.pinyinOf('我看着你。'), 'wo3 kan4 zhe5 ni3');
});
test('parts', () => {
  for (const q of ['water every', 'shui mei', '氵每', 'every water'])
    assert.ok(dict.byParts(q).slice(0, 3).includes('海'), `${q}: ${dict.byParts(q)}`);
  assert.ok(dict.byParts('woman child').slice(0, 2).includes('好'));
});
test('schedule', () => {
  let c = schedule({ s: '海', d: 'ocean' }, 2, 0);
  assert.equal(c.ivl, 2);
  assert.ok(c.stab > 0 && c.diff > 0);
  c = { s: '海', d: 'ocean', ...c };
  c = { ...c, ...schedule(c, 2, 2 * 864e5) };
  assert.ok(c.ivl > 2);
  assert.equal(c.s, '海');
  assert.equal(c.d, 'ocean');
  const long = schedule(c, 3, (2 + c.ivl) * 864e5);
  assert.ok(long.ivl > c.ivl);
  const f = schedule(long, 0, (2 + c.ivl + long.ivl) * 864e5);
  assert.equal(f.ivl, 0);
  assert.equal(f.lapses, 1);
  assert.equal(f.due, (2 + c.ivl + long.ivl) * 864e5 + 600000);
  const legacy = schedule({ ivl: 10, ease: 2.5, reps: 3, lapses: 0 }, 2, 10 * 864e5);
  assert.ok(legacy.ivl > 10 && legacy.stab > 0);
});
test('anki export and sync merge', async () => {
  const txt = toAnkiText([
    { s: '学习', t: '學習', p: 'xue2 xi2', d: 'to learn/to study', cat: 'Travel' },
  ]);
  assert.ok(txt.startsWith('#separator:tab\n#html:true\n#deck column:6\n#tags column:7\n'));
  assert.ok(txt.includes('学习\t學習\t'));
  assert.ok(txt.includes('Hai::Travel\thai word'));
  const mem = {};
  globalThis.localStorage = {
    getItem: (k) => mem[k] ?? null,
    setItem: (k, v) => {
      mem[k] = String(v);
    },
  };
  globalThis.window ??= globalThis;
  globalThis.addEventListener ??= () => {};
  const { applyExternalSync, get } = await import('../src/store.js');
  applyExternalSync({
    cards: [
      {
        s: '海',
        t: '海',
        p: 'hai3',
        d: 'ocean',
        cat: 'Nature',
        ivl: 5,
        reps: 2,
        stab: 5,
        diff: 5,
        last: 1000,
      },
    ],
    cats: ['Nature'],
    known: { 海: 1 },
  });
  assert.equal(get('cards').length, 1);
  assert.equal(get('cards')[0].s, '海');
  assert.ok(get('cats').includes('Nature'));
  assert.equal(get('known')['海'], 1);
});
// Simulated drawing: every stroke shifted, scaled, tilted and shaken. Real hands will do worse than this.
test('handwriting finds the character among nine matches', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  const AB = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
  const pick = Object.keys(shapes)
    .filter((c) => dict.charFreq(c) > 5)
    .filter((_, i) => i % 60 === 0);
  const messy = (c) =>
    shapes[c].map((s) => {
      const [dx, dy, k, a] = [rnd() * 7, rnd() * 7, 1 + rnd() * 0.35, rnd() * 0.3];
      const p = s.match(/../g).map((x) => [AB.indexOf(x[0]), AB.indexOf(x[1])]);
      const [cx, cy] = p[3];
      return p.map(([x, y]) => {
        const u = (x - cx) * k,
          v = (y - cy) * k;
        return [
          cx + u * Math.cos(a) - v * Math.sin(a) + dx + rnd() * 3,
          cy + u * Math.sin(a) + v * Math.cos(a) + dy + rnd() * 3,
        ];
      });
    });
  const rate = (f) =>
    pick.filter((c) => recognize(f(messy(c)), dict.charFreq).includes(c)).length / pick.length;
  const t = performance.now();
  const r = {
    all: rate((s) => s),
    shuffled: rate((s) =>
      s
        .map((x) => [rnd(), x])
        .sort((a, b) => a[0] - b[0])
        .map((x) => x[1]),
    ),
    joined: rate((s) => (s.length > 3 ? [...s.slice(0, 1), [...s[1], ...s[2]], ...s.slice(3)] : s)),
    half: rate((s) => s.slice(0, Math.max(1, Math.ceil(s.length * 0.6)))),
  };
  console.log(
    pick.length,
    'characters',
    r,
    `${Math.round((performance.now() - t) / pick.length / 4)} ms each`,
  );
  assert.ok(r.all > 0.9 && r.shuffled > 0.9);
});

// 好 as a real user drew it on 2026-12-26: four joined strokes instead of six. Stroke matching alone never listed it.
test('joined-up handwriting is read by its whole shape', async () => {
  await initInk(
    readFileSync(new URL('../public/data/ink.onnx', import.meta.url)),
    readFileSync(new URL('../public/data/ink.txt', import.meta.url), 'utf8'),
    readFileSync(
      new URL('../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', import.meta.url),
    ),
  );
  const hao = [
    [
      [340, 462],
      [340, 555],
      [328, 602],
      [345, 605],
      [380, 630],
      [437, 660],
    ],
    [
      [275, 529],
      [385, 529],
      [385, 560],
      [375, 630],
      [365, 700],
    ],
    [
      [450, 460],
      [572, 460],
      [490, 520],
      [505, 570],
      [520, 640],
      [533, 690],
      [530, 720],
      [515, 728],
      [463, 692],
    ],
    [
      [448, 532],
      [566, 532],
    ],
  ];
  assert.ok(!recognize(hao, dict.charFreq).includes('好'));
  assert.equal(blend(await readInk(hao), recognize(hao, dict.charFreq))[0], '好');
  assert.equal(
    (
      await readInk([
        [
          [20, 120],
          [220, 118],
        ],
      ])
    )[0][0],
    '一',
  );
  await readInk([[[100, 100]]]); // a single tap does not break it
  let seed = 3;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    AB = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
  const pick = Object.keys(shapes)
    .filter((c) => dict.charFreq(c) > 5)
    .filter((_, i) => i % 60 === 0);
  let found = 0;
  for (const c of pick) {
    const s = [];
    for (const x of shapes[c]) {
      const p = x
        .match(/../g)
        .map((q) => [AB.indexOf(q[0]) + rnd() * 3, AB.indexOf(q[1]) + rnd() * 3]);
      if (s.length && rnd() < 0.4) s.at(-1).push(...p);
      else s.push(p);
    }
    if (blend(await readInk(s), recognize(s, dict.charFreq)).includes(c)) found++;
  }
  console.log('joined strokes, in the nine:', found, 'of', pick.length);
  assert.ok(found / pick.length > 0.85);
});

test('multi-character handwriting reads whole words side by side and boosts dictionary words', async () => {
  const AB = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
  const compose = (word, gap = 14) => {
    const strokes = [];
    let offset = 0;
    for (const c of word) {
      for (const s of shapes[c] ?? []) {
        strokes.push(s.match(/../g).map((q) => [AB.indexOf(q[0]) + offset, AB.indexOf(q[1])]));
      }
      offset += 64 + gap;
    }
    return strokes;
  };
  for (const word of ['你好', '喜欢', '中国', '图书馆']) {
    const hits = blend(await readInk(compose(word)), [], { isWord: (w) => dict.D.by.has(w) });
    assert.equal(hits[0], word, `${word}: got ${hits.join(', ')}`);
    assert.ok(hits.length <= 5, `too many multi-char hits for ${word}: ${hits.join(', ')}`);
  }
  // Single characters (including left-right compounds and wide horizontal chars 二/三) stay strictly single-character.
  for (const ch of ['好', '明', '海', '二', '三']) {
    const hits = blend(await readInk(compose(ch)), [], { isWord: (w) => dict.D.by.has(w) });
    assert.equal(hits[0], ch, `${ch}: got ${hits.join(', ')}`);
    assert.ok(
      hits.every((h) => [...h].length === 1),
      `multi-char leak for ${ch}: ${hits.join(', ')}`,
    );
  }
  // Prefix-aware reranking: after 你, a close call between 子 and 好 picks 好 because 你好 is a word.
  const reranked = blend(
    [
      ['子', 0.45],
      ['好', 0.42],
    ],
    [],
    { isWord: (w) => dict.D.by.has(w), prefix: '你' },
  );
  assert.equal(reranked[0], '好');
});

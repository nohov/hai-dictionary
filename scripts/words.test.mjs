// Searches the way people type. words.txt: everyday English, natural phrases, then pinyin and odd typing; answers written by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { D, init, lookup, search } from '../src/dict.js';
import { matches, parseQuery, plain, pretty } from '../src/pinyin.js';

const load = (n) => JSON.parse(readFileSync(new URL(`../public/data/${n}.json`, import.meta.url)));
init({ words: load('words'), chars: load('chars'), examples: [], simp: load('simp'), english: load('english') });
readFileSync(new URL('words.txt', import.meta.url), 'utf8').trim().split('\n').forEach((line, k) => test(['everyday English', 'plurals and phrases', 'pinyin and odd typing'][k], () => {
  const all = line.split(';').map((x) => x.split('=')), missed = all.filter(([q, a]) => !search(q).hits.slice(0, 5).some((w) => a.split('|').includes(w.s))).map((x) => x[0]);
  console.log(`${all.length - missed.length} of ${all.length} in the first five. Missed: ${missed.join(', ')}`);
  assert.ok(missed.length <= all.length * 0.08);
}));
test('every entry can be found by its characters and its pinyin', () => {
  for (const w of D.words) {
    assert.ok(lookup(w.s).includes(w) && lookup(w.t).includes(w), w.s);
    if (plain(w.p) && !/[^a-zü1-5 ]/i.test(w.p)) for (const p of [w.p, pretty(w.p), pretty(w.p).replaceAll(' ', '')]) assert.ok(matches(w.p, parseQuery(p)) > 1, `${w.s} ${p}`);
  }
});
test('HSK words come first', () => { for (const w of D.words.filter((w, i) => w.hsk && i % 60 === 0)) assert.equal(search(w.s).hits[0].s, w.s); });

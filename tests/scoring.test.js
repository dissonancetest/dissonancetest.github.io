import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, VALUES, FEELINGS, SCALES, MODULES, TOTAL_RESPONSES } from '../js/instrument.js';
import { score, quality, bandFor } from '../js/scoring.js';

const fill = (list, n) => Object.fromEntries(list.map(({ id }) => [id, n]));
const make = (p, a, i, d = 1) => ({
  practice: fill(ITEMS, p), aspiration: fill(ITEMS, a), importance: fill(VALUES, i), discomfort: fill(FEELINGS, d),
});

test('instrument covers every value: two items each, three for benevolence, unique ids, 55 responses', () => {
  for (const v of VALUES) assert.equal(ITEMS.filter((i) => i.value === v.id).length, v.id === 'benevolence' ? 3 : 2, v.id);
  assert.equal(new Set(ITEMS.map((i) => i.id)).size, ITEMS.length);
  assert.equal(TOTAL_RESPONSES, 55);
  for (const m of MODULES) {
    for (const e of m.entries) {
      assert.equal(e.labels.length, 7, `${m.id}.${e.id}`);
      assert.match(e.text, /^[A-Z].*\?$/, `${m.id}.${e.id} is one full question`);
    }
  }
});

test('both behavior sections ask about the same behaviors on the same scale', () => {
  const [practice, aspiration] = MODULES;
  assert.deepEqual(practice.entries.map((e) => e.id), ITEMS.map((i) => i.id));
  assert.deepEqual(aspiration.entries.map((e) => e.id), ITEMS.map((i) => i.id));
  ITEMS.forEach((item, i) => {
    assert.ok(item.kind in SCALES, item.id);
    assert.equal(practice.entries[i].labels, SCALES[item.kind]);
    assert.equal(aspiration.entries[i].labels, SCALES[item.kind]);
    assert.ok(practice.entries[i].text.includes(item.act) && aspiration.entries[i].text.includes(item.act), item.id);
    assert.notEqual(practice.entries[i].text, aspiration.entries[i].text, item.id);
  });
});

test('index spans 0 to 100', () => {
  assert.equal(score(make(4, 4, 5)).index, 0);
  assert.equal(score(make(1, 7, 5)).index, 100);
  assert.equal(score(make(7, 1, 5)).index, 100);
});

test('no gap means no top items and equal direction', () => {
  const r = score(make(4, 4, 5));
  assert.deepEqual(r.topItems, []);
  assert.ok(r.values.every((v) => v.direction === 'equal'));
});

test('opposite gaps within a value do not cancel', () => {
  const r = make(4, 4, 7);
  r.aspiration.po1 = 7;
  r.aspiration.po2 = 1;
  const v = score(r).values.find((x) => x.id === 'power');
  assert.equal(v.practice, v.aspiration);
  assert.equal(v.gap, 3);
  assert.equal(v.direction, 'mixed');
});

test('direction says where practice sits relative to aspiration', () => {
  assert.equal(score(make(2, 5, 4)).values[0].direction, 'below');
  assert.equal(score(make(5, 2, 4)).values[0].direction, 'above');
});

test('importance weights the index (hand-computed)', () => {
  const r = make(4, 4, 4);          // every weight = 3
  r.importance.power = 7;           // weight = 6
  r.aspiration.po1 = 6;             // gap = 2
  r.aspiration.po2 = 6;
  const s = score(r);               // steps = (6 * 2) / (9 * 3 + 6) = 12 / 33
  assert.ok(Math.abs(s.steps - 12 / 33) < 1e-12);
  assert.ok(Math.abs(s.index - (100 * 12) / 33 / 6) < 1e-9);
  assert.equal(s.values[0].id, 'power');
});

test('a gap in a value rated not at all important counts for nothing', () => {
  const r = make(4, 4, 5);
  r.importance.power = 1;
  r.aspiration.po1 = 7;
  const s = score(r);
  assert.equal(s.index, 0);
  assert.deepEqual(s.topItems, []);
});

test('all values unimportant falls back to equal weights', () => {
  const s = score(make(2, 5, 1));
  assert.equal(s.unweighted, true);
  assert.equal(s.index, 50);
});

test('discomfort is the mean of three ratings', () => {
  const r = make(4, 4, 4);
  r.discomfort = { uncomfortable: 2, uneasy: 4, bothered: 6 };
  assert.equal(score(r).discomfort, 4);
  assert.equal(score(make(4, 4, 4, 1)).discomfort, 1);
  assert.equal(score(make(4, 4, 4, 7)).discomfort, 7);
});

test('discomfort never changes the gap results', () => {
  const { discomfort: low, ...calm } = score(make(2, 5, 4, 1));
  const { discomfort: high, ...upset } = score(make(2, 5, 4, 7));
  assert.notEqual(low, high);
  assert.deepEqual(calm, upset);
});

test('band boundaries', () => {
  assert.deepEqual([0, 0.99, 1, 1.99, 2, 2.99, 3, 6].map(bandFor),
    ['low', 'low', 'moderate', 'moderate', 'high', 'high', 'very high', 'very high']);
});

test('missing and out-of-range responses are rejected', () => {
  for (const bad of [undefined, 0, 8, 3.5, '4']) {
    const r = make(4, 4, 4);
    r.practice.sd1 = bad;
    assert.throws(() => score(r), RangeError);
    const d = make(4, 4, 4);
    d.discomfort.uneasy = bad;
    assert.throws(() => score(d), RangeError);
  }
});

test('quality flags straight-lining and speed, and passes ordinary data', () => {
  const r = make(4, 5, 4);
  assert.equal(quality(r, [400, 500, 9000]).flags.length, 3);
  r.practice.sd1 = 2;
  r.aspiration.sd1 = 6;
  assert.deepEqual(quality(r, [3000, 4000]), { medianMs: 3500, flags: [] });
});

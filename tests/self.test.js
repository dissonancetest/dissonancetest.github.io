import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRAITS, FEELINGS, MODULES, TOTAL_RESPONSES } from '../self/js/instrument.js';
import { score } from '../self/js/scoring.js';

const fill = (self, behavior, feel = 1) => ({
  self: Object.fromEntries(TRAITS.map((t) => [t.id, self])),
  behavior: Object.fromEntries(TRAITS.map((t) => [t.id, behavior])),
  discomfort: Object.fromEntries(FEELINGS.map((f) => [f.id, feel])),
});

test('has 23 questions in 3 sections', () => {
  assert.equal(MODULES.length, 3);
  assert.equal(TOTAL_RESPONSES, 23);
});

test('strong self-image and daily contradicting behavior scores 100', () => {
  assert.equal(score(fill(7, 7)).index, 100);
  assert.equal(score(fill(7, 7)).band, 'very high');
});

test('behavior does not count against a trait you do not claim', () => {
  assert.equal(score(fill(1, 7)).index, 0);
});

test('a strong self-image with no contradicting behavior scores 0', () => {
  assert.equal(score(fill(7, 1)).index, 0);
});

test('middle answers give a quarter of the maximum', () => {
  assert.equal(score(fill(4, 4)).index, 25);
});

test('missing answers are rejected', () => {
  const r = fill(4, 4);
  delete r.behavior.honest;
  assert.throws(() => score(r), RangeError);
});

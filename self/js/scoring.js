import { TRAITS, FEELINGS, MODULES, SCALE_MIN, SCALE_MAX } from './instrument.js';

const RANGE = SCALE_MAX - SCALE_MIN;
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

// Cutoffs match the main test's bands (about 17, 33 and 50). They are
// descriptive choices, not population norms.
export function bandFor(index) {
  if (index < 50 / 3) return 'low';
  if (index < 100 / 3) return 'moderate';
  if (index < 50) return 'high';
  return 'very high';
}

/**
 * responses: { self: {traitId: 1..7}, behavior: {traitId: 1..7}, discomfort: {feelingId: 1..7} }
 *
 * held(trait)     = (agreement - 1) / 6, from 0 (strongly disagree) to 1 (strongly agree)
 * done(trait)     = (frequency - 1) / 6, from 0 (never) to 1 (daily)
 * conflict(trait) = held × done, so it is high only when both are high:
 *                   a behavior counts against a self-image only if you hold it.
 * index           = 100 × mean conflict over the ten traits
 * discomfort      = mean of the three feeling ratings, a separate score.
 */
export function score(responses) {
  for (const module of MODULES) {
    for (const { id } of module.entries) {
      const r = responses[module.id]?.[id];
      if (!Number.isInteger(r) || r < SCALE_MIN || r > SCALE_MAX) {
        throw new RangeError(`Missing or invalid response: ${module.id}.${id}`);
      }
    }
  }
  const traits = TRAITS.map((t) => {
    const self = responses.self[t.id];
    const behavior = responses.behavior[t.id];
    const held = (self - SCALE_MIN) / RANGE;
    const done = (behavior - SCALE_MIN) / RANGE;
    return { ...t, self, behavior, held, done, conflict: held * done };
  });
  const index = 100 * mean(traits.map((t) => t.conflict));
  return {
    index,
    band: bandFor(index),
    discomfort: mean(FEELINGS.map((f) => responses.discomfort[f.id])),
    traits,
  };
}

/** Response-quality checks. Flags are prompts for caution, not proof of carelessness. */
export function quality(responses, latencies) {
  const sorted = [...latencies].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const medianMs = !sorted.length ? null
    : sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const flags = [];
  if (medianMs !== null && medianMs < 1000) {
    flags.push('Half or more of your answers took about a second or less, which is very fast for reading each item.');
  }
  for (const module of MODULES.filter((m) => m.id !== 'discomfort')) {
    if (new Set(Object.values(responses[module.id])).size === 1) {
      flags.push(`Every answer in “${module.title}” was the same.`);
    }
  }
  return { medianMs, flags };
}

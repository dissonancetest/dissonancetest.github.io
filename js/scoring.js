import { ITEMS, VALUES, FEELINGS, MODULES, SCALE_MIN, SCALE_MAX } from './instrument.js';

export const MAX_GAP = SCALE_MAX - SCALE_MIN;

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const mean = (xs) => sum(xs) / xs.length;

// Cutoffs are whole response steps (1, 2 and 3 of 6), not population norms.
export function bandFor(steps) {
  if (steps < 1) return 'low';
  if (steps < 2) return 'moderate';
  if (steps < 3) return 'high';
  return 'very high';
}

function directionOf(diffs) {
  if (diffs.every((d) => d === 0)) return 'equal';
  if (diffs.every((d) => d >= 0)) return 'below';
  if (diffs.every((d) => d <= 0)) return 'above';
  return 'mixed';
}

/**
 * responses: { practice: {itemId: 1..7}, aspiration: {itemId: 1..7}, importance: {valueId: 1..7},
 *              discomfort: {feelingId: 1..7} }
 *
 * gap(value)  = mean of |aspiration - practice| over that value's items
 * weight      = importance - 1, so "not at all important" counts for nothing
 * index       = 100 * sum(weight * gap) / (MAX_GAP * sum(weight))
 *
 * discomfort  = mean of the three feeling ratings, left on their 1 to 7 scale.
 *               It is a separate score and never changes the index.
 *
 * Differences are made absolute per item, before averaging, so opposite gaps
 * within one value cannot cancel out.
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

  const rawWeights = VALUES.map((v) => responses.importance[v.id] - SCALE_MIN);
  // With every value rated unimportant the weighted mean is undefined.
  const unweighted = sum(rawWeights) === 0;
  const weights = unweighted ? VALUES.map(() => 1) : rawWeights;
  const weightOf = Object.fromEntries(VALUES.map((v, i) => [v.id, weights[i]]));

  const items = ITEMS.map((item) => {
    const practice = responses.practice[item.id];
    const aspiration = responses.aspiration[item.id];
    const diff = aspiration - practice;
    return { ...item, practice, aspiration, diff, weighted: Math.abs(diff) * weightOf[item.value] };
  });

  const values = VALUES.map((v) => {
    const own = items.filter((i) => i.value === v.id);
    const gap = mean(own.map((i) => Math.abs(i.diff)));
    return {
      ...v,
      practice: mean(own.map((i) => i.practice)),
      aspiration: mean(own.map((i) => i.aspiration)),
      gap,
      importance: responses.importance[v.id],
      contribution: gap * weightOf[v.id],
      direction: directionOf(own.map((i) => i.diff)),
    };
  });

  const steps = sum(values.map((v) => v.contribution)) / sum(weights);

  return {
    index: (100 * steps) / MAX_GAP,
    steps,
    band: bandFor(steps),
    unweighted,
    discomfort: mean(FEELINGS.map((f) => responses.discomfort[f.id])),
    values: values.sort((a, b) => b.contribution - a.contribution || b.gap - a.gap),
    topItems: items.filter((i) => i.weighted > 0).sort((a, b) => b.weighted - a.weighted).slice(0, 3),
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
  for (const module of MODULES) {
    // Identical importance or discomfort ratings are plausible, so only the
    // two behavior sections are checked.
    if (module.id !== 'practice' && module.id !== 'aspiration') continue;
    if (new Set(Object.values(responses[module.id])).size === 1) {
      flags.push(`Every answer in “${module.title}” was the same.`);
    }
  }
  return { medianMs, flags };
}

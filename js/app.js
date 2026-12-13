import { VERSION, VALUES, SCALES, MODULES, TOTAL_RESPONSES, SCALE_MIN, SCALE_MAX } from './instrument.js';
import { score, quality, MAX_GAP } from './scoring.js';
import { participant, isAdult, consented, needsAge } from './participant.js';

const STORAGE_KEY = 'dissonance.session';

// Finished results go to this Supabase table. The publishable key is meant to
// be public: row level security lets it add rows but never read them.
const RESULTS_URL = 'https://jylwceeuaixfnihozsve.supabase.co/rest/v1/results';
const RESULTS_KEY = 'sb_publishable_mkcXKxZauvN3kbjGi_qPkA_ku1z-AHK';
const ADVANCE_MS = 140; // long enough to see the chosen answer invert
const app = document.getElementById('app');

// Published as a claude.ai artifact, the page can't print or start downloads.
// It saves files through the host instead, where the host allows it.
const hosted = Boolean(window.claude?.use);
let hostDownloads = null;

/* ---------- session ---------- */

// The flow is one flat list: home, then each section's intro and items, then
// a confirmation screen, then the results.
const STEPS = [
  { type: 'home' },
  ...MODULES.flatMap((module, m) => [
    { type: 'intro', module, m },
    ...module.entries.map((_, n) => ({ type: 'item', module, m, n })),
  ]),
  { type: 'finish' },
  { type: 'results' },
];

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function newSession() {
  return {
    version: VERSION,
    step: 0,
    order: Object.fromEntries(MODULES.map((m) => [m.id, shuffle(m.entries.map((e) => e.id))])),
    responses: Object.fromEntries(MODULES.map((m) => [m.id, {}])),
    latencies: Object.fromEntries(MODULES.map((m) => [m.id, {}])),
  };
}

// sessionStorage survives a reload but is cleared when the tab closes.
function load() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    if (saved?.version === VERSION && STEPS[saved.step]) return saved;
  } catch { /* storage blocked or corrupt: start fresh */ }
  return newSession();
}

function save() {
  try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session)); } catch { /* keep going in memory */ }
}

function reset() {
  try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* nothing stored */ }
  session = newSession();
  location.hash = '';
  render();
}

let session = load();
let shownAt = 0;
let locked = false;

/* ---------- navigation ---------- */

const current = () => STEPS[session.step];
const onMethod = () => location.hash === '#method';

function entryFor({ module, n }) {
  const id = session.order[module.id][n];
  return module.entries.find((e) => e.id === id);
}

// Sections close once you move on, so earlier answers can't be matched to later
// ones. Until the next section starts, its intro still lets you go back.
function canGoBack() {
  const step = current();
  if (step.type === 'item') return step.n > 0;
  if (step.type === 'intro') return step.m > 0;
  return step.type === 'finish';
}

function go(delta) {
  session.step += delta;
  save();
  render();
}

function back() {
  if (!locked && canGoBack()) go(-1);
}

function next() {
  if (locked) return;
  const step = current();
  if (step.type === 'results') return;
  if (step.type === 'item' && !session.responses[step.module.id][entryFor(step).id]) return;
  if (step.type === 'home') session.startedAt = Date.now();
  if (step.type === 'finish') submit();
  go(1);
}

// The box on the last screen starts as answered on the front page.
const sharing = () => isAdult() && (session.share ?? consented());

// Sends one row when the results are first shown, but only for adults who
// agreed. No names, emails or device details are included.
function submit() {
  if (session.submitted || !sharing()) return;
  session.submitted = true;
  save();
  try {
    const result = score(session.responses);
    const latencies = MODULES.flatMap((m) => Object.values(session.latencies[m.id]));
    const { medianMs, flags } = quality(session.responses, latencies);
    const round = (x) => Math.round(x * 100) / 100;
    const row = {
      version: VERSION,
      ...participant(),
      research_consent: true,
      completion_seconds: session.startedAt ? Math.max(0, Math.round((Date.now() - session.startedAt) / 1000)) : null,
      dissonance_index: round(result.index),
      discomfort: round(result.discomfort),
      median_ms: medianMs === null ? null : Math.round(medianMs),
      flags,
      value_scores: Object.fromEntries(result.values.map((v) => [v.id,
        { practice: round(v.practice), aspiration: round(v.aspiration), gap: round(v.gap), importance: v.importance }])),
      answers: session.responses,
    };
    fetch(RESULTS_URL, {
      method: 'POST',
      keepalive: true,
      headers: { apikey: RESULTS_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(row),
    }).catch(() => { /* offline or blocked: the results page still works */ });
  } catch { /* never let saving get in the way of showing results */ }
}

// Sets the current item's answer. Dragging and arrow keys only set it; a
// number key also moves on, since it's a deliberate single choice.
function answer(value, { advance = false } = {}) {
  const step = current();
  if (locked || step.type !== 'item' || onMethod()) return;
  const entry = entryFor(step);
  session.responses[step.module.id][entry.id] = value;
  // Keep the first response time; revisits don't overwrite it.
  session.latencies[step.module.id][entry.id] ??= Math.round(performance.now() - shownAt);
  save();
  showValue(entry, value);
  if (!advance) return;
  locked = true;
  setTimeout(() => { locked = false; go(1); }, ADVANCE_MS);
}

/* ---------- slider ---------- */

// The slider starts with no thumb, so no position is suggested as the default.
// It is a custom control because a native range input always has a value.
const percent = (value) => `${((value - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100}%`;

function layoutSlider() {
  app.querySelectorAll('[data-tick]').forEach((el) => {
    el.style.left = percent(SCALE_MIN + Number(el.dataset.tick));
  });
  const step = current();
  const value = session.responses[step.module.id][entryFor(step).id];
  if (value) showValue(entryFor(step), value);
}

function showValue(entry, value) {
  const slider = app.querySelector('#slider');
  if (!slider) return;
  const label = entry.labels[value - SCALE_MIN];
  slider.classList.remove('unset');
  slider.setAttribute('aria-valuenow', value);
  slider.setAttribute('aria-valuetext', `${value}, ${label}`);
  slider.querySelector('.thumb').style.left = percent(value);
  slider.querySelector('.fill').style.width = percent(value);
  const readout = app.querySelector('#readout');
  readout.textContent = label;
  readout.classList.add('set');
  app.querySelectorAll('[data-tick]').forEach((el) => {
    el.classList.toggle('chosen', SCALE_MIN + Number(el.dataset.tick) === value);
  });
  const nextButton = app.querySelector('[data-action="next"]');
  if (nextButton) nextButton.disabled = false;
}

function valueAt(clientX) {
  const box = app.querySelector('#slider').getBoundingClientRect();
  const fraction = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
  return SCALE_MIN + Math.round(fraction * (SCALE_MAX - SCALE_MIN));
}

let dragging = null;

/* ---------- views ---------- */

const backButton = () => (canGoBack() ? '<button data-action="back">Back</button>' : '');

// Phones show the .brief text and wider screens the .full text.
function homeView() {
  return `
    <h1 tabindex="-1">How far is what you do from what you want to do?</h1>
    <p class="full">Cognitive dissonance is the tension that can arise when your actions and beliefs conflict. This questionnaire looks for one source of it: the gap between your practical values, which show in what you do, and your aspirational values, which you want to live by. It also asks, separately, how uncomfortable any gaps feel.</p>
    <p class="brief">Compares what you did in the past month with how you want to live.</p>
    <ul class="brief">
      <li>${TOTAL_RESPONSES} questions, about 8 minutes</li>
      <li>Saved for research only if you agreed</li>
      <li>Experimental: it can’t diagnose anything</li>
    </ul>
    <ul class="full">
      <li>${TOTAL_RESPONSES} questions in ${MODULES.length} sections, about 8 minutes.</li>
      <li>Your answers are saved for research only if you agreed to that on the front page. You can change your mind on the last screen. If they are saved, so is your country, but no name, email or contact details. See the <a href="../privacy/">privacy policy</a>.</li>
      <li>This is an experimental measure. It has not been validated and cannot diagnose anything.</li>
    </ul>
    <div class="actions"><button class="primary begin" data-action="next">Begin</button></div>
    <p class="prompt press">press enter to begin</p>`;
}

function introView({ module, m }) {
  return `
    <p>Section ${m + 1} of ${MODULES.length}, ${module.entries.length} questions</p>
    <h1 tabindex="-1">${module.title}</h1>
    <p>${module.intro}</p>
    ${m > 0 ? '<p>Once you start this section, you can’t change your answers in the one before it.</p>' : ''}
    <div class="actions">
      <button class="primary" data-action="next">Start section</button>
      ${backButton()}
    </div>`;
}

function itemView(step) {
  const { module, m, n } = step;
  const entry = entryFor(step);
  const chosen = session.responses[module.id][entry.id];
  const position = MODULES.slice(0, m).reduce((sum, x) => sum + x.entries.length, 0) + n + 1;
  const width = 25;
  const filled = Math.round(((position - 1) / TOTAL_RESPONSES) * width);
  const ticks = (inner) => entry.labels.map((_, i) => inner(i)).join('');

  return `
    <div class="status">
      <span>${module.title}</span>
      <span><span class="bar" aria-hidden="true">[${'#'.repeat(filled)}${'-'.repeat(width - filled)}] </span>${position}/${TOTAL_RESPONSES}</span>
    </div>
    <h1 class="question" tabindex="-1" id="question">${entry.text}</h1>
    <p class="readout" id="readout" aria-hidden="true">${position === 1 ? 'Tap or drag the line' : ''}</p>
    <div class="track">
      <div class="slider unset" id="slider" role="slider" tabindex="0" aria-labelledby="question"
        aria-valuemin="${SCALE_MIN}" aria-valuemax="${SCALE_MAX}" aria-valuetext="Not answered">
        <span class="rail"></span>
        <span class="fill"></span>
        ${ticks((i) => `<span class="tick" data-tick="${i}"></span>`)}
        <span class="thumb"></span>
      </div>
      <div class="numbers" aria-hidden="true">${ticks((i) => `<span data-tick="${i}">${SCALE_MIN + i}</span>`)}</div>
    </div>
    <div class="ends" aria-hidden="true"><span>${entry.labels[0]}</span><span>${entry.labels.at(-1)}</span></div>
    <p class="prompt">drag or press ${SCALE_MIN}-${SCALE_MAX}, enter for next${canGoBack() ? ', backspace to go back' : ''} <span class="cursor"></span></p>
    <div class="actions">
      ${backButton()}
      <button class="primary" data-action="next"${chosen ? '' : ' disabled'}>Next</button>
      <button data-action="reset" data-confirm="Erase all answers?">Quit</button>
    </div>`;
}

function finishView() {
  return `
    <h1 tabindex="-1">All ${TOTAL_RESPONSES} answers recorded.</h1>
    <p>You can still go back through this last section. Once you see your results, your answers are final.</p>
    ${isAdult() ? `<label class="consent"><input type="checkbox" id="share"${sharing() ? ' checked' : ''}> Save my answers for research</label>` : ''}
    <div class="actions">
      <button class="primary" data-action="next">See results</button>
      ${backButton()}
    </div>`;
}

// One character per half step from 1 to 7: every possible two-item mean.
function plot({ practice, aspiration }) {
  const at = (x) => Math.round((x - SCALE_MIN) * 2);
  const p = at(practice);
  const a = at(aspiration);
  return Array.from({ length: MAX_GAP * 2 + 1 }, (_, i) => {
    if (i === p && i === a) return '*';
    if (i === p) return 'P';
    if (i === a) return 'A';
    return i > Math.min(p, a) && i < Math.max(p, a) ? '=' : '.';
  }).join('');
}

// Ticks at 0, 17, 33, 50 and 100: the band cutoffs.
function ruler(index) {
  const line = [...'|----|----|----|--------------|'];
  line[Math.round((index / 100) * (line.length - 1))] = '█';
  return `${line.join('')}\n0    17   33   50           100`;
}

function bandText({ index, steps, values }) {
  if (index === 0) {
    return values.some((v) => v.gap > 0)
      ? 'Your only gaps were in values you rated not at all important, so they don’t count toward the index.'
      : 'You gave the same answer for what you do and what you want to do on every item.';
  }
  return `Across your values, what you do and what you want to do differ by an average of ${steps.toFixed(2)} steps on the seven-point scale. The largest possible gap is ${MAX_GAP} steps.`;
}

// One bar per value: the size of its gap, 0 to MAX_GAP. A gap has a true zero,
// so bar length is a fair way to show it.
function gapRow(v) {
  return `<div class="chart-row" role="img" aria-label="${v.name}: gap ${v.gap.toFixed(1)} out of ${MAX_GAP}">
    <span class="chart-label">${v.name}</span>
    <svg class="chart-bars" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" y1="10" x2="100" y2="10" stroke="currentColor" stroke-width="1" stroke-dasharray="1 4" vector-effect="non-scaling-stroke"/>
      <rect x="0" y="3" width="${((v.gap / MAX_GAP) * 100).toFixed(2)}" height="14" fill="currentColor"/>
    </svg>
    <span class="chart-gap">${v.gap.toFixed(1)}</span>
  </div>`;
}

function gapAxis() {
  return `<div class="chart-axis" aria-hidden="true"><span></span><span class="ticks gap-ticks">${Array.from({ length: MAX_GAP + 1 }, (_, i) => `<span class="g${i}">${i}</span>`).join('')}</span><span></span></div>`;
}

function resultsView() {
  const result = score(session.responses);
  const latencies = MODULES.flatMap((m) => Object.values(session.latencies[m.id]));
  const { medianMs, flags } = quality(session.responses, latencies);
  const label = (item, n) => `“${SCALES[item.kind][n - SCALE_MIN].toLowerCase()}” (${n})`;

  return `
    <h1 class="index" tabindex="-1">Dissonance index <strong>${result.index.toFixed(1)}</strong> out of 100, ${result.band}</h1>
    <pre class="ruler" aria-hidden="true">${ruler(result.index)}</pre>
    <p>${bandText(result)}${result.unweighted ? ' You rated every value not at all important, so all ten count equally here.' : ' Values you rated as more important count for more.'}</p>
    <p>This index shows where dissonance could come from. Your discomfort score below covers how it feels. “Low” to “very high” describe the size of the gap, not how you compare with other people.</p>
    ${flags.map((f) => `<p class="flag">Read this result with caution. ${f}</p>`).join('')}

    <h2>Discomfort</h2>
    <p><strong>${result.discomfort.toFixed(1)}</strong> on a scale from ${SCALE_MIN} (not at all) to ${SCALE_MAX} (extremely).</p>
    <p>This is the average of how uncomfortable, uneasy and bothered you said any differences made you feel, before you saw your results. It doesn’t change your index. The two can disagree: a wide gap may not bother you, and a small one may bother you a lot. The scores use different scales, so don’t compare the numbers directly.</p>

    <h2>Your gaps, by value</h2>
    <p>Each bar shows how far apart what you did and what you’d like to do are, from 0 (no gap) to ${MAX_GAP} (the largest possible). The biggest gaps are at the top.</p>
    ${gapAxis()}
    ${[...result.values].sort((a, b) => b.gap - a.gap).map(gapRow).join('')}

    <h2>Your values, by effect on the index</h2>
    <table>
      <thead><tr>
        <th scope="col">Value</th>
        <th scope="col" aria-hidden="true">1 to 7</th>
        <th scope="col" class="num wide">Practice</th>
        <th scope="col" class="num wide">Aspiration</th>
        <th scope="col" class="num">Gap</th>
        <th scope="col" class="num wide">Weight</th>
        <th scope="col">You are</th>
      </tr></thead>
      <tbody>${result.values.map((v) => `<tr>
        <th scope="row">${v.name}</th>
        <td class="plot" aria-hidden="true">${plot(v)}</td>
        <td class="num wide">${v.practice.toFixed(1)}</td>
        <td class="num wide">${v.aspiration.toFixed(1)}</td>
        <td class="num">${v.gap.toFixed(1)}</td>
        <td class="num wide">${result.unweighted ? 1 : v.importance - SCALE_MIN}</td>
        <td>${v.direction}</td>
      </tr>`).join('')}</tbody>
    </table>
    <p class="legend">P is practice, A is aspiration, and * means they match. “Below” means you do this less than you want to, and “above” means more. “Mixed” means one of the two items is below and the other above, so the gap can be larger than the distance from P to A.</p>

    ${result.topItems.length ? `
    <h2>Where the gap is widest, weighted by importance</h2>
    <ul>${result.topItems.map((i) => `<li>${i.label}: you answered ${label(i, i.practice)} for the past month and ${label(i, i.aspiration)} for an ideal month.</li>`).join('')}</ul>` : ''}

    <h2>Response check</h2>
    <p>Median response time: ${medianMs === null ? 'not recorded' : `${(medianMs / 1000).toFixed(1)} s`}. ${flags.length ? 'See the caution above.' : 'No very fast or identical answering patterns found.'}</p>

    <div class="actions">
      <button data-action="download"${hosted && !hostDownloads ? ' hidden' : ''}>Download data (.csv)</button>
      ${hosted ? '' : '<button data-action="print">Print</button>'}
      <button data-action="reset" data-confirm="Erase all answers?">Erase and restart</button>
    </div>
    <p id="save-status" class="save-status" role="status"></p>`;
}

function methodView() {
  return `
    <h1 tabindex="-1">Method</h1>
    <p>Version ${VERSION}. Experimental and not validated.</p>

    <h2>What it measures</h2>
    <p>Festinger proposed that inconsistent cognitions produce dissonance, and that it grows with their importance. This questionnaire applies that idea to values. It compares what you do with what you want to do, then weights each gap by how much the value matters to you.</p>
    <p>A gap is a possible source of dissonance, not the feeling itself. Elliot and Devine describe dissonance as psychological discomfort, so this questionnaire scores discomfort separately. Someone can have a wide gap and feel at ease with it.</p>

    <h2>Design</h2>
    <ul>
      <li>The ten values come from Schwartz’s theory: ${VALUES.map((v) => v.name.toLowerCase()).join(', ')}. The behavior and importance questions were written for this project and are not from a published scale.</li>
      <li>Each value has two behaviors, except benevolence, which has a third about honesty. A value’s gap is the average over its behaviors, so every value still counts equally. You rate each one twice, once for the past month and once for an ideal month, using the same seven-point scale both times so the answers can be subtracted. Depending on the behavior, answers describe how often you did it when you had the chance, how many times you did it, or how much time it took.</li>
      <li>Answers use a slider with no starting position, so no answer is suggested in advance.</li>
      <li>The practice section comes first so that stating your ideals doesn’t influence how you report your behavior. Question order is random within each section, and earlier sections can’t be reopened.</li>
      <li>Gaps count in both directions. Doing something more than you want to is also a mismatch.</li>
      <li>The last section asks how uncomfortable, uneasy and bothered you feel about any differences. Those three words come from Elliot and Devine’s measure, as reported by Bran and Vaidis. The prompt and response labels were written for this project. The Dissonance Thermometer places these words in a longer list of feelings. Here they appear alone, so this is an adaptation and evidence for the original may not apply.</li>
      <li>Discomfort comes after the other ratings but before the results, so seeing a score can’t affect it.</li>
      <li>Comparing actual and ideal selves follows Higgins. Rating importance alongside behavior has a precedent in the Valued Living Questionnaire.</li>
    </ul>

    <h2>Scoring</h2>
    <pre class="formula">gap    = mean of |aspiration - practice| over a value’s two items
weight = importance - 1
index  = 100 × sum(weight × gap) / (${MAX_GAP} × sum(weight))

discomfort = mean of the three feeling ratings (1 to 7)</pre>
    <p>Discomfort is never added to the index. Keeping the scores separate makes it possible to test whether people with bigger gaps report more discomfort. It has no low or high labels because there are no norms to base them on.</p>
    <p>If you rate every value not at all important, all ten are weighted equally.</p>
    <p>The labels follow the average weighted gap: low is under 1 step, moderate is 1 to under 2, high is 2 to under 3, and very high is 3 or more. On the index, those cutoffs fall at about 17, 33 and 50. They are descriptive choices, not clinical thresholds or population norms.</p>

    <h2>Data</h2>
    <p>These tests are for people aged 18 and over. If you agree, your results are saved to a research database when you reach them: your answers, scores, median response time, how long the test took, your age group, your gender if you gave it, your country, and that you agreed. Your country is worked out from your internet (IP) address, and the address itself isn’t saved with your results. A random ID links the two tests if you take both in one visit. It isn’t made from anything about you. If the box on the last screen is unticked, nothing is saved. No name, email, account or exact location is collected, and the saved data can only be read by the researcher. More in the <a href="../privacy/">privacy policy</a>.</p>

    <h2>Limits</h2>
    <ul>
      <li>Reliability and validity have not been tested. Two items give only a rough reading of each value, so treat differences between values as prompts for reflection.</li>
      <li>Difference scores can be less reliable than the ratings behind them, and they can hide which rating drives a result. Edwards covers these problems. The data download includes both original ratings so they can be analyzed separately.</li>
      <li>Both ratings are self-reported in one sitting. Memory, wanting to look good and wanting to seem consistent can all change the gap.</li>
      <li>The discomfort section asks about all your differences together, so it can’t show which value is behind a feeling. It relies on the differences you notice yourself, and its wording may suggest that differences should feel bad. One set of answers also can’t show that a gap caused the feeling.</li>
      <li>The practice questions cover one month, which may not be typical for you.</li>
      <li>Some questions ask how often and others how much time. The index counts a step on either scale as equal, which is a simplification.</li>
    </ul>

    <h2>References</h2>
    <ul class="ref">
      <li>Bran, A., &amp; Vaidis, D. C. (2020). On the characteristics of the cognitive dissonance state: Exploration within the Pleasure Arousal Dominance model. Psychologica Belgica, 60(1), 86-102.</li>
      <li>Edwards, J. R. (2001). Ten difference score myths. Organizational Research Methods, 4(3), 265-287.</li>
      <li>Elliot, A. J., &amp; Devine, P. G. (1994). On the motivational nature of cognitive dissonance: Dissonance as psychological discomfort. Journal of Personality and Social Psychology, 67(3), 382-394.</li>
      <li>Festinger, L. (1957). A theory of cognitive dissonance. Stanford University Press.</li>
      <li>Higgins, E. T. (1987). Self-discrepancy: A theory relating self and affect. Psychological Review, 94(3), 319-340.</li>
      <li>Schwartz, S. H. (1992). Universals in the content and structure of values: Theoretical advances and empirical tests in 20 countries. Advances in Experimental Social Psychology, 25, 1-65.</li>
      <li>Wilson, K. G., Sandoz, E. K., Kitchens, J., &amp; Roberts, M. (2010). The Valued Living Questionnaire: Defining and measuring valued action within a behavioral framework. The Psychological Record, 60(2), 249-272.</li>
    </ul>
    <p>© 2026 Dissonance. All rights reserved.</p>
    <div class="actions"><button data-action="close-method">${session.step === 0 ? 'Back to start' : 'Back to where you were'}</button></div>`;
}

const VIEWS = { home: homeView, intro: introView, item: itemView, finish: finishView, results: resultsView };

function render({ focus = true } = {}) {
  // Adults only: anyone who skipped the front page is sent there first.
  if (!hosted && !onMethod() && needsAge()) { location.replace('../#gender'); return; }
  const step = current();
  app.innerHTML = onMethod() ? methodView() : VIEWS[step.type](step);
  window.scrollTo(0, 0);
  const slider = onMethod() ? null : app.querySelector('#slider');
  if (slider) layoutSlider();
  // Focus makes screen readers announce each new screen. On a question it goes
  // to the slider, which is labeled by the question, so arrow keys work at once.
  if (focus) (slider ?? app.querySelector('h1')).focus({ preventScroll: true });
  shownAt = performance.now();
}

/* ---------- export ---------- */

async function saveThroughHost(csv) {
  let message;
  try {
    await hostDownloads.save({ filename: 'dissonance-data.csv', data: csv });
    message = 'Data sent to your device to save.';
  } catch (error) {
    message = {
      declined: 'Download canceled. Nothing was saved.',
      rate_limited: 'A download is already open, or there were too many attempts. Wait a moment, then try again.',
      host_unavailable: 'This app can’t save files. Open this link in a web browser, retake the assessment there, then download your data.',
    }[error?.code] ?? 'The file couldn’t be saved here. Your results are still on this page.';
  }
  const status = document.getElementById('save-status');
  if (status) status.textContent = message;
}

function download() {
  const quote = (x) => `"${String(x ?? '').replaceAll('"', '""')}"`;
  const rows = [['version', 'section', 'position', 'item_id', 'value', 'text', 'response', 'response_ms']];
  for (const module of MODULES) {
    session.order[module.id].forEach((id, i) => {
      const entry = module.entries.find((e) => e.id === id);
      rows.push([VERSION, module.id, i + 1, id, entry.value, entry.text,
        session.responses[module.id][id], session.latencies[module.id][id]]);
    });
  }
  // The byte-order mark makes Excel read the file as UTF-8.
  const csv = `\uFEFF${rows.map((r) => r.map(quote).join(',')).join('\r\n')}\r\n`;
  if (hosted) return saveThroughHost(csv);
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'dissonance-data.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- events ---------- */

const ACTIONS = {
  next,
  back,
  download,
  print: () => window.print(),
  reset,
  'close-method': () => { location.hash = ''; },
};

app.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (locked || button.disabled) return;
  // Destructive buttons ask once, in place, before acting.
  if (button.dataset.confirm) {
    button.textContent = button.dataset.confirm;
    delete button.dataset.confirm;
    return;
  }
  ACTIONS[button.dataset.action]?.();
});

app.addEventListener('change', (event) => {
  if (event.target.id !== 'share') return;
  session.share = event.target.checked;
  save();
});

app.addEventListener('pointerdown', (event) => {
  if (!event.target.closest('.track') || locked || event.button > 0) return;
  event.preventDefault();
  const slider = app.querySelector('#slider');
  slider.focus({ preventScroll: true });
  slider.setPointerCapture(event.pointerId);
  dragging = event.pointerId;
  answer(valueAt(event.clientX));
});

app.addEventListener('pointermove', (event) => {
  if (event.pointerId !== dragging) return;
  const step = current();
  const value = valueAt(event.clientX);
  if (value !== session.responses[step.module.id][entryFor(step).id]) answer(value);
});

const stopDragging = () => { dragging = null; };
app.addEventListener('pointerup', stopDragging);
app.addEventListener('pointercancel', stopDragging);

document.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || onMethod()) return;
  // Arrow keys move the slider one step, and may repeat while held.
  if (event.target.id === 'slider') {
    const step = current();
    const value = session.responses[step.module.id][entryFor(step).id];
    const moves = {
      ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, Home: -SCALE_MAX, End: SCALE_MAX,
    };
    if (event.key in moves) {
      event.preventDefault();
      // From no answer, the first arrow press lands on the middle.
      const start = value ?? (SCALE_MIN + SCALE_MAX) / 2 - Math.sign(moves[event.key]);
      answer(Math.min(SCALE_MAX, Math.max(SCALE_MIN, start + moves[event.key])));
      return;
    }
  }
  // Ignoring other repeats stops a held key from answering several questions.
  if (event.repeat) return;
  if (event.key === 'Enter') {
    if (event.target.closest('a, button')) return; // the focused control handles it
    event.preventDefault();
    next();
  } else if (event.key === 'Backspace') {
    event.preventDefault();
    back();
  } else if (/^\d$/.test(event.key)) {
    const value = Number(event.key);
    if (value >= SCALE_MIN && value <= SCALE_MAX) answer(value, { advance: true });
  }
});

window.addEventListener('hashchange', () => render());

render({ focus: false });

if (hosted) {
  window.claude.use('downloads').then((downloads) => {
    hostDownloads = downloads;
    const button = app.querySelector('[data-action="download"]');
    if (button && downloads) button.hidden = false;
  }).catch(() => { /* the download button stays hidden */ });
}

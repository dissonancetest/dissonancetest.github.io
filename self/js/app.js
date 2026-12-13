import { VERSION, TRAITS, MODULES, LABELS, TOTAL_RESPONSES, SCALE_MIN, SCALE_MAX } from './instrument.js';
import { score, quality } from './scoring.js';
import { participant, isAdult, consented, needsAge } from '../../js/participant.js';

const STORAGE_KEY = 'dissonance.self.session';

// Finished results go to their own Supabase table, apart from the main test's.
// The publishable key is meant to be public: row level security lets it add
// rows but never read them.
const RESULTS_URL = 'https://jylwceeuaixfnihozsve.supabase.co/rest/v1/self_results';
const RESULTS_KEY = 'sb_publishable_mkcXKxZauvN3kbjGi_qPkA_ku1z-AHK';
const ADVANCE_MS = 140;
const app = document.getElementById('app');

/* ---------- session ---------- */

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
      trait_scores: Object.fromEntries(result.traits.map((t) => [t.id,
        { self: t.self, behavior: t.behavior, conflict: round(t.conflict) }])),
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

function answer(value, { advance = false } = {}) {
  const step = current();
  if (locked || step.type !== 'item' || onMethod()) return;
  const entry = entryFor(step);
  session.responses[step.module.id][entry.id] = value;
  session.latencies[step.module.id][entry.id] ??= Math.round(performance.now() - shownAt);
  save();
  showValue(entry, value);
  if (!advance) return;
  locked = true;
  setTimeout(() => { locked = false; go(1); }, ADVANCE_MS);
}

/* ---------- slider ---------- */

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
    <h1 tabindex="-1">Do you act like the person you think you are?</h1>
    <p class="full">Cognitive dissonance is the tension that can arise when your actions and beliefs conflict. This questionnaire looks for one source of it: the gap between how you see yourself and what you actually did in the past month. It also asks, separately, how uncomfortable that gap feels.</p>
    <p class="brief">Compares how you see yourself with what you actually did in the past month.</p>
    <ul class="brief">
      <li>${TOTAL_RESPONSES} questions, about 3 minutes</li>
      <li>Saved for research only if you agreed</li>
      <li>Experimental: it can’t diagnose anything</li>
    </ul>
    <ul class="full">
      <li>${TOTAL_RESPONSES} questions in ${MODULES.length} sections, about 3 minutes.</li>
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
  const ticks = (inner) => entry.labels.map((_, i) => inner(i)).join('');

  return `
    <div class="status">
      <span>${module.title}</span>
      <span>${position} of ${TOTAL_RESPONSES}</span>
    </div>
    <div class="progress" aria-hidden="true"><span data-progress="${((position - 1) / TOTAL_RESPONSES) * 100}"></span></div>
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

// A solid meter with the four bands marked under it; the person's band is bold.
function meter(index, band) {
  const bands = ['low', 'moderate', 'high', 'very high'];
  return `<div class="meter" aria-hidden="true">
      <span class="meter-fill" data-progress="${index.toFixed(1)}"></span>
      ${[50 / 3, 100 / 3, 50].map((x) => `<span class="meter-cut" data-left="${x.toFixed(2)}"></span>`).join('')}
    </div>
    <div class="meter-bands" aria-hidden="true">${bands.map((b) => `<span${b === band ? ' class="on"' : ''}>${b[0].toUpperCase()}${b.slice(1)}</span>`).join('')}</div>`;
}

// One bar per trait: its conflict, 0 to 100. Conflict has a true zero, so bar
// length is a fair way to show it.
function conflictRow(t) {
  const value = Math.round(t.conflict * 100);
  return `<div class="chart-row" role="img" aria-label="${t.name}: conflict ${value} out of 100">
    <span class="chart-label">${t.name}</span>
    <svg class="chart-bars" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" y1="10" x2="100" y2="10" stroke="currentColor" stroke-width="1" stroke-dasharray="1 4" vector-effect="non-scaling-stroke"/>
      <rect x="0" y="3" width="${(t.conflict * 100).toFixed(2)}" height="14" fill="currentColor"/>
    </svg>
    <span class="chart-gap">${value}</span>
  </div>`;
}

function conflictAxis() {
  return `<div class="chart-axis" aria-hidden="true"><span></span><span class="ticks gap-ticks"><span class="g0">0</span><span class="g3">50</span><span class="g6">100</span></span><span></span></div>`;
}

function resultsView() {
  const result = score(session.responses);
  const latencies = MODULES.flatMap((m) => Object.values(session.latencies[m.id]));
  const { medianMs, flags } = quality(session.responses, latencies);
  const sorted = [...result.traits].sort((a, b) => b.conflict - a.conflict);
  const top = sorted.filter((t) => t.conflict > 0).slice(0, 3);
  const said = (t) => LABELS.self[t.self - SCALE_MIN].toLowerCase();
  const did = (t) => LABELS.behavior[t.behavior - SCALE_MIN].toLowerCase();

  return `
    <section class="score-card">
      <p class="card-label">Self-image dissonance</p>
      <h1 class="index" tabindex="-1"><span class="visually-hidden">Self-image dissonance </span><strong>${result.index.toFixed(1)}</strong> out of 100, ${result.band}</h1>
      ${meter(result.index, result.band)}
      <p class="card-summary">${top.length
    ? `Biggest conflict: <strong>${top[0].name}</strong>. You said ${said(top[0])} to “${top[0].claim}” But in the past month, ${top[0].label.toLowerCase()}: ${did(top[0])}.`
    : 'No conflicts: nothing you did went against a self-image you hold.'}</p>
    </section>
    <p>${result.index === 0
    ? 'None of your answers paired a self-image you hold with behavior that goes against it.'
    : 'This score is high when you strongly see yourself a certain way and also often did things that go against it. A behavior doesn’t count against a trait you don’t claim.'}</p>
    <p>“Low” to “very high” describe the size of the conflict, not how you compare with other people.</p>
    ${flags.map((f) => `<p class="flag">Read this result with caution. ${f}</p>`).join('')}

    <h2>Discomfort</h2>
    <p><strong>${result.discomfort.toFixed(1)}</strong> on a scale from ${SCALE_MIN} (not at all) to ${SCALE_MAX} (extremely).</p>
    <p>This is how uncomfortable, uneasy and bothered you said these mismatches make you feel, before you saw your results. It doesn’t change your score above.</p>

    <h2>Conflict, by trait</h2>
    <p>Each bar combines how strongly you claimed the trait with how often you did the opposite, from 0 (no conflict) to 100 (strongly agree and did the opposite daily). The biggest conflicts are at the top.</p>
    ${conflictAxis()}
    ${sorted.map(conflictRow).join('')}

    ${top.length ? `
    <h2>Your biggest conflicts</h2>
    <ul>${top.map((t) => `<li>“${t.claim}” You said ${said(t)}. ${t.label} in the past month: ${did(t)}.</li>`).join('')}</ul>` : ''}

    <h2>Response check</h2>
    <p>Median response time: ${medianMs === null ? 'not recorded' : `${(medianMs / 1000).toFixed(1)} s`}. ${flags.length ? 'See the caution above.' : 'No very fast or identical answering patterns found.'}</p>

    <div class="actions">
      <button data-action="print">Print</button>
      <button data-action="reset" data-confirm="Erase all answers?">Erase and restart</button>
    </div>`;
}

function methodView() {
  return `
    <h1 tabindex="-1">Method</h1>
    <p>Version ${VERSION}. Experimental and not validated. A companion to the <a href="../values/">values test</a>, built to compare with it.</p>

    <h2>What it measures</h2>
    <p>Festinger proposed that inconsistent cognitions produce dissonance. Aronson argued that dissonance is strongest when behavior contradicts a person’s self-concept, as when someone who sees themself as honest tells a lie. This questionnaire asks how strongly you hold ten self-images, then how often in the past month you did something that goes against each one.</p>
    <p>A conflict is a possible source of dissonance, not the feeling itself, so discomfort is scored separately, following Elliot and Devine.</p>

    <h2>Design</h2>
    <ul>
      <li>Ten traits, each with one self-image statement and one behavior that contradicts it. The behaviors were chosen to be concrete and common in an ordinary month, so the answer depends on choices more than on luck. Items were written for this project.</li>
      <li>Self-image statements come first, then behaviors, then discomfort. Questions are in random order within each section, and earlier sections can’t be reopened, so the two halves of a pair are never side by side.</li>
      <li>Answers use a slider with no starting position, so no answer is suggested in advance.</li>
    </ul>

    <h2>Scoring</h2>
    <pre class="formula">held     = (agreement - 1) / 6     0 = strongly disagree, 1 = strongly agree
done     = (frequency - 1) / 6     0 = never, 1 = daily
conflict = held × done
index    = 100 × mean conflict over the ten traits

discomfort = mean of the three feeling ratings (1 to 7)</pre>
    <p>Multiplying means a trait only counts when both parts are high. Someone who doesn’t claim to be patient isn’t penalized for losing their temper. The labels low, moderate, high and very high start at about 17, 33 and 50, matching the values test. They are descriptive, not norms.</p>

    <h2>Data</h2>
    <p>These tests are for people aged 18 and over. If you agree, your results are saved to a research database when you reach them: your answers, scores, median response time, how long the test took, your age group, your gender if you gave it, your country, and that you agreed. Your country is worked out from your internet (IP) address, and the address itself isn’t saved with your results. A random ID links the two tests if you take both in one visit. It isn’t made from anything about you. If the box on the last screen is unticked, nothing is saved. No name, email, account or exact location is collected, and the saved data can only be read by the researcher. More in the <a href="../privacy/">privacy policy</a>.</p>

    <h2>Limits</h2>
    <ul>
      <li>Reliability and validity have not been tested. One behavior per trait gives only a rough reading.</li>
      <li>People who notice a conflict often soften their self-image or underreport the behavior. Both lower the score, so it may miss dissonance that has already been reduced.</li>
      <li>Answering the self-image questions first may make people report less of the contradicting behavior.</li>
      <li>How often a behavior happens also depends on opportunity, for example how many friends message you.</li>
    </ul>

    <h2>References</h2>
    <ul class="ref">
      <li>Aronson, E. (1969). The theory of cognitive dissonance: A current perspective. Advances in Experimental Social Psychology, 4, 1-34.</li>
      <li>Elliot, A. J., &amp; Devine, P. G. (1994). On the motivational nature of cognitive dissonance: Dissonance as psychological discomfort. Journal of Personality and Social Psychology, 67(3), 382-394.</li>
      <li>Festinger, L. (1957). A theory of cognitive dissonance. Stanford University Press.</li>
    </ul>
    <p>© 2026 Dissonance. All rights reserved.</p>
    <div class="actions"><button data-action="close-method">${session.step === 0 ? 'Back to start' : 'Back to where you were'}</button></div>`;
}

const VIEWS = { home: homeView, intro: introView, item: itemView, finish: finishView, results: resultsView };

function render({ focus = true } = {}) {
  // Adults only: anyone who skipped the front page is sent there first.
  if (!onMethod() && needsAge()) { location.replace('../#gender'); return; }
  const step = current();
  app.innerHTML = onMethod() ? methodView() : VIEWS[step.type](step);
  window.scrollTo(0, 0);
  const slider = onMethod() ? null : app.querySelector('#slider');
  if (slider) layoutSlider();
  app.querySelectorAll('[data-progress]').forEach((el) => { el.style.width = `${el.dataset.progress}%`; });
  app.querySelectorAll('[data-left]').forEach((el) => { el.style.left = `${el.dataset.left}%`; });
  if (focus) (slider ?? app.querySelector('h1')).focus({ preventScroll: true });
  shownAt = performance.now();
}

/* ---------- events ---------- */

const ACTIONS = {
  next,
  back,
  print: () => window.print(),
  reset,
  'close-method': () => { location.hash = ''; },
};

app.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (locked || button.disabled) return;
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
  if (event.target.id === 'slider') {
    const step = current();
    const value = session.responses[step.module.id][entryFor(step).id];
    const moves = {
      ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, Home: -SCALE_MAX, End: SCALE_MAX,
    };
    if (event.key in moves) {
      event.preventDefault();
      const start = value ?? (SCALE_MIN + SCALE_MAX) / 2 - Math.sign(moves[event.key]);
      answer(Math.min(SCALE_MAX, Math.max(SCALE_MIN, start + moves[event.key])));
      return;
    }
  }
  if (event.repeat) return;
  if (event.key === 'Enter') {
    if (event.target.closest('a, button')) return;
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

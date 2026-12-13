// The questionnaire. Change VERSION whenever wording, items or scales change:
// saved sessions from another version are discarded, and every export carries it.
export const VERSION = '0.6.1';

export const SCALE_MIN = 1;
export const SCALE_MAX = 7;

// Each behavior is answered as how often (the share of chances you took), how
// many times (a count, for one-off actions) or how much time, whichever fits.
// All use seven steps, and the two answers for one behavior always share a
// scale, so they can be subtracted.
export const SCALES = {
  often: ['Never', 'Rarely', 'Occasionally', 'Sometimes', 'Often', 'Usually', 'Always'],
  time: ['None', 'Very little', 'A little', 'Some', 'A fair amount', 'A lot', 'A great deal'],
  count: ['Never', 'Once', 'A few times', 'About weekly', 'Several times a week', 'Almost daily', 'Daily'],
};
const IMPORTANCE = [
  'Not at all important', 'Slightly important', 'Somewhat important', 'Moderately important',
  'Important', 'Very important', 'Extremely important',
];
const INTENSITY = ['Not at all', 'Slightly', 'Somewhat', 'Moderately', 'Quite a bit', 'Very much', 'Extremely'];

// Ten value domains from Schwartz (1992), described in plain words.
export const VALUES = [
  { id: 'self_direction', name: 'Self-direction', definition: 'Making your own choices' },
  { id: 'stimulation', name: 'Stimulation', definition: 'Excitement and new experiences', plural: true },
  { id: 'hedonism', name: 'Hedonism', definition: 'Enjoying life' },
  { id: 'achievement', name: 'Achievement', definition: 'Being successful' },
  { id: 'power', name: 'Power', definition: 'Having wealth and influence' },
  { id: 'security', name: 'Security', definition: 'Health, safety and stability', plural: true },
  { id: 'conformity', name: 'Conformity', definition: 'Following rules and being polite' },
  { id: 'tradition', name: 'Tradition', definition: 'Keeping up traditions' },
  { id: 'benevolence', name: 'Benevolence', definition: 'Caring for the people close to you' },
  { id: 'universalism', name: 'Universalism', definition: 'Fairness for everyone and caring for nature' },
];

// `wording` overrides the question where the template would read badly.
// `act` finishes "how often did/would you ..." or "how much time did/would you
// spend ...", so it must read correctly in both. `label` names the behavior in
// the results. Items are original to this project.
export const ITEMS = [
  { id: 'sd1', value: 'self_direction', kind: 'often', act: 'say what you really', label: 'Saying what you really think, even when it’s uncomfortable',
    wording: { did: 'how often did you say what you really thought, even when it was uncomfortable', would: 'how often would you say what you really think, even when it’s uncomfortable' } },
  { id: 'sd2', value: 'self_direction', kind: 'time', act: 'on a hobby, side project or interest', label: 'Time on hobbies, side projects or interests' },
  { id: 'st1', value: 'stimulation', kind: 'count', act: 'try a food, place or activity you’d never tried before', label: 'Trying something you’d never tried' },
  { id: 'st2', value: 'stimulation', kind: 'time', act: 'doing something outside your usual routine', label: 'Time outside your usual routine' },
  { id: 'he1', value: 'hedonism', kind: 'time', act: 'doing something purely for fun, like a game, a show or going out', label: 'Time doing things purely for fun' },
  { id: 'he2', value: 'hedonism', kind: 'count', act: 'spend money or time on something you enjoy', label: 'Spending money or time on things you enjoy' },
  { id: 'ac1', value: 'achievement', kind: 'time', act: 'working on a goal that matters to you, like school, work or training', label: 'Time working on your goals' },
  { id: 'ac2', value: 'achievement', kind: 'count', act: 'put in extra effort to do something really well', label: 'Putting in extra effort' },
  { id: 'po1', value: 'power', kind: 'count', act: 'take the lead on something, at work, school or home', label: 'Taking the lead on something' },
  { id: 'po2', value: 'power', kind: 'time', act: 'trying to make more money, like working extra hours at your job or a side hustle', label: 'Time trying to make more money' },
  { id: 'se1', value: 'security', kind: 'count', act: 'put money into savings', label: 'Putting money into savings' },
  { id: 'se2', value: 'security', kind: 'count', act: 'exercise for at least 20 minutes', label: 'Exercising for at least 20 minutes' },
  { id: 'co1', value: 'conformity', kind: 'often', act: 'follow through on plans and promises you made', label: 'Following through on plans and promises' },
  { id: 'co2', value: 'conformity', kind: 'often', act: 'polite, even when you', label: 'Being polite, even when you didn’t feel like it',
    wording: { did: 'how often were you polite, even when you didn’t feel like it', would: 'how often would you be polite, even when you don’t feel like it' } },
  { id: 'tr1', value: 'tradition', kind: 'count', act: 'do something that', label: 'Connecting to your culture, religion or heritage',
    wording: { did: 'how often did you do something that connected you to your culture, religion or heritage', would: 'how often would you do something that connects you to your culture, religion or heritage' } },
  { id: 'tr2', value: 'tradition', kind: 'often', act: 'follow the customs or rules of your culture or religion, like those about food, dress or holidays', label: 'Following the customs or rules of your culture or religion' },
  { id: 'be1', value: 'benevolence', kind: 'time', act: 'with your family', label: 'Time with your family' },
  { id: 'be2', value: 'benevolence', kind: 'count', act: 'help someone you care about', label: 'Helping someone you care about' },
  { id: 'be3', value: 'benevolence', kind: 'count', act: 'lie, even about something small', label: 'Lying, even about something small' },
  { id: 'un1', value: 'universalism', kind: 'often', act: 'pick the greener option, like walking, reusing or buying less', label: 'Picking the greener option' },
  { id: 'un2', value: 'universalism', kind: 'count', act: 'volunteer or donate to a cause you care about', label: 'Volunteering or donating to a cause you care about' },
];

const ask = {
  often: (when, verb, act) => `${when}, how often ${verb} you ${act}?`,
  count: (when, verb, act) => `${when}, how often ${verb} you ${act}?`,
  time: (when, verb, act) => `${when}, how much time ${verb} you spend ${act}?`,
};
const behaviorEntries = (when, verb) => ITEMS.map((item) => ({
  id: item.id,
  value: item.value,
  text: item.wording ? `${when}, ${item.wording[verb]}?` : ask[item.kind](when, verb, item.act),
  labels: SCALES[item.kind],
}));

// The three discomfort words from Elliot and Devine (1994). The question and
// the response labels are this project's own.
export const FEELINGS = [
  { id: 'uncomfortable', word: 'uncomfortable' },
  { id: 'uneasy', word: 'uneasy' },
  { id: 'bothered', word: 'bothered' },
];
// Each question names the difference it asks about, so it makes sense on its
// own screen without the person having seen their answers side by side.
const FEELING_TEXT = {
  bothered: 'How much does it bother you that the way you live doesn’t match the way you’d like to live?',
  uncomfortable: 'How uncomfortable do you feel about the difference between what you do and what you’d like to do?',
  uneasy: 'How uneasy does the gap between how you live and how you’d like to live make you feel?',
};

// Practice comes first so that freshly stated ideals cannot anchor reports of
// behavior. Discomfort comes last, so it can refer to both, but before the
// results, so that seeing a score cannot change the feeling reported.
// The questions never show value names.
export const MODULES = [
  {
    id: 'practice',
    title: 'Practiced values',
    intro: 'These questions are about the past month. Answer for what actually happened, not what you meant to do.',
    entries: behaviorEntries('In the past month', 'did'),
  },
  {
    id: 'aspiration',
    title: 'Aspired values',
    intro: 'Now picture an ideal month, lived exactly the way you want. Answer for your own ideal, not what others expect. Your ideal can be less than what you do now.',
    entries: behaviorEntries('In an ideal month', 'would'),
  },
  {
    id: 'importance',
    title: 'What matters',
    intro: 'How much does each of these matter to you? Try to use the whole scale. Gaps in things that matter more count for more.',
    entries: VALUES.map((v) => ({
      id: v.id,
      value: v.id,
      text: `How important to you ${v.plural ? 'are' : 'is'} ${v.definition.toLowerCase()}?`,
      labels: IMPORTANCE,
    })),
  },
  {
    id: 'discomfort',
    title: 'How it feels',
    intro: 'Think about any gaps between what you do and what you would like to do. If you don’t notice any gaps, or they don’t bring up a feeling, choose 1.',
    entries: FEELINGS.map((f) => ({
      id: f.id,
      value: '',
      text: FEELING_TEXT[f.id],
      labels: INTENSITY,
    })),
  },
];

export const TOTAL_RESPONSES = MODULES.reduce((n, m) => n + m.entries.length, 0);

// The self-image test. Change VERSION whenever wording, items or scales change:
// saved sessions from another version are discarded, and every saved row carries it.
export const VERSION = 'self-0.1.0';

export const SCALE_MIN = 1;
export const SCALE_MAX = 7;

const AGREE = [
  'Strongly disagree', 'Disagree', 'Somewhat disagree', 'Neither agree nor disagree',
  'Somewhat agree', 'Agree', 'Strongly agree',
];
const COUNT = ['Never', 'Once', 'A few times', 'About weekly', 'Several times a week', 'Almost daily', 'Daily'];
const INTENSITY = ['Not at all', 'Slightly', 'Somewhat', 'Moderately', 'Quite a bit', 'Very much', 'Extremely'];

// Each trait pairs a statement about who you are with a concrete behavior from
// the past month that goes against it. Items are original to this project.
export const TRAITS = [
  { id: 'honest', name: 'Honest', claim: 'I am an honest person.', act: 'lie, even about something small', label: 'Lying' },
  { id: 'reliable', name: 'Reliable', claim: 'I keep my promises.', act: 'break a promise or cancel plans at the last minute', label: 'Breaking promises or cancelling plans' },
  { id: 'kind', name: 'Kind', claim: 'I am a kind person.', act: 'say something unkind about someone behind their back', label: 'Saying unkind things behind someone’s back' },
  { id: 'patient', name: 'Patient', claim: 'I am a calm, patient person.', act: 'lose your temper or snap at someone', label: 'Losing your temper' },
  { id: 'hardworking', name: 'Hardworking', claim: 'I am hardworking.', act: 'put off something important you needed to do', label: 'Putting off something important' },
  { id: 'healthy', name: 'Healthy', claim: 'I take good care of my health.', act: 'stay up much later than you meant to', label: 'Staying up later than you meant to' },
  { id: 'careful_money', name: 'Careful with money', claim: 'I am careful with money.', act: 'buy something you didn’t need and later regretted', label: 'Buying things you regretted' },
  { id: 'good_friend', name: 'Good friend', claim: 'I am a good friend.', act: 'ignore a message or call from a friend', label: 'Ignoring a friend’s message or call' },
  { id: 'eco', name: 'Cares for the environment', claim: 'I care about the environment.', act: 'throw away something that could have been reused or recycled', label: 'Throwing away reusable or recyclable things' },
  { id: 'open_minded', name: 'Open-minded', claim: 'I am open-minded.', act: 'judge someone before getting to know them', label: 'Judging someone before knowing them' },
];

export const FEELINGS = [
  { id: 'uncomfortable', text: 'How uncomfortable do you feel about the times your actions didn’t match the person you see yourself as?' },
  { id: 'uneasy', text: 'How uneasy does it make you feel when you act in ways that go against who you think you are?' },
  { id: 'bothered', text: 'How much does it bother you that what you do doesn’t always fit how you see yourself?' },
];

// Self-image comes first, so each behavior is read against a picture of
// yourself you have just stated. The two never appear side by side.
export const MODULES = [
  {
    id: 'self',
    title: 'Who you are',
    intro: 'How much do you agree with each statement? Answer for how you honestly see yourself.',
    entries: TRAITS.map((t) => ({ id: t.id, text: t.claim, labels: AGREE })),
  },
  {
    id: 'behavior',
    title: 'What you did',
    intro: 'These questions are about the past month. Answer for what actually happened.',
    entries: TRAITS.map((t) => ({ id: t.id, text: `In the past month, how often did you ${t.act}?`, labels: COUNT })),
  },
  {
    id: 'discomfort',
    title: 'How it feels',
    intro: 'Think about any times your actions didn’t match how you see yourself. If you can’t think of any, or they don’t bring up a feeling, choose 1.',
    entries: FEELINGS.map((f) => ({ id: f.id, text: f.text, labels: INTENSITY })),
  },
];

export const LABELS = { self: AGREE, behavior: COUNT };
export const TOTAL_RESPONSES = MODULES.reduce((n, m) => n + m.entries.length, 0);

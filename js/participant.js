if (location.hostname === 'dissonancetest.github.io') location.replace('https://dissonancetest.com' + location.pathname + location.hash); // the site moved 
// What the front page asked, kept for this browser tab only. Both tests read it
// and save it with the results if the person agreed.
const GENDERS = ['male', 'female'];
const AGE_GROUPS = ['18-24', '25-34', '35-44', '45-54', '55+'];
const ID_KEY = 'dissonance.participant';

function stored(name) {
  try { return sessionStorage.getItem(`dissonance.${name}`); } catch { return null; }
}

// A changed answer means someone else may be using this tab, so they get a new ID.
export function remember(name, value) {
  try {
    const before = stored(name);
    if (before !== null && before !== value && name !== 'consent') sessionStorage.removeItem(ID_KEY);
    sessionStorage.setItem(`dissonance.${name}`, value);
  } catch { /* storage blocked: nothing will be saved */ }
}

export const isAdult = () => AGE_GROUPS.includes(stored('age'));
export const consented = () => stored('consent') === 'yes';

// With storage blocked the age can't be checked here, so the test still opens,
// but without a known age nothing is ever saved.
export function needsAge() {
  try { sessionStorage.setItem('dissonance.check', '1'); } catch { return false; }
  return !isAdult();
}

// A random ID that links one person's two tests and nothing else. It isn't
// made from any detail about them or their device.
function participantId() {
  const made = '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
    (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16));
  try {
    const id = sessionStorage.getItem(ID_KEY) ?? made;
    sessionStorage.setItem(ID_KEY, id);
    return id;
  } catch { return made; }
}

// The database adds the country itself, from the request's IP address, and
// doesn't keep the address.
export function participant() {
  const pick = (value, valid) => (valid ? value : null);
  const [gender, age] = ['gender', 'age'].map(stored);
  return {
    participant_id: participantId(),
    gender: pick(gender, GENDERS.includes(gender)),
    age_group: pick(age, AGE_GROUPS.includes(age)),
  };
}

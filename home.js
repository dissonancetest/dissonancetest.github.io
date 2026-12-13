import { remember } from './js/participant.js';

// Remembers what is chosen on the front page for this browser tab, so the test
// can save it with the results if the person agrees.
for (const name of ['gender', 'age', 'consent']) {
  document.querySelectorAll(`[data-${name}]`).forEach((link) => {
    link.addEventListener('click', () => remember(name, link.dataset[name]));
  });
}

// Enter goes on from the start screen. A focused link already handles Enter.
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
  if (document.querySelector('.screen:target') || event.target.closest?.('a')) return;
  location.hash = '#gender';
});

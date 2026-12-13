// Remembers the gender chosen on the front page for this browser tab, so the
// test can save it with the anonymous results. The links work without this.
document.querySelectorAll('[data-gender]').forEach((link) => {
  link.addEventListener('click', () => {
    try { sessionStorage.setItem('dissonance.gender', link.dataset.gender); } catch { /* storage blocked */ }
  });
});

// Enter goes on from the start screen. A focused link already handles Enter.
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
  if (document.querySelector('.screen:target') || event.target.closest?.('a')) return;
  location.hash = '#gender';
});

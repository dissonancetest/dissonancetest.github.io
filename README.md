# dissonance

A 55-question assessment, answered on sliders, that estimates cognitive dissonance from the gap between
practical values (what you do) and aspirational values (what you want to do).
A separate score, which doesn't affect the gap index, covers how uncomfortable any gaps feel.
It's a static site with no dependencies or build step. It is for adults (18+). Finished results are saved to Supabase (insert-only from the site) only if the participant agrees.

**Status:** experimental. Its reliability and validity have not been tested, and it has no norms.

**Live site:** https://samsoltani14-pixel.github.io/dissonance/ (GitHub Pages, served from the root of the `main` branch)

## Run

```bash
npm start
```

Then open http://localhost:4173. The site uses JavaScript modules, so opening
`index.html` directly from disk won't work. `npm start` needs Python 3; any static file server also works.

## Test

```bash
npm test
```

## Build the shareable page

```bash
npm run build
```

This creates `dist/dissonance.html`, the version published as a claude.ai artifact.
Rebuild and republish it after any change. It isn't a full HTML file: the host adds the rest.
When publishing, declare the `downloads` capability. Without it, the CSV button stays hidden.
There's no Print button because published pages can't open the print dialog.

## Files

- `js/instrument.js`: values, questions, answer scales and section text. Each behavior is written once and used for both the past-month and ideal-month questions. Change `VERSION` whenever you edit any of them.
- `js/scoring.js`: the index, discomfort score, value breakdown and response checks. It doesn't touch the page.
- `js/participant.js`: age check, consent and the front-page answers, shared by both tests.
- `js/app.js`: screens, keyboard controls, the saved session and CSV export.
- `style.css`: black text on white only, with no greys.

The site's `#method` page explains the theory, scoring, limits and references.
If you change the scoring, update that page too.

## Copyright

© 2026 Dissonance. All rights reserved. The code, questions and text may not be copied or reused without permission.
The Geist Mono font in `fonts/` is separate, under the SIL Open Font License.

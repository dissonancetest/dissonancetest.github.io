// Bundles the site into one file, dist/dissonance.html, for publishing as a
// claude.ai artifact. The host adds the doctype, <head> and <body>.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

const [html, css, ...modules] = await Promise.all(
  ['values/index.html', 'style.css', 'js/instrument.js', 'js/scoring.js', 'js/participant.js', 'js/app.js'].map(read),
);

// The modules share one scope once joined, in dependency order.
const js = modules
  .map((source) => source.replace(/^import .*;\n/gm, '').replace(/^export /gm, ''))
  .join('\n');
const title = html.match(/<title>.*<\/title>/)[0];
const body = html.match(/<body>([\s\S]*)<\/body>/)[1].trim();

if (/^\s*(import|export)\b/m.test(js) || js.includes('</script')) {
  throw new Error('The script could not be bundled safely.');
}

await mkdir(new URL('dist/', root), { recursive: true });
await writeFile(new URL('dist/dissonance.html', root), `${title}
<meta name="claude:viewport-fit-sides" content="cover">
<style>
${css}</style>
${body}
<script type="module">
${js}</script>
`);
console.log('Built dist/dissonance.html');

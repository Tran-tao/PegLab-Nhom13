// Vite emits a self-contained JS entry in this build. Inline it with the CSS
// so the presentation can be opened from disk without a local HTTP server.
import { readFile, writeFile } from 'node:fs/promises';
const base = new URL('../dist/', import.meta.url);
let html = await readFile(new URL('index.html', base), 'utf8');
const script = html.match(/<script type="module" crossorigin src="([^"]+)"><\/script>/);
const css = html.match(/<link rel="stylesheet" crossorigin href="([^"]+)">/);
if (!script || !css) throw Error('Thiếu tài nguyên của bản build Vite.');
const jsContents = await readFile(new URL(script[1], base), 'utf8');
const cssContents = await readFile(new URL(css[1], base), 'utf8');
html = html.replace(script[0], () => '<script type="module">' + jsContents.replace(/<\/script/gi, '<\\/script') + '</script>');
html = html.replace(css[0], () => '<style>' + cssContents + '</style>');
await writeFile(new URL('../PegLab_Demo.html', import.meta.url), html);

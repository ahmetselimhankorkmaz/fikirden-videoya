// Font ve logoları npm paketlerinden public/ altına kopyalar (repoda tutulmaz). `npm install` sonunda çalışır.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (...p) => path.join(root, 'public', ...p);
fs.mkdirSync(out('fonts'), {recursive: true});
fs.mkdirSync(out('logos'), {recursive: true});

for (const [paket, kalinliklar] of [['caveat', [400, 700]], ['inter', [600, 800]], ['jetbrains-mono', [500]]]) {
  for (const k of kalinliklar) for (const alt of ['latin', 'latin-ext']) {
    const ad = `${paket}-${alt}-${k}-normal.woff2`;
    fs.copyFileSync(path.join(root, 'node_modules', '@fontsource', paket, 'files', ad), out('fonts', ad));
  }
}

const ikon = path.join(root, 'node_modules', '@lobehub', 'icons-static-svg', 'icons');
fs.copyFileSync(path.join(ikon, 'claude-color.svg'), out('logos', 'claude.svg'));
fs.copyFileSync(path.join(ikon, 'gemini-color.svg'), out('logos', 'gemini-color.svg'));
// Koyu kare üstünde görünsün diye krem dolgu.
fs.writeFileSync(out('logos', 'openai.svg'), fs.readFileSync(path.join(ikon, 'openai.svg'), 'utf8').replaceAll('currentColor', '#f4f1ea'));

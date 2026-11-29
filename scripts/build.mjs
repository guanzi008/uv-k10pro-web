// SPDX-License-Identifier: MIT
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('..', import.meta.url));
const output = path.join(root, 'dist');
// Version the complete relative-import graph, not just app.mjs. Otherwise a
// fresh HTML/entry module can still import an older cached controller or UI.
async function sourceFiles(directory, prefix = '') {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = prefix + entry.name;
    if (entry.isDirectory()) result.push(...await sourceFiles(path.join(directory, entry.name), relative + '/'));
    else if (entry.isFile()) result.push(relative);
  }
  return result.sort();
}
const source = path.join(root, 'src'), hash = createHash('sha256');
for (const relative of await sourceFiles(source)) {
  hash.update(relative); hash.update('\0'); hash.update(await readFile(path.join(source, relative))); hash.update('\0');
}
const revision = hash.digest('hex').slice(0, 20), assetPath = './assets/' + revision + '/';
let html = await readFile(path.join(root, 'index.html'), 'utf8');
for (const entry of ['styles.css', 'app.mjs']) {
  const reference = '"./src/' + entry + '"';
  if (!html.includes(reference)) throw new Error('Missing HTML entry reference: ' + entry);
  html = html.replaceAll(reference, '"' + assetPath + entry + '"');
}
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(source, path.join(output, 'assets', revision), { recursive: true });
// Keep the former URLs available for already-open/cached older HTML pages.
await cp(source, path.join(output, 'src'), { recursive: true });
await writeFile(path.join(output, 'index.html'), html);
console.log('Static build ready: dist/ (asset revision ' + revision + '; no CDN or build-time downloads)');

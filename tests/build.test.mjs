// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

test('deployment versions the whole module graph and stylesheet when a nested resource changes', async () => {
  const root = fileURLToPath(new URL('..', import.meta.url)), scratch = path.join(root, '.local');
  await mkdir(scratch, { recursive: true });
  const fixture = await mkdtemp(path.join(scratch, 'build-'));
  try {
    await mkdir(path.join(fixture, 'scripts'));
    await mkdir(path.join(fixture, 'src', 'core'), { recursive: true });
    await cp(path.join(root, 'scripts', 'build.mjs'), path.join(fixture, 'scripts', 'build.mjs'));
    await writeFile(path.join(fixture, 'index.html'), '<link rel="stylesheet" href="./src/styles.css"><script type="module" src="./src/app.mjs"></script>');
    const entrySource = 'import ' + JSON.stringify('./core/resource.mjs') + ';\n';
    await writeFile(path.join(fixture, 'src', 'app.mjs'), entrySource);
    await writeFile(path.join(fixture, 'src', 'styles.css'), 'body { color: navy; }\n');
    await writeFile(path.join(fixture, 'src', 'core', 'resource.mjs'), 'export const revision = 1;\n');
    const build = async () => {
      execFileSync(process.execPath, [path.join(fixture, 'scripts', 'build.mjs')]);
      const html = await readFile(path.join(fixture, 'dist', 'index.html'), 'utf8');
      const entries = [...html.matchAll(/(?:href|src)="([^\"]+)"/g)].map(match => match[1]);
      assert.equal(entries.length, 2);
      const directories = entries.map(entry => path.dirname(entry));
      assert.equal(directories[0], directories[1]);
      assert.match(directories[0], /^\.\/assets\/[a-f0-9]{20}$/);
      for (const entry of entries) assert.equal(await readFile(path.join(fixture, 'dist', entry), 'utf8'),
        await readFile(path.join(fixture, 'src', path.basename(entry)), 'utf8'));
      const module = path.join(fixture, 'dist', directories[1], 'core', 'resource.mjs');
      assert.equal(await readFile(module, 'utf8'), await readFile(path.join(fixture, 'src', 'core', 'resource.mjs'), 'utf8'));
      assert.equal(await readFile(path.join(fixture, 'dist', 'src', 'app.mjs'), 'utf8'), entrySource, 'Existing flat URLs remain available');
      return html;
    };
    const initial = await build();
    assert.equal(await build(), initial, 'Unchanged content keeps stable asset URLs');
    await writeFile(path.join(fixture, 'src', 'core', 'resource.mjs'), 'export const revision = 2;\n');
    assert.notEqual(await build(), initial, 'A nested change must invalidate every entry URL, preventing mixed releases');
  } finally { await rm(fixture, { recursive: true, force: true }); }
});

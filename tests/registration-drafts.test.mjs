import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseLegalDocument } from '../src/lib/legal.mjs';

for (const market of ['ru', 'global']) {
  test(market + ' review documents are parseable and explicitly unpublished', async () => {
    for (const name of ['terms', 'privacy']) {
      const file = new URL('../docs/registration-review/' + market + '/' + name + '.md', import.meta.url);
      const source = await readFile(file, 'utf8');
      const { meta } = parseLegalDocument(source);
      assert.equal(meta.status, 'draft');
      assert.equal(meta.effective, null);
      assert.match(source, /\{\{/);
      if (name === 'privacy') assert.match(source, /IP/);
    }
  });
}

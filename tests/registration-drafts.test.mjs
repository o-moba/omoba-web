import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseLegalDocument } from '../src/lib/legal.mjs';

for (const market of ['ru', 'global']) {
  test(market + ' review documents are parseable and explicitly unpublished', async () => {
    for (const name of ['terms', 'privacy']) {
      const file = new URL('../docs/registration-review/' + market + '/' + name + '.md', import.meta.url);
      const source = await readFile(file, 'utf8');
      const { meta, blocks } = parseLegalDocument(source);
      assert.equal(meta.status, 'draft');
      assert.equal(meta.effective, null);
      assert.match(source, /\{\{/);
      assert.match(source, /12\+/);
      assert.match(source, /Соболев Дмитрий Павлович/);
      assert.ok(source.includes(market === 'global' ? 'wotorimovako@gmail.com' : 'wotori@list.ru'));
      if (market === 'global' && name === 'terms') {
        assert.match(source, /Participation is voluntary/);
        assert.match(source, /mandatory rights/);
      }
      if (name === 'privacy') {
        assert.match(source, /IP/);
        assert.ok(blocks.some(block => block.type === 'h2' && block.id === 'requests'));
        assert.match(source, /\]\(\/delete\)/);
      }
    }
  });
}

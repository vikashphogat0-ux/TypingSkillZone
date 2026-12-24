import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const parserDir = path.join(root, 'src/components/passage-parser');

test('browser legacy DOC bundle extracts Uint8Array uploads', async () => {
  const chunkNames = readdirSync(parserDir).filter((name) => /^chunk-.*\.js$/.test(name));
  let WordExtractor;

  for (const chunkName of chunkNames) {
    const moduleUrl = pathToFileURL(path.join(parserDir, chunkName)).href;
    const module = await import(moduleUrl);
    const candidate = module.default || module.WordExtractor;
    if (typeof candidate === 'function' && typeof candidate.prototype?.extract === 'function') {
      WordExtractor = candidate;
      break;
    }
  }

  assert.equal(typeof WordExtractor, 'function', 'expected a generated WordExtractor chunk');

  const sample = new Uint8Array(readFileSync(path.join(root, 'tests/fixtures/sample-document-small.doc')));
  const document = await new WordExtractor().extract(sample);
  const body = document.getBody();

  assert.match(body, /Sample Business Document/);
  assert.ok(body.length > 500, 'expected extracted DOC text, not an empty or truncated result');
});

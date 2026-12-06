import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, controller, extractor, manifest] = await Promise.all([
  readFile(new URL('../admin-passages.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/admin-passages.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/passage-parser/passage-extractors.js', import.meta.url), 'utf8'),
  readFile(new URL('../package.json', import.meta.url), 'utf8').then(JSON.parse)
]);

test('Passage Studio controller only references IDs present in its page template', () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  const selectors = [...controller.matchAll(/\$\(['"]#([a-zA-Z0-9_-]+)['"]\)/g)].map(match => match[1]);
  const missing = [...new Set(selectors.filter(id => !ids.includes(id)))];
  assert.deepEqual(duplicates, [], 'Passage Studio contains duplicate HTML IDs');
  assert.deepEqual(missing, [], 'Passage Studio JavaScript references missing page IDs');
});

test('Passage Studio exposes the four preparation stages and every format choice', () => {
  for (const stage of ['1', '2', '3', '4']) assert.match(html, new RegExp('data-step="' + stage + '"'));
  for (const format of ['continuous', 'paragraph', 'tabbed', 'linebreak', 'custom']) {
    assert.match(html, new RegExp('name="passage-format" value="' + format + '"'));
  }
});

test('browser parser entry module and reproducible build command are configured', () => {
  assert.match(html, /src\/components\/admin-passages\.js/);
  assert.match(controller, /passage-parser\/passage-extractors\.js/);
  assert.match(extractor, /composePassageBlocks/);
  assert.match(extractor, /splitPassageBlocks/);
  assert.equal(typeof manifest.dependencies['word-extractor'], 'string');
  assert.equal(typeof manifest.scripts['build:passage-parser'], 'string');
  assert.equal(typeof manifest.scripts.postinstall, 'string');
});

test('new source snapshots remain separated from the student examination content', () => {
  assert.match(controller, /originalContent:item\.sourceContent/);
  assert.match(controller, /content:item\.examContent/);
  assert.match(controller, /payload\.originalContent=textSource\(\);payload\.replaceSource=true/);
});


test('Passage Studio exposes automatic exam titles and structured block review controls', () => {
  assert.match(html, /id="passage-title-auto"/);
  assert.match(html, /id="structured-review-panel"/);
  assert.match(html, /id="structured-block-list"/);
  assert.match(controller, /titleMode/);
  assert.match(controller, /composePassageBlocks/);
  assert.match(controller, /passage-marker/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, controller, extractor, manifest, formatter, testPage, testEngine] = await Promise.all([
  readFile(new URL('../admin-passages.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/admin-passages.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/passage-parser/passage-extractors.js', import.meta.url), 'utf8'),
  readFile(new URL('../package.json', import.meta.url), 'utf8').then(JSON.parse),
  readFile(new URL('../src/components/passage-formatting.js', import.meta.url), 'utf8'),
  readFile(new URL('../test.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8')
]);

test('Passage Studio controller only references IDs present in its page template', () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  const selectors = [...controller.matchAll(/\$\(['"]#([a-zA-Z0-9_-]+)['"]\)/g)].map(match => match[1]);
  const missing = [...new Set(selectors.filter(id => !ids.includes(id)))];
  assert.deepEqual(duplicates, [], 'Passage Studio contains duplicate HTML IDs');
  assert.deepEqual(missing, [], 'Passage Studio JavaScript references missing page IDs');
});

test('upload guidance matches the single-file-or-ZIP import contract', () => {
  assert.match(html, /Upload one source file or one ZIP archive per batch/);
  assert.doesNotMatch(html, /Upload up to 20 files per batch/);
});

test('Passage Studio exposes the four preparation stages and every format choice', () => {
  for (const stage of ['1', '2', '3', '4']) assert.match(html, new RegExp('data-step="' + stage + '"'));
  for (const format of ['normal', 'continuous', 'paragraph', 'tabbed']) {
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
  assert.match(extractor, /passage-marker/);
});


test('the four passage format controls expose paragraph separator and actual paper metadata', () => {
  for (const id of ['format-paragraph-separator','exam-paper-brand-exam','exam-paper-title','exam-paper-record-id','exam-paper-word-count','exam-paper-character-count']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(controller, /MAX_PASSAGE_CANDIDATES=PASSAGE_STUDIO_LIMITS\.sourcePassages/);
  assert.match(controller, /IMPORT_BATCH_SIZE=PASSAGE_STUDIO_LIMITS\.passagesPerImportChunk/);
  assert.match(controller, /fanOutPassageCandidates/);
  assert.match(controller, /formatPassageText/);
  assert.match(formatter, /format === 'normal'/);
  assert.match(formatter, /format === 'continuous'/);
  assert.match(formatter, /format === 'paragraph'/);
  assert.match(formatter, /format === 'tabbed'/);
});

test('the actual typing workspace uses the same branded passage paper and record identity', () => {
  for (const id of ['passage-sheet-exam','passage-sheet-title','passage-sheet-number','passage-sheet-record-id','passage-sheet-word-count','passage-sheet-character-count']) {
    assert.match(testPage, new RegExp('id="' + id + '"'));
  }
  assert.match(testEngine, /passageSheetRecordId\.textContent/);
  assert.match(testEngine, /passageSheetWordCount\.textContent/);
  assert.match(testEngine, /paragraphFormat=\['paragraph','tabbed','custom'\]/);
});


test('CSV imports expose per-row previews and keep source metadata out of the examination text', () => {
  assert.match(html, /one data row becomes one passage/i);
  assert.match(extractor, /passage_number/);
  assert.match(extractor, /source_reference/);
  assert.match(controller, /queue-file-preview/);
  assert.match(controller, /segment\.sourceRowNumber/);
  assert.match(controller, /currentItem\(\)\?String\(currentItem\(\)\.examContent/);
});

test('passage typeface selection is saved with the profile and reused by the student typing engine', () => {
  assert.match(html, /id="format-font-family"/);
  for (const font of ['auto','ibm-plex-mono','arial','courier-new','noto-sans-devanagari','mangal']) {
    assert.match(html, new RegExp('value="' + font + '"'));
  }
  assert.match(controller, /fontFamily:passageFontStacks/);
  assert.match(controller, /fontFamily:passageFontStacks\[\$\('#format-font-family'\)\.value\]/);
  assert.match(testEngine, /fontStacks\[config\.fontFamily\]/);
});


test('multi-profile upload contract enforces a single-language fan-out and the 500 destination-record ceiling', () => {
  assert.match(html, /id="passage-profile-categories"/);
  assert.match(html, /type="file" accept=/);
  assert.doesNotMatch(html, /id="passage-files" type="file" multiple/);
  assert.match(controller, /Select destination profiles in one language per upload/);
  assert.match(controller, /PASSAGE_STUDIO_LIMITS\.sourcePassages/);
  assert.match(controller, /renderDestinationProfiles\(\)/);
});

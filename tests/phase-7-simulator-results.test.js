import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('exam profiles that disable live error feedback suppress counters and correctness highlighting', async () => {
  const engine = await read('src/components/typing-test-engine.js');
  const html = await read('test.html');
  assert.match(engine, /if\(testConfig&&!testConfig.showErrorsLive\)[\s\S]*?elements\.liveWordStatus\)elements\.liveWordStatus\.hidden=true/);
  assert.match(engine, /testConfig\.showErrorsLive\)\{[\s\S]*?item\.hidden=true/);
  assert.match(html, /id="typing-live-status" data-errors="0" hidden/);
  assert.doesNotMatch(html, /id="typing-live-status"[^>]*>0 correct/);
});

test('live correctness highlighting remains conditional on the selected exam profile', async () => {
  const engine = await read('src/components/typing-test-engine.js');
  assert.match(engine, /if\(testConfig&&!testConfig.showErrorsLive\)[\s\S]*?return;[\s\S]*?const states=liveWordAligner\?\.getWordStates/);
  assert.match(engine, /if\(elements\.liveWordStatus\)elements\.liveWordStatus\.hidden=false/);
});

test('result history table has a named keyboard-reachable scroll region', async () => {
  const html = await read('results.html');
  assert.match(html, /class="table-wrapper result-history-table-wrap" role="region" aria-label="Saved typing result history" tabindex="0"/);
});

test('detailed result report returns to the passage library, not the generic exam catalogue', async () => {
  const html = await read('result-detail.html');
  const controller = await read('src/components/result-detail.js');
  assert.match(html, /<a href="\/passages"[^>]*id="result-detail-passages"/);
  assert.match(controller, /passagesLink\.href='\/passages\?examCode='/);
  assert.match(controller, /retake\.href='\/test\/'/);
});


test('saved result history uses examination names returned by the results API without a catalogue dependency', async () => {
  const controller = await read('src/components/results.js');
  assert.match(controller, /const resultData=await api\(resultsUrl\.pathname\+resultsUrl\.search\)/);
  assert.match(controller, /row\.exam_name\|\|String\(row\.examination_code\|\|'Unknown'\)/);
  assert.doesNotMatch(controller, /api\('\/api\/exams'\)/);
  assert.doesNotMatch(controller, /Promise\.all\(\[\s*api\(resultsUrl/);
});

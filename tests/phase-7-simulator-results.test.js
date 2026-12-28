import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('active timed simulator hides live performance feedback and keeps configured reference highlighting', async () => {
  const source = await read('frontend/app/test.js');
  const start = source.indexOf('export async function renderTest');
  const result = source.indexOf('export function renderResultPage', start);
  const activeTest = source.slice(start, result);
  assert.match(activeTest, /resolvePracticeDisplayMode/);
  assert.match(activeTest, /displayMode==="highlighted"/);
  assert.match(activeTest, /autoScroll/);
  assert.match(activeTest, /scrollIntoView/);
  assert.doesNotMatch(activeTest, /liveWpm|liveErrorCount|updateLiveStats|correctCount/);
  assert.match(activeTest, /Live WPM and error counts are intentionally hidden/);
});

test('saved result analysis displays character-level differences and RKC-style error classifications', async () => {
  const source = await read('frontend/app/test.js');
  const renderer = source.slice(source.indexOf('function resultErrorLabel'), source.indexOf('export async function renderTest'));
  assert.match(renderer, /characterDiffs/);
  assert.match(renderer, /result-char-correct/);
  assert.match(renderer, /result-char-error/);
  assert.match(renderer, /OMITTED WORD · FULL/);
  assert.match(renderer, /EXTRA WORD · FULL/);
  assert.match(renderer, /SPACING ERROR · HALF/);
  assert.match(renderer, /spacingError/);
  assert.match(renderer, /Deduction per error/);
  assert.match(renderer, /Total deduction/);
  assert.match(renderer, /Minimum qualifying marks/);
  assert.match(renderer, /Speed gate/);
  assert.match(renderer, /Marks gate/);
  assert.match(renderer, /Original passage/);
  assert.match(renderer, /Your submission/);
});

test('insufficient attempts never report unchecked errors as zero', async () => {
  const source = await read('frontend/app/test.js');
  const renderer = source.slice(source.indexOf('export function renderResultPage'), source.indexOf('export async function renderTest'));
  assert.match(renderer, /errorChecking/);
  assert.match(renderer, /Not checked/);
  assert.match(renderer, /Not evaluated/);
  assert.match(renderer, /insufficientAttempt/);
  assert.match(renderer, /no typing mistakes are reported/);
});

test('completed attempts recover their server-owned session and result before rendering the report', async () => {
  const source = await read('frontend/app/test.js');
  const finish = source.slice(source.indexOf('async function sessionWasCompleted'), source.indexOf('start.addEventListener'));
  assert.match(finish, /api\("\/api\/practice\/sessions"\)/);
  assert.match(finish, /saved\?\.status==="completed"/);
  assert.match(finish, /await api\("\/api\/practice\/sessions\/"\+state\.sessionId/);
  assert.match(finish, /await api\("\/api\/results"/);
  assert.match(finish, /await api\("\/api\/results\/"\+resultId\+"\/analysis"/);
  assert.match(finish, /state\.sessionCompleted/);
});

test('result navigation returns to the same passage library and preserves the retake route', async () => {
  const source = await read('frontend/app/test.js');
  const renderer = source.slice(source.indexOf('export function renderResultPage'), source.indexOf('export async function renderTest'));
  assert.match(renderer, /href="\+ROOT\+"\/test\/"\+profileId\+"\/"\+passageId/);
  assert.match(renderer, /passages\?profileId=/);
  assert.match(renderer, /Original and typed passage/);
});
test('spacing diagnostics render actual tabs, carriage returns and line feeds visibly', async () => {
  const source = await read('frontend/app/test.js');
  const helper = source.slice(source.indexOf('function renderSpacingDetail'), source.indexOf('export function renderResultPage'));
  assert.ok(helper.includes(String.raw`replace(/\t/g,"⇥")`));
  assert.ok(helper.includes(String.raw`replace(/\r/g,"␍")`));
  assert.ok(helper.includes(String.raw`replace(/\n/g,"↵")`));
});

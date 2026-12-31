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
  assert.match(renderer, /no reference/);
  assert.match(renderer, /omitted/);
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
  assert.ok(renderer.includes("ROOT+'/test/'+profileId+'/'+passageId"));
  assert.match(renderer, /new URLSearchParams\(\{profileId:String\(profileId\)\}\)/);
  assert.match(renderer, /backQuery\.set\("passageId",String\(passageId\)\)/);
  assert.ok(renderer.includes("ROOT+'/passages?'+backQuery.toString()"));
  assert.match(renderer, /Original and typed passage/);
});
test('spacing diagnostics render actual tabs, carriage returns and line feeds visibly', async () => {
  const source = await read('frontend/app/test.js');
  const helper = source.slice(source.indexOf('function renderSpacingDetail'), source.indexOf('export function renderResultPage'));
  assert.ok(helper.includes(String.raw`replace(/\t/g,"⇥")`));
  assert.ok(helper.includes(String.raw`replace(/\r/g,"␍")`));
  assert.ok(helper.includes(String.raw`replace(/\n/g,"↵")`));
});
test('server result payload preserves AHC deduction, speed and marks qualification metadata', async () => {
  const api = await read('src/index.js');
  assert.match(api, /deduction_per_error: score\.deductionPerError/);
  assert.match(api, /total_deduction: score\.errorCheckingPerformed === false \? null : score\.totalDeduction/);
  assert.match(api, /error_allowance_percentage: score\.errorAllowancePercentage/);
  assert.match(api, /minimumNetKeystrokesPerHour: score\.minimumNetKeystrokesPerHour/);
  assert.match(api, /minimumAccuracy: score\.minimumAccuracy/);
  assert.match(api, /fullPassageCompleted: score\.fullPassageCompleted/);
  assert.match(api, /full_mistakes: score\.errorCheckingPerformed === false \? null : score\.fullMistakes/);
  assert.match(api, /omitted_words: score\.errorCheckingPerformed === false \? null : score\.omittedWords/);
  assert.match(api, /half_mistakes: score\.errorCheckingPerformed === false \? null : score\.halfMistakes/);
  assert.match(api, /total_mistakes: score\.errorCheckingPerformed === false \? null : score\.totalMistakes/);
});


test('saved result history remains renderable when the exam catalogue request fails', async () => {
  const source = await read('src/components/results.js');
  assert.match(source, /const allResults=await fetchAllResults\(resultsUrl\.pathname\+resultsUrl\.search\)/);
  assert.match(source, /try\{\s*const examData=await api\('\/api\/exams'\)/);
  assert.match(source, /catch\{\s*\/\/ Saved results include exam_name; the catalogue is only a fallback for legacy records\./);
  const resultsLoaded = source.indexOf('const allResults=await fetchAllResults(resultsUrl.pathname+resultsUrl.search)');
  const catalogueRequested = source.indexOf("const examData=await api('/api/exams')");
  assert.ok(resultsLoaded >= 0 && catalogueRequested > resultsLoaded, 'saved result history must load before the optional exam catalogue');
  assert.match(source, /catch\{\s*\/\/ Saved results include exam_name; the catalogue is only a fallback for legacy records\./);
  assert.match(source, /const examName=row\.exam_name\|\|names\.get\(String\(row\.examination_code\|\|''\)\.toUpperCase\(\)\)\|\|String\(row\.examination_code\|\|'Unknown'\)/);
});

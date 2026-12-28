import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('active typing suppresses live counters and correctness highlighting for every exam profile', async () => {
  const engine = await read('src/components/typing-test-engine.js');
  const html = await read('test.html');
  const start = engine.indexOf("if(state.status!=='finished')");
  const end = engine.indexOf('const states=liveWordAligner', start);
  const activeBranch = engine.slice(start, end);
  assert.match(activeBranch, /remove\('correct','error','partial','extra','typing-error'\)/);
  assert.match(activeBranch, /elements\.liveWordStatus\)elements\.liveWordStatus\.hidden=true/);
  assert.match(activeBranch, /return;/);
  assert.match(html, /id="typing-live-status" data-errors="0" hidden/);
  assert.doesNotMatch(html, /id="typing-live-status"[^>]*>0 correct/);
});

test('result-time word error treatment is available after active-test feedback is suppressed', async () => {
  const engine = await read('src/components/typing-test-engine.js');
  assert.match(engine, /if\(state\.status!=='finished'\)[\s\S]*?elements\.liveWordStatus\)elements\.liveWordStatus\.hidden=true[\s\S]*?return;/);
  assert.match(engine, /Live-feedback restrictions end with the attempt/);
  assert.match(engine, /if\(elements\.liveWordStatus\)elements\.liveWordStatus\.hidden=false/);
  assert.match(engine, /const states=liveWordAligner\?\.getWordStates/);
});
test('AHC result reports display the actual per-word marks deduction and do not mislabel unattempted words', async () => {
  const renderer = await read('src/components/typing-analysis-view.js');
  const engine = await read('src/components/typing-test-engine.js');
  const api = await read('src/index.js');
  assert.match(renderer, /ahc_word_deduction_v1/);
  assert.match(renderer, /Deduction per error/);
  assert.match(renderer, /Total deduction/);
  assert.match(renderer, /Minimum qualifying marks/);
  assert.match(renderer, /Marks requirement/);
  assert.match(renderer, /Speed requirement/);
  assert.match(renderer, /Minimum required keystrokes/);
  assert.match(renderer, /Error allowance/);
  assert.match(renderer, /Errors within allowance/);
  assert.match(renderer, /Penalty applied/);
  assert.match(renderer, /Minimum net keystrokes\/hour/);
  assert.match(renderer, /Minimum accuracy/);
  assert.match(renderer, /Accuracy requirement/);
  assert.match(renderer, /Full passage completed/);
  assert.match(renderer, /Scoring method/);
  assert.match(renderer, /Full mistakes/);
  assert.match(renderer, /Half mistakes/);
  assert.match(renderer, /Weighted mistakes/);
  assert.match(renderer, /counted as omitted-word deductions/);
  assert.match(renderer, /Extra words/);
  assert.match(engine, /deductionPerError:result\.deductionPerError/);
  assert.match(engine, /totalDeduction:result\.totalDeduction/);
  assert.match(api, /deduction_per_error: score\.deductionPerError \?\? null/);
  assert.match(api, /total_deduction: score\.errorCheckingPerformed === false \? null : score\.totalDeduction \?\? null/);
  assert.match(api, /error_allowance_percentage: score\.errorAllowancePercentage/);
  assert.match(api, /penalty_words: score\.errorCheckingPerformed === false \? null : score\.penaltyWords \?\? null/);
  assert.match(api, /minimumNetKeystrokesPerHour: score\.minimumNetKeystrokesPerHour/);
  assert.match(api, /minimumAccuracy: score\.minimumAccuracy/);
  assert.match(api, /fullPassageCompleted: score\.fullPassageCompleted/);
  assert.match(api, /fullMistakes: score\.fullMistakes/);
  assert.match(api, /halfMistakes: score\.halfMistakes/);
  assert.match(api, /totalMistakes: score\.totalMistakes/);
});

test('final simulator metrics are reconciled to the server-authoritative score before display', async () => {
  const engine = await read('src/components/typing-test-engine.js');
  assert.match(engine, /const completed=await api\('\/api\/practice\/sessions\/'\+state\.sessionId/);
  assert.match(engine, /state\.authoritativeScore=completed\?\.score\|\|null/);
  assert.match(engine, /if\(state\.authoritativeScore\)renderFinishedResult\(state\.authoritativeScore/);
  assert.match(engine, /typedKeystrokes:countKeystrokes\(scoringTranscript\)/);
  assert.doesNotMatch(engine, /minimumNetWPM:result\.minimumNetWPM\?\?null,deductionPerError:testConfig\.delhiPoliceHcm/);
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


test('active typing hides all performance metrics until the final result is ready', async () => {
  const engine = await read('src/components/typing-test-engine.js');
  const html = await read('test.html');
  assert.match(html, /id="test-stats"[^>]*hidden/);
  assert.match(engine, /testStats:\$\('test-stats'\)/);
  assert.match(engine, /function applyTypingMode\(\)[\s\S]*?elements\.testStats\)elements\.testStats\.hidden=true/);
  assert.match(engine, /if\(state\.status!=='finished'\)return;[\s\S]*?elements\.testStats\)elements\.testStats\.hidden=false/);
  assert.match(html, /#test-stats\[hidden\]\s*\{\s*display:none !important;\s*\}/);
  assert.match(html, /#test-stats:not\(\[hidden\]\)\s*\{\s*display:flex !important;\s*\}/);
  assert.match(html, /\.test-layout\[data-display-mode\] #test-stats:not\(\[hidden\]\)\s*\{\s*display:flex !important;\s*\}/);
  assert.match(html, /Gross WPM/);
  assert.match(engine, /final-net-wpm/);
});

test('active typing suppresses live errors but retains the current-word cursor', async () => {
  const engine = await read('src/components/typing-test-engine.js');
  const start = engine.indexOf("if(state.status!=='finished')");
  const end = engine.indexOf('const states=liveWordAligner', start);
  const activeBranch = engine.slice(start, end);
  assert.match(activeBranch, /remove\('correct','error','partial','extra','typing-error'\)/);
  assert.match(activeBranch, /elements\.liveWordStatus\)elements\.liveWordStatus\.hidden=true/);
  assert.match(activeBranch, /getCurrentExpectedIndex/);
  assert.match(activeBranch, /classList\.add\('current','current-word'\)/);
  assert.match(activeBranch, /scrollIntoView/);
  assert.doesNotMatch(activeBranch, /classList\.add\('correct'|classList\.add\('error'/);
  assert.match(engine, /Never expose live correctness or error feedback during an active attempt/);
});


test('final transcript comparison still renders word-level errors for profiles that suppress live feedback', async () => {
  const engine = await read('src/components/typing-test-engine.js');
  const start = engine.indexOf('function updatePassageWordStates');
  const end = engine.indexOf('function updateStats', start);
  assert.ok(start >= 0 && end > start, 'word-state renderer and stats renderer must remain distinct');
  const renderer = engine.slice(start, end);
  assert.match(renderer, /if\(state\.status!=='finished'\)[\s\S]*?return;[\s\S]*?const states=liveWordAligner/);
  assert.doesNotMatch(renderer, /showErrorsLive|wordHighlightingEnabled/);
  assert.match(renderer, /entry\.status==='correct'\?'correct':entry\.status==='partial'\?'partial':'error'/);
});


test('profiles that hide live errors still reveal the final submitted error count', async () => {
  const engine = await read('src/components/typing-test-engine.js');
  const updateStart = engine.indexOf('function updateStats');
  const updateEnd = engine.indexOf('async function startTimer', updateStart);
  const update = engine.slice(updateStart, updateEnd);
  assert.doesNotMatch(engine, /elements\.errors\.closest\('\.stat-item'\)[\s\S]*?hidden=true/);
  assert.match(update, /state\.status!=='finished'\)return;[\s\S]*?elements\.errors\.textContent=insufficientAttempt\?'Not checked':String\(result\.errorCount\)/);
});


test('AIIMS insufficient attempts suppress error counts and show Not Evaluated in the result report', async () => {
  const renderer = await read('src/components/typing-analysis-view.js');
  const engine = await read('src/components/typing-test-engine.js');
  const server = await read('src/index.js');
  const page = await read('test.html');
  assert.match(renderer, /errorCheckingPerformed = inputMetrics\.errorCheckingPerformed !== false/);
  assert.match(renderer, /Total scoring errors', errorCheckingPerformed \? \(errors === undefined \? '—' : formatCount\(errors\)\) : 'Not checked'/);
  assert.match(renderer, /Actual speed', netWpm === undefined \|\| netWpm === null \? 'Not evaluated'/);
  assert.match(renderer, /No error checking is performed because the minimum gross input was not reached/);
  assert.match(renderer, /scoringStrategy === 'aiims_cre_typing_v1'[\s\S]*\['spelling', 'transposition'\]/);
  assert.match(renderer, /scoringStrategy === 'aiims_cre_typing_v1' \? \(inputMetrics\.totalMistakes/);
  assert.match(engine, /elements\.netWpm\.textContent=insufficientAttempt\?'Not evaluated'/);
  assert.match(engine, /elements\.errors\.textContent=insufficientAttempt\?'Not checked'/);
  assert.match(engine, /key==='errorChecking'\?'Error checking'/);
  assert.match(engine, /Not performed — insufficient gross input/);
  assert.match(server, /score\.errorCheckingPerformed === false \? null : score\.errorCount/);
  assert.match(server, /score\.attemptStatus === 'insufficient-attempt' \? 'Insufficient Attempt'/);
  assert.match(page, /typing-test-engine\.js\?v=tsz-simulator-20261228-ssc-stroke-audit-r16/);
});

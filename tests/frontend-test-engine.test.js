import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { hasReachedRetypeBoundary, countCompletedWords, isBlockedPasteInputType, isBlockedEditingInputType, resultErrorLabel, isResultErrorCheckingPerformed, shouldWarnBeforeUnload, parseServerStartTime } from '../frontend/app/test.js';

test('retype completion alignment is deferred until the final reference word is reached', () => {
  assert.equal(hasReachedRetypeBoundary('one two three', 4, 'four'), false);
  assert.equal(hasReachedRetypeBoundary('one two three fou', 4, 'four'), false);
  assert.equal(hasReachedRetypeBoundary('one two three four', 4, 'four'), true);
  assert.equal(hasReachedRetypeBoundary('one two three incorrect ', 4, 'four'), true);
  assert.equal(hasReachedRetypeBoundary('one two three incorrect', 4, 'four'), false);
});

test('paste and drop insertion types are explicitly blocked by profile policy', () => {
  assert.equal(isBlockedPasteInputType('insertFromPaste'), true);
  assert.equal(isBlockedPasteInputType('insertFromDrop'), true);
  assert.equal(isBlockedPasteInputType('insertFromYank'), true);
  assert.equal(isBlockedPasteInputType('insertText'), false);
  assert.equal(isBlockedPasteInputType('insertCompositionText'), false);
});


test('canonical result report preserves profile-promoted full mistake classifications', () => {
  assert.equal(resultErrorLabel({ status: 'wrong', errorType: 'spelling' }), 'SPELLING ERROR · FULL');
  assert.equal(resultErrorLabel({ status: 'wrong', errorType: 'transposition' }), 'WORD TRANSPOSITION · FULL');
  assert.equal(resultErrorLabel({ status: 'partial', errorType: 'spelling' }), 'SPELLING ERROR · HALF');
  assert.equal(resultErrorLabel({ status: 'partial', errorType: 'transposition' }), 'WORD TRANSPOSITION · HALF');
  assert.equal(resultErrorLabel({ status: 'wrong', errorType: 'substitution' }), 'WRONG WORD · FULL');
});


test('canonical typing hot path caches reference nodes instead of sweeping the DOM on every key', async () => {
  const source = await readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8');
  assert.match(source, /let referenceWordNodes=Array\.from\(document\.querySelectorAll\("#reference-text \.reference-word"\)\)/);
  assert.match(source, /activeReferenceNode\?\.classList\.remove\("is-current"\)/);
  assert.doesNotMatch(source, /document\.querySelectorAll\("\.reference-word\.is-current"\)/);
});


test('canonical result report treats SQLite 0 and boolean false as disabled error checking', () => {
  assert.equal(isResultErrorCheckingPerformed({}, {}), true);
  assert.equal(isResultErrorCheckingPerformed({ errorCheckingPerformed: false }, {}), false);
  assert.equal(isResultErrorCheckingPerformed({ errorCheckingPerformed: 0 }, {}), false);
  assert.equal(isResultErrorCheckingPerformed({}, { error_checking_performed: 0 }), false);
  assert.equal(isResultErrorCheckingPerformed({}, { error_checking_performed: 1 }), true);
  assert.equal(isResultErrorCheckingPerformed({ errorCheckingPerformed: true }, { error_checking_performed: false }), false);
});


test('active, saving and result-recovery attempts warn before accidental navigation', () => {
  assert.equal(shouldWarnBeforeUnload({ status: 'running' }), true);
  assert.equal(shouldWarnBeforeUnload({ status: 'saving' }), true);
  assert.equal(shouldWarnBeforeUnload({ status: 'awaiting-result' }), true);
  assert.equal(shouldWarnBeforeUnload({ status: 'completed' }), false);
  assert.equal(shouldWarnBeforeUnload({ status: 'ready' }), false);
  assert.equal(shouldWarnBeforeUnload({ status: 'idle', sessionId: 41 }), true);
  assert.equal(shouldWarnBeforeUnload({ status: 'idle', sessionId: null }), false);
});

test('canonical test route resumes its server-clock timer after back-forward cache restoration', async () => {
  const source = await readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8');
  assert.match(source, /addEventListener\("pageshow",resumeTimerAfterPageShow\)/);
  assert.match(source, /event\.persisted&&state\.status==="running"/);
  assert.match(source, /addEventListener\("beforeunload",protectActiveAttempt\)/);
});


test('successful server timer retry restores the canonical test session to running state', async () => {
  const source = await readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8');
  assert.match(source, /if\(state\.status==="idle"\)state\.status="running"/);
});


test('canonical paper-to-screen route uses the shared one-page A4 PDF renderer', async () => {
  const source = await readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8');
  assert.match(source, /downloadPassageA4Pdf\(passage/);
  assert.match(source, /Download single-page A4 PDF/);
  assert.match(source, /passage-pdf\.js\?v=tsz-pdf-/);
  assert.doesNotMatch(source, /window\.print\(\)/);
});


test('canonical app entry busts cached test module after engine changes', async () => {
  const source = await readFile(new URL('../frontend/app/main.js', import.meta.url), 'utf8');
  const html = await readFile(new URL('../frontend/index.html', import.meta.url), 'utf8');
  assert.match(source, /import\("\.\/test\.js\?v=typing-engine-20261231-r\d+"\)/);
  assert.match(html, /main\.js\?v=typing-engine-20261231-r\d+/);
});


test('canonical active-word tracking advances only after a completed word separator', () => {
  assert.equal(countCompletedWords('The'), 0);
  assert.equal(countCompletedWords('The quick'), 1);
  assert.equal(countCompletedWords('The quick '), 2);
  assert.equal(countCompletedWords('The  quick'), 1);
  assert.equal(countCompletedWords('The quick brown '), 3);
});

test('canonical screen-mode countdown starts with the session while paper mode starts on first input', async () => {
  const source = await readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8');
  const begin = source.slice(source.indexOf('async function begin'), source.indexOf('async function sessionWasCompleted'));
  assert.doesNotMatch(begin, /await startServerTimer\(\)/); assert.match(begin, /Session prepared\. The countdown starts with your first character\./);
  assert.match(source, /if\(!state\.startAt\)\{try\{await startServerTimer\(\)/);
  assert.match(source, /state\.timer=setInterval\(updateTimer,1000\)/);
});


test('canonical result report separates unattempted passage tail from word-level errors', async () => {
  const source = await readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8');
  assert.match(source, /Words not attempted/);
  assert.match(source, /reference words were not reached before submission/);
  assert.match(source, /No word-level differences were identified in the saved transcript/);
});


test('canonical timer calibrates client clock against server current time, not the start timestamp', async () => {
  const source = await readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8');
  const api = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(source, /parseServerStartTime\(started\.session\?\.server_now\)/);
  assert.match(source, /state\.serverClockOffset=serverNow-Date\.now\(\)/);
  assert.ok(api.includes("AS server_now FROM practice_sessions WHERE id = ? AND student_id = ?") && api.includes("typing_started_at"));
});

test('canonical timer accepts valid UTC/offset server timestamps and rejects missing timestamps', () => {
  assert.equal(parseServerStartTime('2026-12-08 10:00:00'), Date.parse('2026-12-08T10:00:00Z'));
  assert.equal(parseServerStartTime('2026-12-08T10:00:00Z'), Date.parse('2026-12-08T10:00:00Z'));
  assert.equal(parseServerStartTime('2026-12-08T15:30:00+05:30'), Date.parse('2026-12-08T15:30:00+05:30'));
  assert.equal(parseServerStartTime(''), null);
  assert.equal(parseServerStartTime('invalid'), null);
});


test('highlighted reference cursor advances only after a completed word separator', () => {
  assert.equal(countCompletedWords(''), 0);
  assert.equal(countCompletedWords('one'), 0);
  assert.equal(countCompletedWords('one '), 1);
  assert.equal(countCompletedWords('one two'), 1);
  assert.equal(countCompletedWords('one two '), 2);
});


test('profile editing policy blocks cut, forward-delete, drag-delete and undo bypasses', () => {
  const locked = { pasteDisabled: true, backspaceAllowed: false, deleteAllowed: false, ctrlAllowed: false };
  for (const type of ['insertFromPaste', 'insertFromDrop', 'insertFromYank', 'deleteContentBackward', 'deleteContentForward', 'deleteByCut', 'deleteByDrag', 'historyUndo', 'historyRedo']) {
    assert.equal(isBlockedEditingInputType(type, locked), true, type);
  }
  assert.equal(isBlockedEditingInputType('deleteContentBackward', { backspaceAllowed: true, deleteAllowed: true }), false);
  assert.equal(isBlockedEditingInputType('deleteContentForward', { backspaceAllowed: true, deleteAllowed: true }), false);
  assert.equal(isBlockedEditingInputType('insertText', locked), false);
});


test('canonical input blocks context-menu copy and cut when profile rules require', async () => {
  const source = await readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8');
  assert.match(source, /addEventListener\("copy",event=>\{if\(pasteDisabled\)event\.preventDefault\(\);\}\)/);
  assert.match(source, /addEventListener\("cut",event=>\{if\(pasteDisabled\|\|!deleteAllowed\)event\.preventDefault\(\);\}\)/);
});


test('canonical saved result rows use the shared profile-aware diagnostic normalizer', async () => {
  const source = await readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8');
  assert.match(source, /normalizeDiagnosticRows\(Array\.isArray\(analysis\.rows\)\?analysis\.rows:\[\],scoringStrategy\)/);
  assert.match(source, /typing-analysis-view\.js\?v=tsz-results-20261231-authoritative-errors-r16/);
});


test('canonical result retake link preserves the saved display presentation mode', async () => {
  const source = await readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8');
  assert.match(source, /savedInputMetrics=parseObject\(payload\.inputMetrics\?\?result\.input_metrics\?\?\{\}\)/);
  assert.match(source, /retakeQuery\.set\("displayMode",savedDisplayMode\)/);
  assert.match(source, /retakeQuery\.toString\(\)/);
});


test('canonical result back link returns to the same exam passage section', async () => {
  const source = await readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8');
  assert.match(source, /backQuery\.set\("passageId",String\(passageId\)\)/);
  assert.match(source, /Back to passage library/);
});


test('result history imports the same versioned result renderer as the live test route', async () => {
  const results = await readFile(new URL('../frontend/app/results.js', import.meta.url), 'utf8');
  const main = await readFile(new URL('../frontend/app/main.js', import.meta.url), 'utf8');
  assert.match(results, /from "\.\/test\.js\?v=typing-engine-20261231-r13"/);
  assert.match(main, /import\("\.\/results\.js\?v=typing-engine-results-20261231-r1"\)/);
});

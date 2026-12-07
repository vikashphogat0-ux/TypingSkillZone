import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [libraryPage, libraryController, testPage, testEngine, pdfGenerator, studentStyles] = await Promise.all([
  readFile(new URL('../passages.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/passages.js', import.meta.url), 'utf8'),
  readFile(new URL('../test.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/passage-pdf.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles/student-pages.css', import.meta.url), 'utf8')
]);

test('each published passage offers timed exam, free practice and a separate A4 PDF download', () => {
  assert.match(libraryController, /Start timed test/);
  assert.match(libraryController, /Free practice/);
  assert.match(libraryController, /Download A4 PDF/);
  assert.match(libraryController, /\/api\/practice\/passages\//);
  assert.match(libraryController, /downloadPassageA4Pdf/);
  assert.match(libraryController, /mode=exam/);
  assert.match(libraryController, /mode=practice/);
  assert.match(studentStyles, /passage-card-actions/);
});

test('the typing launch dialog exposes both exam and free practice choices', () => {
  assert.match(testPage, /name="typing-mode" value="exam"/);
  assert.match(testPage, /name="typing-mode" value="practice"/);
  assert.match(testPage, /id="finish-practice-btn"/);
  assert.match(testPage, /id="timer-label"/);
  assert.match(testEngine, /applyTypingMode/);
  assert.match(testEngine, /No time limit/);
  assert.match(testEngine, /Elapsed time/);
});

test('Escape cannot pause a new typing session before its first keystroke', () => {
  assert.match(testEngine, /function pauseTest\(\)\{\s*if\(state\.status!=='running'\|\|!state\.startTime\)return;/);
  assert.match(testEngine, /state\.status==='running'&&state\.startTime\)pauseTest/);
  assert.match(testEngine, /timer starts with your first character/i);
});

test('free practice counts upward and can be ended manually without the exam duration cap', () => {
  assert.match(testEngine, /if\(mode==='practice'\)\{\s*elements\.timerValue\.textContent=formatTime\(state\.elapsedTime\)/);
  assert.match(testEngine, /if\(elements\.finishPractice\)elements\.finishPractice\.addEventListener/);
  assert.match(testEngine, /if\(mode!=='practice'\)state\.elapsedTime=Math\.min\(testConfig\.duration,state\.elapsedTime\)/);
});

test('passage PDF generator writes one A4 page and downloads a PDF file', () => {
  assert.match(pdfGenerator, /A4_WIDTH = 2480/);
  assert.match(pdfGenerator, /A4_HEIGHT = 3508/);
  assert.match(pdfGenerator, /\/Count 1/);
  assert.match(pdfGenerator, /\/MediaBox \[0 0 595\.28 841\.89\]/);
  assert.match(pdfGenerator, /application\/pdf/);
  assert.match(pdfGenerator, /downloadPassageA4Pdf/);
  assert.match(pdfGenerator, /\.pdf/);
});

test('the student passage library still loads its existing authenticated application shell', () => {
  assert.match(libraryPage, /student-shell\.js/);
  assert.match(libraryPage, /src\/components\/passages\.js/);
});


test('all typing test dialogs are hidden in the initial HTML and only opened by the engine', () => {
  for (const id of ['start-modal-overlay', 'end-modal-overlay', 'pause-overlay']) {
    assert.match(testPage, new RegExp('id="' + id + '" hidden'));
  }
  assert.match(testPage, /\.modal-overlay\[hidden\],[\s\S]*?\.pause-overlay\[hidden\],[\s\S]*?\.modal-overlay\[aria-hidden="true"\],[\s\S]*?\.pause-overlay\[aria-hidden="true"\]\s*\{\s*display:none !important;/);
  assert.match(testEngine, /function showStartModal\(\)\{elements\.startModalOverlay\.hidden=false/);
  assert.match(testEngine, /function showEndModal\(result\)\{\s*elements\.endModalOverlay\.hidden=false/);
  assert.match(testEngine, /function pauseTest\(\)\{[\s\S]*?elements\.pauseOverlay\.hidden=false/);
});


test('aria-hidden keeps all inactive dialogs closed if boolean hidden attributes are stripped', () => {
  assert.match(testPage, /\.modal-overlay\[aria-hidden="true"\][\s\S]*?\.pause-overlay\[aria-hidden="true"\]\s*\{\s*display:none !important;/);
  for (const id of ['start-modal-overlay', 'end-modal-overlay', 'pause-overlay']) {
    assert.match(testPage, new RegExp('id="' + id + '" hidden aria-hidden="true"'));
  }
});

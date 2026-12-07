import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [libraryPage, libraryController, testPage, testEngine, pdfGenerator, studentStyles, analysisView, resultsPage, resultsController, indexSource, migration, serviceWorkerSource, analyticsPage, analyticsController, mockController, siteSystem] = await Promise.all([
  readFile(new URL('../passages.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/passages.js', import.meta.url), 'utf8'),
  readFile(new URL('../test.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/passage-pdf.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles/student-pages.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/typing-analysis-view.js', import.meta.url), 'utf8'),
  readFile(new URL('../results.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/results.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/index.js', import.meta.url), 'utf8'),
  readFile(new URL('../migrations/0008_typing_analysis.sql', import.meta.url), 'utf8'),
  readFile(new URL('../service-worker.js', import.meta.url), 'utf8'),
  readFile(new URL('../analytics.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/analytics.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/mock-exams.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles/site-system.css', import.meta.url), 'utf8')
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


test('typing launch offers three distinct exam interface modes', () => {
  for (const mode of ['screen-to-screen', 'highlighted', 'paper-to-screen']) {
    assert.match(testPage, new RegExp('name="display-mode" value="' + mode + '"'));
  }
  assert.match(testPage, /id="download-paper-reference"/);
  assert.match(testPage, /id="paper-to-screen-notice"/);
  assert.match(testEngine, /function applyDisplayMode/);
  assert.match(testEngine, /elements\.layout\.dataset\.displayMode=displayMode/);
  assert.match(testEngine, /downloadPassageA4Pdf/);
});

test('live progress updates during typing while performance metrics remain hidden until submission', () => {
  assert.match(testPage, /#test-stats,\s*\.progress-bar-container\s*\{\s*display:none !important;/);
  const updateStatsBody = testEngine.match(/function updateStats\(\)\{([\s\S]*?)\n\}/)?.[1] || '';
  assert.match(updateStatsBody, /elements\.progressFill\.style\.width=progress\+'%'/);
  assert.match(updateStatsBody, /elements\.progressText\.textContent=Math\.round\(progress\)\+'% complete'/);
  assert.match(updateStatsBody, /if\(state\.status!=='finished'\)return;/);
  assert.ok(updateStatsBody.indexOf('progressFill') < updateStatsBody.indexOf("if(state.status!=='finished')return;"));
  assert.match(testEngine, /function renderTyped\(\)[\s\S]*?span\.className='typed-char';\s*span\.textContent=char/);
});

test('completed attempt records a linked session and detailed keyboard metrics', () => {
  assert.match(testEngine, /inputMetrics:\{\.\.\.state\.inputMetrics,displayMode,attemptMode:mode\}/);
  assert.match(testEngine, /sessionId:state\.sessionId/);
  assert.match(testEngine, /renderTypingAnalysis\(\$\('result-analysis'\)/);
  assert.match(testEngine, /backspacePresses\+\+|backspacePresses\+=1/);
  assert.match(testEngine, /tabPresses\+\+|tabPresses\+=1/);
});

test('historical result page exposes authenticated reference-versus-typed analysis', () => {
  assert.match(resultsPage, /result-analysis-modal/);
  assert.match(resultsPage, /result-history-analysis/);
  assert.match(resultsController, /\/api\/results\/.*\/analysis/);
  assert.match(resultsController, /renderTypingAnalysis/);
  assert.match(analysisView, /REFERENCE PASSAGE/);
  assert.match(analysisView, /TYPED CONTENT/);
  assert.match(analysisView, /Substituted characters/);
  assert.match(analysisView, /Omitted words/);
  assert.match(analysisView, /Spacing errors/);
});

test('result details are scoped to the current student and the exact completed practice session', () => {
  assert.match(indexSource, /app\.get\('\/api\/results\/:resultId\/analysis'/);
  assert.match(indexSource, /WHERE r\.id = \? AND r\.student_id = \?/);
  assert.match(indexSource, /WHERE id = \? AND student_id = \? AND exam_profile_id = \? AND passage_id = \? AND status = 'completed'/);
});

test('simulator timing and display selections survive the route-to-static-page handoff', () => {
  assert.match(indexSource, /const query = Object\.fromEntries\(url\.searchParams\.entries\(\)\)/);
  assert.match(indexSource, /serveStaticPage\(c, '\/test\.html', \{ \.\.\.query, profileId, passageId \}\)/);
  assert.match(libraryController, /mode=exam/);
  assert.match(libraryController, /mode=practice/);
  assert.match(mockController, /mode=mock/);
  assert.match(testPage, /name="display-mode" value="screen-to-screen"/);
  assert.match(testPage, /name="display-mode" value="highlighted"/);
  assert.match(testPage, /name="display-mode" value="paper-to-screen"/);
});

test('student analytics aggregates saved transcript error categories without changing exam scoring', () => {
  assert.match(analyticsPage, /Typing error analysis/);
  assert.match(analyticsPage, /id="error-analysis-grid"/);
  assert.match(analyticsController, /api\('\/api\/results\/'\+encodeURIComponent\(result\.id\)\+'\/analysis'\)/);
  for (const category of ['fullMistakes','halfMistakes','substitutions','omissions','extraWords','capitalizationErrors','punctuationErrors','spacingErrors']) {
    assert.match(analyticsController, new RegExp(category));
  }
  assert.match(analyticsController, /Promise\.allSettled/);
  assert.match(analyticsController, /configured rules/);
});


test('typing mode modal fits short laptop viewports and keeps its Start action reachable', () => {
  assert.match(testPage, /id="simulator-layout-and-input-fixes"/);
  assert.match(testPage, /\.modal\.modal-lg\s*\{[\s\S]*?max-height:calc\(100dvh - 32px\)/);
  assert.match(testPage, /\.modal\.modal-lg > \.modal-body\s*\{[\s\S]*?min-height:0[\s\S]*?overflow-y:auto/);
  assert.match(testPage, /\.modal\.modal-lg > \.modal-footer\s*\{[\s\S]*?flex:0 0 auto/);
  assert.match(testPage, /max-height:760px/);
  assert.match(testPage, /id="confirm-start"/);
});

test('Finish Practice is actually hidden outside free practice and submits a running practice attempt', () => {
  assert.match(testPage, /#finish-practice-btn\[hidden\]\s*\{\s*display:none !important;/);
  assert.match(testEngine, /elements\.finishPractice\.hidden=!practice/);
  assert.match(testEngine, /Finish Practice is available only in Free Practice mode/);
  assert.match(testEngine, /if\(!\['running','paused'\]\.includes\(state\.status\)\)/);
  assert.match(testEngine, /finishTest\(\);[\s\S]*?elements\.cancelStart/);
});

test('all visual modes show the correct live label and consistent word position', () => {
  assert.match(testPage, /id="passage-display-mode-badge"/);
  assert.match(testPage, /id="word-progress"/);
  assert.match(testEngine, /SCREEN TO SCREEN/);
  assert.match(testEngine, /HIGHLIGHTED MODE/);
  assert.match(testEngine, /PAPER TO SCREEN/);
  assert.match(testEngine, /createLiveWordAligner/);
  assert.match(testEngine, /function activeReferenceWordRange\(\)[\s\S]*?lastMappedExpectedIndex/);
  assert.doesNotMatch(testEngine, /match\(\/\\s\+\/gu\)\)\?\.length/);
});

test('typing input preserves caret and scrolls the active text into view', () => {
  assert.match(testEngine, /input\.setSelectionRange\(start,end\)/);
  assert.match(testEngine, /input\.scrollTop=input\.scrollHeight/);
  assert.match(testEngine, /elements\.typedDisplay\.scrollTop=input\.scrollTop/);
  assert.match(testEngine, /scrollIntoView\(\{block:'nearest',behavior:'auto'\}\)/);
});

test('saved analysis identifies specific word errors and whitespace mapping', () => {
  for (const label of ['OMITTED WORD','EXTRA WORD','CAPITALIZATION','PUNCTUATION','SPELLING MISMATCH']) {
    assert.match(analysisView, new RegExp(label));
  }
  assert.match(analysisView, /Expected: /);
  assert.match(analysisView, /Typed: /);
  assert.match(analysisView, /displayMode/);
  assert.match(siteSystem, /\.analysis-error-tag/);
  assert.match(siteSystem, /\.analysis-spacing-detail/);
});

test('typing analysis data migration is additive and preserves historic results', () => {
  assert.match(migration, /ALTER TABLE practice_sessions ADD COLUMN input_metrics TEXT/);
  assert.match(migration, /ALTER TABLE results ADD COLUMN practice_session_id/);
  assert.doesNotMatch(migration, /\b(DROP|TRUNCATE|DELETE)\b/i);
});


test('the three visual interfaces appear first in the launch dialog and use one ES-module engine loader', () => {
  const modePosition = testPage.indexOf('id="display-mode-heading"');
  const configPosition = testPage.indexOf('class="test-config-summary"');
  assert.ok(modePosition > 0 && configPosition > 0 && modePosition < configPosition);
  const engineScripts = testPage.match(/<script[^>]+src="\/src\/components\/typing-test-engine\.js(?:\?[^"]*)?"[^>]*>/g) || [];
  assert.equal(engineScripts.length, 1);
  assert.match(engineScripts[0], /type="module"/);
  assert.doesNotMatch(engineScripts[0], /\bdefer\b/);
  assert.match(testPage, /Choose Your Typing Interface/);
  assert.match(testPage, /Choose test timing/);
  assert.match(testPage, /:has\(input:checked\)/);
});

test('changing the visual mode updates the active panel visibility and selected-mode start action', () => {
  assert.match(testEngine, /elements\.passageArea\.hidden=paperMode/);
  assert.match(testEngine, /elements\.paperNotice\.hidden=!paperMode/);
  assert.match(testEngine, /elements\.layout\.dataset\.displayMode=displayMode/);
  assert.match(testEngine, /Start '\+\(\{ 'screen-to-screen':'Screen-to-Screen','highlighted':'Highlighted','paper-to-screen':'Paper-to-Screen' \}/);
});


test('typing test document and engine modules bypass stale service-worker caches', () => {
  assert.match(indexSource, /if \(path === '\/test\.html'\)/);
  assert.match(indexSource, /Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0'/);
  assert.match(testPage, /typing-test-engine\.js\?v=tsz-simulator-20261207-r4/);
  assert.match(testPage, /navigator\.serviceWorker\.getRegistration\('\/'\)[\s\S]*?registration\.update\(\)/);
  assert.match(testEngine, /typing-evaluator\.js\?v=tsz-simulator-20261207-r4/);
  assert.match(serviceWorkerSource, /const CACHE_NAME = 'typing-skill-zone-v3'/);
  const precacheEntries = serviceWorkerSource.match(/const PRECACHE_URLS = \[([\s\S]*?)\];/)?.[1] || '';
  assert.doesNotMatch(precacheEntries, /\/test\.html/);
  assert.match(serviceWorkerSource, /path\.startsWith\('\/test\/'\)/);
});

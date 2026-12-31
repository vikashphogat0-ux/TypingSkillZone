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
const [resultDetailPage, resultDetailController] = await Promise.all([
  readFile(new URL('../result-detail.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/result-detail.js', import.meta.url), 'utf8')
]);

test('each published passage offers a timed test and a separate A4 PDF download only', () => {
  assert.match(libraryController, /Start timed test/);
  assert.doesNotMatch(libraryController, /Free practice|mode=practice/);
  assert.match(libraryController, /Download A4 PDF/);
  assert.match(libraryController, /\/api\/practice\/passages\//);
  assert.match(libraryController, /downloadPassageA4Pdf/);
  assert.match(libraryController, /mode=exam/);
  assert.match(studentStyles, /passage-card-actions/);
});

test('typing launch screen uses timed-test mode without a free-practice selector', () => {
  assert.match(testPage, /Timed test/);
  assert.doesNotMatch(testPage, /name="typing-mode"|Free practice/);
  assert.match(testPage, /id="submit-test-btn"/);
  assert.match(testPage, /id="typing-live-status"/);
  assert.match(testPage, /id="timer-label"/);
  assert.match(testEngine, /let mode=requestedMock\?'mock':'exam'/);
  assert.match(testEngine, /Timed exam uses the examination duration/);
});

test('Escape cannot pause a timed attempt and desynchronize the server clock', () => {
  assert.match(testEngine, /Timed tests cannot be paused\. The official timer continues\./);
  assert.doesNotMatch(testEngine, /state\.status==='running'&&state\.startTime\)pauseTest/);
  assert.match(testEngine, /state\.status==='paused'\)resumeTest/);
  assert.match(testEngine, /timer starts with your first character/i);
});

test('all student attempts use a countdown and cannot enter free-practice mode', () => {
  assert.match(testEngine, /const remaining=Math\.max\(0,testConfig\.duration-state\.elapsedTime\)/);
  assert.match(testEngine, /state\.elapsedTime=Math\.min\(testConfig\.duration,state\.elapsedTime\)/);
  assert.match(testEngine, /function requestSubmitTest\(\)/);
  assert.match(testEngine, /elements\.submitTest\.addEventListener\('click',requestSubmitTest\)/);
  assert.doesNotMatch(testEngine, /mode\s*===\s*['"]practice|mode\s*!==\s*['"]practice|Start free practice|Free practice is ready/);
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
  assert.match(testPage, /#test-stats\[hidden\]\s*\{\s*display:none !important;/);
  assert.match(testPage, /\.progress-bar-container\s*\{\s*display:flex !important;/);
  const updateStatsBody = testEngine.match(/function updateStats\(resultOverride\)\{([\s\S]*?)\n\}/)?.[1] || '';
  assert.match(updateStatsBody, /elements\.progressFill\.style\.width=progress\+'%'/);
  assert.match(updateStatsBody, /elements\.progressText\.textContent=Math\.round\(progress\)\+'% complete'/);
  assert.match(updateStatsBody, /if\(state\.status!=='finished'\)return;/);
  assert.ok(updateStatsBody.indexOf('progressFill') < updateStatsBody.indexOf("if(state.status!=='finished')return;"));
  assert.match(testEngine, /function renderTyped\(\)[\s\S]*?if\(input\.value!==state\.typedText\)input\.value=state\.typedText/);
});

test('completed attempt records keyboard metrics and links to its saved report', () => {
  assert.match(testEngine, /inputMetrics:\{textInputEvents:state\.inputMetrics\.textInputEvents,backspacePresses:state\.inputMetrics\.backspacePresses,deletePresses:state\.inputMetrics\.deletePresses,enterPresses:state\.inputMetrics\.enterPresses,tabPresses:state\.inputMetrics\.tabPresses,retypePasses:state\.inputMetrics\.retypePasses,completedPassLengths:state\.completedPasses\.map\(pass=>pass\.length\),displayMode\}/);
  assert.match(testEngine, /sessionId:state\.sessionId/);
  assert.match(testEngine, /renderTypingAnalysis\(\$\('result-analysis'\)/);
  assert.match(testEngine, /savedResultId=Number\(saved\?\.result\?\.id\)/);
  assert.match(testEngine, /reportLink\.href='\/results\/'/);
  assert.match(testPage, /id="view-result-report"/);
  assert.match(testEngine, /backspacePresses\+\+|backspacePresses\+=1/);
  assert.match(testEngine, /tabPresses\+\+|tabPresses\+=1/);
});

test('canonical result history opens the server-evaluated report with the saved transcript', async () => {
  const [results, router, testModule, api] = await Promise.all([
    readFile(new URL('../frontend/app/results.js', import.meta.url), 'utf8'),
    readFile(new URL('../frontend/app/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/index.js', import.meta.url), 'utf8')
  ]);
  assert.match(results, /api\("\/api\/results\?limit=100"\)/);
  assert.match(results, /ROOT \+ ['"]\/results\/['"] \+ positiveId\(result\.id\)/);
  assert.match(results, /renderResultPage\(report/);
  assert.match(router, /route\.match/);
  assert.match(router, /renderResultDetail\(Number\(resultMatch\[1\]\)\)/);
  assert.match(testModule, /export function renderResultPage/);
  assert.match(api, /app\.get\('\/api\/results\/:resultId\/analysis'/);
});



test('result details are scoped to the current student and the exact completed practice session', () => {
  assert.match(indexSource, /app\.get\('\/api\/results\/:resultId\/analysis'/);
  assert.match(indexSource, /WHERE r\.id = \? AND r\.student_id = \?/);
  assert.match(indexSource, /WHERE ps\.id = \? AND ps\.student_id = \? AND ps\.exam_profile_id = \? AND ps\.passage_id = \? AND ps\.passage_number = \? AND ps\.status = 'completed'/);
});

test('timed passage links open the canonical configured test route without a mode-selection detour', async () => {
  const [student, router, testModule, policy, legacy] = await Promise.all([
    readFile(new URL('../frontend/app/student.js', import.meta.url), 'utf8'),
    readFile(new URL('../frontend/app/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/practice-profile-policy.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/legacy-page-redirects.js', import.meta.url), 'utf8')
  ]);
  assert.match(student, /ROOT \+ ['"]\/test\/['"] \+ profileId/);
  assert.match(router, /route\.match/);
  assert.match(router, /renderTest\(Number\(testMatch\[1\]\),Number\(testMatch\[2\]\)\)/);
  assert.match(testModule, /resolvePracticeDisplayMode\(/);
  assert.match(testModule, /const displayMode=resolvePracticeDisplayMode/);
  assert.match(policy, /paper-to-screen/);
  assert.match(legacy, /const displayMode = url\.searchParams\.get\('displayMode'\)/);
});



test('student analytics aggregates saved transcript error categories without changing exam scoring', () => {
  assert.match(analyticsPage, /Typing error analysis/);
  assert.match(analyticsPage, /id="error-analysis-grid"/);
  assert.match(analyticsController, /api\('\/api\/results\/.*encodeURIComponent\(result\.id\).*\/analysis'\)/);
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

test('Submit Test remains available during an active timed or mock attempt', () => {
  assert.match(testPage, /id="submit-test-btn" hidden/);
  assert.match(testEngine, /submitTest:\$\('submit-test-btn'\)/);
  assert.match(testEngine, /elements\.submitTest\.hidden=false/);
  assert.match(testEngine, /elements\.submitTest\.hidden=true/);
  assert.match(testEngine, /elements\.submitTest\.textContent='Submit Test'/);
  assert.match(testEngine, /function requestSubmitTest\(\)/);
  assert.match(testEngine, /if\(!\['running','paused'\]\.includes\(state\.status\)\)return/);
  assert.match(testEngine, /finishTest\(\);/);
});

test('the typing panel exposes live mapping counters and a professional input workspace', () => {
  assert.match(testPage, /id="typed-word-count"/);
  assert.match(testPage, /id="typing-live-status"/);
  assert.match(testPage, /id="input-wrapper"/);
  assert.match(testPage, /typing-workspace-advanced/);
  assert.match(testPage, /\.input-live-readout/);
  assert.match(testPage, /\.submit-test-action/);
});

test('all visual modes show the correct live label and consistent word position', () => {
  assert.match(testPage, /id="passage-display-mode-badge"/);
  assert.match(testPage, /id="word-progress"/);
  assert.match(testEngine, /SCREEN TO SCREEN/);
  assert.match(testEngine, /HIGHLIGHTED MODE/);
  assert.match(testEngine, /PAPER TO SCREEN/);
  assert.match(testEngine, /createLiveWordAligner/);
  assert.match(testEngine, /const referenceCursor=liveWordAligner\?\.getCurrentExpectedIndex\?\.\(\)\?\?liveCompletedWords\.length/);
  assert.match(testEngine, /const activeIndex=referenceCursor<passageWordElements\.length\?referenceCursor:-1/);
  assert.match(testEngine, /const endIndex=entry\.expectedIndexEnd\?\?entry\.expectedIndex/);
  assert.match(testEngine, /let typedTail=hasSeparator\?'':/);
  assert.match(testEngine, /function updatePassageWordStates\(\)/);
  assert.match(testEngine, /entry\.status==='correct'\?'correct':entry\.status==='partial'\?'partial':'error'/);
  assert.doesNotMatch(testEngine, /match\(\/\\s\+\/gu\)\)\?\.length/);
});

test('typing input preserves caret and scrolls the active text into view', () => {
  assert.match(testEngine, /input\.setSelectionRange\(start,end\)/);
  assert.match(testEngine, /input\.scrollTop=input\.scrollHeight/);
  assert.match(testEngine, /elements\.typedDisplay\.scrollTop=input\.scrollTop/);
  assert.match(testEngine, /scrollIntoView\(\{block:'center',behavior:'smooth'\}\)/);
});

test('saved analysis identifies specific word errors and whitespace mapping', () => {
  for (const label of ['OMITTED WORD','EXTRA WORD','CAPITALIZATION','PUNCTUATION','SPELLING ERROR','WRONG WORD','SPACING ERROR','WORD TRANSPOSITION','INCOMPLETE WORD']) {
    assert.match(analysisView, new RegExp(label));
  }
  assert.match(analysisView, /Expected: /);
  assert.match(analysisView, /Typed: /);
  assert.match(analysisView, /displayMode/);
  assert.match(siteSystem, /\.analysis-error-tag/);
  assert.match(siteSystem, /\.analysis-spacing-detail/);
});


test('highlighted reference words render once and update their classes instead of rebuilding per keystroke', () => {
  assert.match(testEngine, /renderedPassageContent!==passageContent/);
  assert.match(testEngine, /elements\.passageContainer\.replaceChildren\(fragment\)/);
  assert.match(testEngine, /passageWordElements\.forEach\(element=>element\.classList\.remove/);
  assert.match(testEngine, /active\.classList\.toggle\('typing-error',!prefixMatches\)/);
  assert.doesNotMatch(testEngine, /expected\.forEach\(\(char,index\)=>\{\s*const span=document\.createElement\('span'\)/);
});

test('all three display modes share live reference word indexing and the same post-test word map', () => {
  assert.match(testEngine, /liveWordAligner=createLiveWordAligner\(passageContent\)/);
  assert.match(testEngine, /const referenceCursor=liveWordAligner\?\.getCurrentExpectedIndex/);
  assert.match(testEngine, /const activeIndex=referenceCursor<passageWordElements\.length\?referenceCursor:-1/);
  assert.match(testEngine, /if\(displayMode!=='paper-to-screen'\)active\.scrollIntoView/);
  assert.match(testEngine, /renderTypingAnalysis\(\$\('result-analysis'\),analysis,scoringReference,scoringTranscript/);
});


test('typing workspace displays the actual textarea transcript without a transparent mirror dependency', () => {
  assert.match(testPage, /id="typing-text-visibility-r6"/);
  assert.match(testPage, /#typed-display\s*\{\s*display:none !important;/);
  assert.match(testPage, /#typing-input\s*\{[\s\S]*?color:#25364D !important;[\s\S]*?-webkit-text-fill-color:#25364D !important;/);
  assert.match(testEngine, /if\(input\.value!==state\.typedText\)input\.value=state\.typedText/);
  assert.doesNotMatch(testEngine, /if\(elements\.typedDisplay\.textContent!==state\.typedText\)/);
});

test('result API accepts display mode and attempt mode metadata sent with saved sessions', () => {
  assert.match(indexSource, /displayMode: z\.enum\(\['screen-to-screen', 'highlighted', 'paper-to-screen', 'unhighlighted'\]\)\.optional\(\)/);
  assert.match(indexSource, /attemptMode: z\.enum\(\['exam', 'mock'\]\)\.default\('exam'\)/);
  assert.match(testEngine, /inputMetrics:\{textInputEvents:state\.inputMetrics\.textInputEvents,backspacePresses:state\.inputMetrics\.backspacePresses,deletePresses:state\.inputMetrics\.deletePresses,enterPresses:state\.inputMetrics\.enterPresses,tabPresses:state\.inputMetrics\.tabPresses,retypePasses:state\.inputMetrics\.retypePasses,completedPassLengths:state\.completedPasses\.map\(pass=>pass\.length\),displayMode\}/);
});

test('API validation errors are surfaced as useful text instead of object coercion', () => {
  assert.match(testEngine, /function apiErrorMessage\(data,status\)/);
  assert.match(testEngine, /Array\.isArray\(raw\.issues\)/);
  assert.match(testEngine, /issue\.message/);
  assert.match(testEngine, /const error=new Error\(apiErrorMessage\(data,response\.status\)\);error\.status=response\.status;throw error;/);
});

test('result analytics clearly separates attempted words from unattempted passage tail', () => {
  assert.match(analysisView, /Not attempted/);
  assert.match(analysisView, /Words not attempted/);
  assert.match(analysisView, /Word transpositions/);
  assert.match(analysisView, /Spacing joins \/ splits/);
  assert.match(analysisView, /not counted as mistakes/);
  assert.match(analysisView, /Spelling differences/);
  assert.match(analysisView, /Wrong-word substitutions/);
});


test('AIIMS insufficient attempts are labelled before the practice-only outcome', () => {
  assert.match(testEngine, /result\.attemptStatus==='insufficient-attempt'/);
  assert.match(testEngine, /'Insufficient Attempt'/);
  assert.match(testEngine, /attemptStatus:result\.attemptStatus/);
  assert.match(analysisView, /inputMetrics\.attemptStatus === 'insufficient-attempt'/);
  assert.match(analysisView, /const diagnosticRows = errorCheckingPerformed[\s\S]*?: \[\]/);
  assert.match(analysisView, /Not evaluated/);
  assert.match(analysisView, /error checking was not performed/);
  assert.match(testEngine, /errorCheckingPerformed:result\.errorCheckingPerformed!==false/);
  assert.match(analysisView, /'Insufficient Attempt'/);
});

test('joined and split reference words use the shared live cursor and map every covered reference word', () => {
  assert.match(testEngine, /liveWordAligner\?\.getCurrentExpectedIndex\?\.\(\)/);
  assert.match(testEngine, /wordIndex<=endIndex/);
  assert.match(testEngine, /followsSplitWord/);
  assert.match(analysisView, /SPACING ERROR · HALF/);
  assert.match(analysisView, /WORD TRANSPOSITION · HALF/);
  assert.match(analysisView, /INCOMPLETE WORD · FULL/);
});

test('the typing report summary uses the aligned score and RKC keystroke metrics', () => {
  assert.match(analysisView, /Total type keystrokes/);
  assert.match(analysisView, /Typed word/);
  assert.match(analysisView, /Correct word/);
  assert.match(analysisView, /Incorrect word/);
  assert.match(analysisView, /Tentative speed/);
  assert.match(analysisView, /Actual speed/);
  assert.match(analysisView, /Question Paragraph vs Your Response/);
  assert.match(indexSource, /deriveSavedAttemptMetrics/);
  assert.match(indexSource, /typed_keystrokes: keystrokes/);
  assert.match(indexSource, /stored_accuracy: record\.accuracy/);
  assert.match(testEngine, /typedKeystrokes:countKeystrokes\(scoringTranscript\)/);
});

test('typing analysis data migration is additive and preserves historic results', () => {
  assert.match(migration, /ALTER TABLE practice_sessions ADD COLUMN input_metrics TEXT/);
  assert.match(migration, /ALTER TABLE results ADD COLUMN practice_session_id/);
  assert.doesNotMatch(migration, /\b(DROP|TRUNCATE|DELETE)\b/i);
});


test('timed attempts use the configured interface policy and no timing-mode selector', () => {
  const modePosition = testPage.indexOf('id="display-mode-heading"');
  const configPosition = testPage.indexOf('class="test-config-summary"');
  assert.ok(modePosition > 0 && configPosition > 0 && modePosition < configPosition);
  const engineScripts = testPage.match(/<script[^>]+src="\/src\/components\/typing-test-engine\.js(?:\?[^"]*)?"[^>]*>/g) || [];
  assert.equal(engineScripts.length, 1);
  assert.match(engineScripts[0], /type="module"/);
  assert.doesNotMatch(engineScripts[0], /\bdefer\b/);
  assert.match(testPage, /Choose Your Typing Interface/);
  assert.match(testPage, /Timed test/);
  assert.doesNotMatch(testPage, /Choose test timing|name="typing-mode"/);
  assert.match(testEngine, /let mode=requestedMock\?'mock':'exam'/);
  assert.match(testEngine, /await startTest\(\{automatic:true\}\)/);
});

test('changing the visual mode updates the active panel visibility and selected-mode start action', () => {
  assert.match(testEngine, /elements\.passageArea\.hidden=paperMode/);
  assert.match(testEngine, /elements\.paperNotice\.hidden=!paperMode/);
  assert.match(testEngine, /elements\.layout\.dataset\.displayMode=displayMode/);
  assert.match(testEngine, /Start '\+\(\{ 'screen-to-screen':'Screen-to-Screen','highlighted':'Highlighted','paper-to-screen':'Paper-to-Screen',unhighlighted:'Unhighlighted' \}/);
});


test('timed test routes bypass service-worker caches and use the canonical evaluator module', async () => {
  const [router, testModule, serviceWorker] = await Promise.all([
    readFile(new URL('../frontend/app/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8'),
    readFile(new URL('../service-worker.js', import.meta.url), 'utf8')
  ]);
  assert.match(router, /route\.match/);
  assert.match(testModule, /from "\.\.\/\.\.\/src\/typing-evaluator\.js"/);
  assert.match(testModule, /analyzeTyping\(/);
  assert.match(serviceWorker, /path\.startsWith\('\/test\/'\)/);
  assert.match(serviceWorker, /path\.startsWith\('\/api\/'\)/);
  assert.doesNotMatch(serviceWorker.match(/const PRECACHE_URLS = \[([\s\S]*?)\];/)?.[1]||'', /\/test\.html/);
});




test('reference-matched exam layouts keep each configured typing mode visually distinct', () => {
  assert.ok(testPage.includes('id="reference-matched-exam-layouts"'));
  assert.ok(testPage.includes('.test-layout[data-display-mode="highlighted"] .passage-word.current-word'));
  assert.ok(testPage.includes('background:#FFF19A'));
  assert.ok(testPage.includes('.test-layout[data-display-mode="screen-to-screen"] .passage-word'));
  assert.ok(testPage.includes('.test-layout[data-display-mode="paper-to-screen"] .test-passage-area'));
  assert.ok(testPage.includes('height:145px !important'));
  assert.ok(testEngine.includes('examActionFooter.append(elements.submitTest)'));
  assert.ok(testEngine.includes("displayModeBadge.textContent='Language: '"));
});

test('the selected typing layout is presentation-only and preserves the exam result pipeline', () => {
  assert.ok(testEngine.includes('inputMetrics:{textInputEvents:state.inputMetrics.textInputEvents,backspacePresses:state.inputMetrics.backspacePresses'));
  assert.ok(testEngine.includes("await api('/api/practice/sessions/'+state.sessionId"));
  assert.ok(testEngine.includes("renderTypingAnalysis($('result-analysis'),analysis,scoringReference,scoringTranscript"));
  assert.ok(testEngine.includes('finishTest()'));
});


test('every active profile including Delhi Police HCM offers timed tests and A4 PDF only', () => {
  assert.doesNotMatch(libraryController, /isDelhiPoliceHcm|Free practice|mode=practice/);
  assert.match(libraryController, /actions\.prepend\(start\);actions\.append\(download\)/);
  assert.match(libraryController, /Start timed test/);
  assert.match(libraryController, /Download A4 PDF/);
  assert.match(testEngine, /let mode=requestedMock\?'mock':'exam'/);
});


test('passage library controller is loaded as an ES module because it imports shared policy', () => {
  assert.match(libraryPage, /<script type="module" src="\/src\/components\/passages\.js/);
  assert.ok(libraryController.startsWith("import { getPracticeInputPolicy }"));
});


test('countdown ticks do not rerun passage alignment or progress rendering', () => {
  const timer = testEngine.match(/state\.timerInterval=setInterval\(\(\)=>\{([\s\S]*?)\},1000\);/);
  assert.ok(timer, 'countdown should refresh at one-second intervals');
  assert.doesNotMatch(timer[1], /updateStats\(\)|updatePassageWordStates\(\)/);
  assert.match(testEngine, /function handleInput\(event\)[\s\S]*?renderPassage\(\);renderTyped\(\);updateStats\(\);/);
});


test('cancelling the RRB warm-up sequence returns to the selected passage library', () => {
  assert.match(testEngine, /if\(!completed\)\{location\.assign\('\/passages\?profileId='\+encodeURIComponent\(testConfig\.profileId\)\);return;\}/);
  assert.match(testEngine, /cancel\.textContent='Cancel and return'/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { getPracticeInputPolicy, resolvePracticeInputMode, getEvaluationPresentation, getInputModeForDisplayMode, resolvePracticeDisplayMode } from '../src/practice-profile-policy.js';

test('paper-to-screen profiles lock timed attempts to the configured paper interface', () => {
  const exam = { code: 'GENERIC_PAPER', input_mode: 'paper-to-screen' };
  const policy = getPracticeInputPolicy(exam);
  assert.equal(policy.userMayChoose, false);
  assert.deepEqual(policy.allowedModes, ['paper-to-screen']);
  assert.equal(resolvePracticeInputMode(exam, 'highlighted', 'exam'), 'paper-to-screen');
  assert.equal(resolvePracticeInputMode(exam, 'screen-to-screen', 'exam'), 'paper-to-screen');
});

test('screen-to-screen profiles lock timed interface to the configured examination pattern', () => {
  const exam = { code: 'AHC_JA_PA_EN', input_mode: 'paper-to-screen', ahc_typing_config: { input_mode: 'screen-to-screen' } };
  const policy = getPracticeInputPolicy(exam);
  assert.equal(policy.userMayChoose, false);
  assert.deepEqual(policy.allowedModes, ['screen-to-screen']);
  assert.equal(resolvePracticeInputMode(exam, 'paper-to-screen', 'exam'), 'screen-to-screen');
  assert.equal(resolvePracticeInputMode(exam, 'highlighted', 'exam'), 'screen-to-screen');
});

test('AHC and AIIMS input-mode overrides are resolved from the stored JSON family configuration', () => {
  const ahc = getPracticeInputPolicy({
    code: 'AHC_JA_PA_EN',
    input_mode: 'screen-to-screen',
    profile_configuration: JSON.stringify({ ahc_typing_config: { inputMode: 'paper-to-screen' } })
  });
  assert.deepEqual(ahc.allowedModes, ['paper-to-screen']);

  const aiims = getPracticeInputPolicy({
    code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_EN',
    input_mode: 'paper-to-screen',
    profile_configuration: JSON.stringify({ aiims_cre_config: { inputMode: 'screen-to-screen' } })
  });
  assert.deepEqual(aiims.allowedModes, ['screen-to-screen']);
});

test('dedicated AHC evaluation display uses the actual marks formula, not generic zero penalty', () => {
  const rows = getEvaluationPresentation({ code: 'AHC_JA_PA_EN', error_penalty: 0, ahc_typing_config: { maximum_marks: 25, minimum_marks: 10, minimum_net_wpm: 30 } });
  const presentation = Object.fromEntries(rows);
  assert.equal(presentation['Profile family'], 'AHC Group C');
  assert.equal(presentation['Duration'], '10 minutes');
  assert.match(presentation['Marks deduction'], /25 ÷ fixed target word count \(300\)/);
  assert.equal(presentation['Maximum marks'], '25');
  assert.equal(presentation['Minimum marks'], '10');
});

test('dedicated AIIMS evaluation display exposes full/half mistake and keystroke penalties without AHC branch collision', () => {
  const rows = getEvaluationPresentation({ code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_EN', error_penalty: 0, aiims_cre_config: { penalty_strokes_per_mistake: 50, minimum_keystrokes: 2625, minimum_net_wpm: 35 } });
  assert.equal(rows[0][1], 'AIIMS CRE full/half mistake evaluation');
  assert.equal(rows[2][1], '50 strokes per total mistake (10 standard words)');
  assert.match(rows[3][1], /full mistakes/);
  assert.match(rows[4][1], /typed strokes/);
});

test('Delhi Police HCM displays its supplied retyping, keyboard and font choices', () => {
  const rows=getEvaluationPresentation({code:'DELHI_POLICE_HCM_HI'});
  assert.ok(rows.some(([label,value])=>label==='Backspace and retyping'&&/retyping from the beginning after finishing early are enabled/.test(value)));
  assert.ok(rows.some(([label,value])=>label==='Keyboard options'&&value.includes('Remington GAIL')&&value.includes('Kruti Dev 010')));
  assert.ok(rows.some(([label,value])=>label==='Passage font'&&value.toLowerCase().includes('mangal')));
});

test('AHC Stenographer result policy separates typing marks from pending shorthand', () => {
  const rows=getEvaluationPresentation({code:'AHC_STENO_EN'});
  assert.ok(rows.some(([label,value])=>label==='Duration'&&value==='10 minutes'));
  assert.ok(rows.some(([label,value])=>label==='Marks deduction'&&/25 ÷ fixed target word count \(300\)/.test(value)));
  assert.ok(rows.some(([label,value])=>label==='Backspace'&&/enabled|true/i.test(value)));
  assert.ok(rows.some(([label,value])=>label==='Additional assessment'&&/Separate shorthand component \(pending\)/i.test(value)));
  assert.ok(rows.some(([label,value])=>label==='Qualification status'&&/practice only/i.test(value)));
});

test('UP Police passage target and unspecified editing controls are presented without inventing exam rules', () => {
  const rows=getEvaluationPresentation({code:'UP_POLICE_COMPUTER_OPERATOR_EN'});
  assert.ok(rows.some(([label,value])=>label==='Target passage'&&/not a hard disqualification gate/i.test(value)));
  assert.ok(rows.some(([label,value])=>label==='Backspace'&&/not specified.*disabled as a simulator default/i.test(value)));
  assert.ok(rows.some(([label,value])=>label==='Retyping'&&/not specified/i.test(value)));
});

test('generic profiles continue to display their configured character or word scoring rules', () => {
  const rows = getEvaluationPresentation({ code: 'GENERIC', evaluation_mode: 'word', error_penalty: 1, max_errors: 5, passing_accuracy: 90 });
  assert.equal(rows[0][1], 'Whole-word evaluation');
  assert.equal(rows[1][1], '1');
  assert.equal(rows[2][1], '5');
});

test('exam profile UI uses dedicated scoring metadata and a high-contrast hero title', async () => {
  const fs = await import('node:fs/promises');
  const page = await fs.readFile(new URL('../src/components/exam-detail.js', import.meta.url), 'utf8');
  const css = await fs.readFile(new URL('../src/styles/exam-detail.css', import.meta.url), 'utf8');
  assert.match(page, /getEvaluationPresentation\(exam\)/);
  assert.match(css, /#exam-name \{ color:#FFFFFF !important/);
});

test('active timed exam UI and API separate display mode from exam input policy', async () => {
  const fs = await import('node:fs/promises');
  const passages = await fs.readFile(new URL('../src/components/passages.js', import.meta.url), 'utf8');
  const html = await fs.readFile(new URL('../passages.html', import.meta.url), 'utf8');
  const cleanTest = await fs.readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8');
  const api = await fs.readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(passages, /getModePolicy/);
  assert.doesNotMatch(html, /id="practice-display-mode"/);
  assert.match(cleanTest, /resolvePracticeDisplayMode/);
  assert.match(cleanTest, /resolvePracticeDisplayMode\(\{\.\.\.passage,code:passage\.exam_code\},requestedDisplayMode\)/);
  assert.match(api, /getInputModeForDisplayMode\(data\.inputMetrics\.displayMode\)/);
  assert.match(api, /policy\.allowedModes\.includes\(selectedInputMode\)/);
});

test('native profile summary avoids displaying zero as a qualifying speed', async () => {
  const fs = await import('node:fs/promises');
  const detail = await fs.readFile(new URL('../src/components/exam-detail.js', import.meta.url), 'utf8');
  const passages = await fs.readFile(new URL('../src/components/passages.js', import.meta.url), 'utf8');
  assert.match(detail, /configuredSpeed === null || configuredSpeed === undefined || configuredSpeed === 0/);
  assert.match(detail, /No WPM threshold/);
  assert.match(passages, /Keystroke gate only/);
  assert.match(passages, /marks gate/);
});

test('server validates display-mode metadata inside the practice-session update route', async () => {
  const fs = await import('node:fs/promises');
  const api = await fs.readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  const route = api.indexOf("app.patch('/api/practice/sessions/:sessionId'");
  const validation = api.indexOf('const selectedInputMode = getInputModeForDisplayMode(data.inputMetrics.displayMode)', route);
  const profileUpdate = api.indexOf("app.put('/api/user/profile'");
  assert.ok(route >= 0 && validation > route && profileUpdate >= 0 && profileUpdate < route);
  assert.match(api.slice(route), /getInputModeForDisplayMode/);
  assert.match(api.slice(validation), /policy\.allowedModes\.includes\(selectedInputMode\)/);
  assert.match(api.slice(route), /JOIN student_profiles sp ON sp.id = ps.exam_profile_id/);
  assert.doesNotMatch(api.slice(profileUpdate, route), /inputMetrics/);
});

test('active timed attempts start automatically with the configured profile rules and no free-practice path', async () => {
  const fs = await import('node:fs/promises');
  const cleanTest = await fs.readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8');
  assert.match(cleanTest, /attemptMode:\s*['"]exam['"]/);
  assert.match(cleanTest, /resolvePracticeDisplayMode/);
  assert.match(cleanTest, /start\.hidden=true;begin\(\)/);
  assert.doesNotMatch(cleanTest, /Start free practice|Free practice is ready/);
});


test('display presentation modes are resolved separately from the enforced input mode', () => {
  const screenExam = { code: 'AHC_JA_PA_EN', ahc_typing_config: { input_mode: 'screen-to-screen' } };
  assert.equal(resolvePracticeDisplayMode(screenExam, 'highlighted'), 'highlighted');
  assert.equal(resolvePracticeDisplayMode(screenExam, 'screen-to-screen'), 'screen-to-screen');

  const paperExam = { code: 'GENERIC_PAPER', input_mode: 'paper-to-screen' };
  assert.equal(resolvePracticeDisplayMode(paperExam, 'highlighted'), 'paper-to-screen');
  assert.equal(resolvePracticeDisplayMode(paperExam, 'paper-to-screen'), 'paper-to-screen');
});

test('legacy typing room uses display-mode resolver and honours the requested displayMode URL', async () => {
  const fs = await import('node:fs/promises');
  const engine = await fs.readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  assert.match(engine, /resolvePracticeDisplayMode/);
  assert.match(engine, /resolvePracticeDisplayMode\(practiceDisplayExam\s*\|\|\s*passage/);
  assert.match(engine, /params\.get\('displayMode'\)\s*\|\|\s*inputPolicy\.examMode/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('dashboard and practice centre open the selected exam passage library by exam code', async () => {
  const dashboard = await read('src/components/dashboard.js');
  const practice = await read('src/components/practice.js');
  assert.match(dashboard, /const examCode = exam\?\.code \|\| profile\.exam_code/);
  assert.match(dashboard, /\/passages\?examCode=' \+ encodeURIComponent\(examCode\)/);
  assert.match(dashboard, /\/results\?profileId=' \+ encodeURIComponent\(profile\.id\)/);
  assert.match(practice, /profile\.exam_code\?\'\/passages\?examCode=\'\+encodeURIComponent\(profile\.exam_code\)/);
  assert.doesNotMatch(dashboard, /\/practice\?profileId=/);
  assert.doesNotMatch(practice, /\/passages\?profileId=/);
});

test('passage library resolves legacy profileId links to the selected active profile', async () => {
  const passages = await read('frontend/app/student.js');
  const router = await read('frontend/app/main.js');
  const legacy = await read('src/legacy-page-redirects.js');
  assert.match(passages, /const params = new URLSearchParams\(location\.search\)/);
  assert.match(passages, /const profileId = positiveId\(params\.get\("profileId"\)\)/);
  assert.match(passages, /api\("\/api\/practice\/passages\?profileId="/);
  assert.match(passages, /ROOT \+ ['"]\/test\/['"] \+ profileId/);
  assert.match(router, /route\.match/);
  assert.match(legacy, /app\.get\('\/test\/:profileId\/next',[\s\S]*?\/passages\?profileId=/);
});



test('results page forwards profile filters and API scopes them to the authenticated student', async () => {
  const results = await read('src/components/results.js');
  const api = await read('src/index.js');
  assert.match(results, /params\.get\('profileId'\)\|\|params\.get\('examProfileId'\)/);
  assert.match(results, /resultsUrl\.searchParams\.set\('profileId',profileId\)/);
  assert.match(api, /c\.req\.query\('profileId'\) \?\? c\.req\.query\('examProfileId'\)/);
  assert.match(api, /WHERE r\.student_id = \?[\s\S]*?r\.examination_profile_id = \?/);
  assert.match(api, /\.bind\(userId, profileId, profileId,[\s\S]*?limit \+ 1\)\.all\(\)/);
});

test('Delhi Police HCM exam detail identifies marks-bearing qualification without inventing an accuracy threshold', async () => {
  const detail = await read('src/components/exam-detail.js');
  assert.match(detail, /getDelhiPoliceHcmProfile\(exam\)/);
  assert.match(detail, /delhiPoliceHcm \? 'Marks-bearing qualification'/);
  assert.match(detail, /Number\(exam\.passing_accuracy\) > 0/);
});

test('dashboard keeps saved results visible when the public exam catalogue is unavailable', async () => {
  const dashboard = await read('src/components/dashboard.js');
  assert.match(dashboard, /Promise\.allSettled\(\[/);
  assert.match(dashboard, /apiGetRecentResults\(\)/);
  assert.match(dashboard, /apiGet\('\/api\/student\/dashboard-summary'\)/);
  assert.doesNotMatch(dashboard, /for\(let page=0;page<1000;page\+\+\)/);
  assert.match(dashboard, /result\.exam_name \|\| examByCode\.get\(code\)\?\.name/);
  assert.match(dashboard, /profile\.exam_name \|\| profile\.exam_code/);
  assert.match(dashboard, /examState\.status === 'rejected'/);
  assert.match(dashboard, /Available account and practice data are still shown/);
  assert.doesNotMatch(dashboard, /Add an examination profile/);
  assert.match(dashboard, /Choose an examination to begin/);
});


test('dashboard does not confuse account details with examination-profile management', async () => {
  const html = await read('dashboard.html');
  const dashboard = await read('src/components/dashboard.js');
  assert.match(html, /<h3 class="completion-title">Account details<\/h3>/);
  assert.match(html, /Update account details/);
  assert.match(html, /href="\/exams" class="btn btn-ghost btn-sm">Browse examinations/);
  assert.doesNotMatch(html, /Manage Profiles|Complete Profile/);
  assert.match(dashboard, /Optional account details can be updated at any time; they are not required to start timed practice/);
  assert.doesNotMatch(dashboard, /Add your profile details to complete your account/);
});

test('mock test empty state directs students to the exam catalogue and automatic profile preparation', async () => {
  const mock = await read('src/components/mock-exams.js');
  assert.match(mock, /No examination profile is linked to this account yet/);
  assert.match(mock, /profile is prepared automatically/);
  assert.match(mock, /a\.href='\/exams'/);
  assert.doesNotMatch(mock, /Create an examination profile/);
});


test('mock test cards omit unavailable generic speed, duration and word-count values', async () => {
  const mock = await read('src/components/mock-exams.js');
  assert.match(mock, /Number\(profile\.passing_wpm\)>0\?profile\.passing_wpm\+' WPM qualifying speed':null/);
  assert.match(mock, /Number\(profile\.duration_minutes\)>0\?profile\.duration_minutes\+' minutes':null/);
  assert.match(mock, /Number\(p\.word_count\)>0\?p\.word_count\+' words':null/);
  assert.doesNotMatch(mock, /profile\.passing_wpm\+' WPM required'/);
});


test('registration sends a verified student directly to the examination choice without profile setup', async () => {
  const registration = await read('register.html');
  assert.doesNotMatch(registration, /id="profile-step"|id="profile-form"|id="skip-profile"|Optional details|Profile Setup/);
  assert.match(registration, /data-step="1"/);
  assert.match(registration, /data-step="2"/);
  assert.doesNotMatch(registration, /data-step="3"/);
  assert.match(registration, /2: document\.getElementById\('verify-step'\),\s*3: document\.getElementById\('success-step'\)/);
  assert.match(registration, /localStorage\.setItem\('tsz_authenticated',\s*'true'\);\s*localStorage\.setItem\('tsz_auth_token',\s*result\.token\);\s*localStorage\.setItem\('tsz_user_name',\s*result\.user\.name\);\s*localStorage\.setItem\('tsz_user_email',\s*result\.user\.email\);\s*showStep\(3\)/);
  assert.match(registration, /choose an examination to begin timed practice/i);
});


test('mock exam selection links back to the canonical examination catalogue', async () => {
  const page = await read('mock-exams.html');
  assert.match(page, /<h3>Choose an examination<\/h3>/);
  assert.match(page, /href="\/exams" class="btn btn-outline btn-sm">Browse examinations<\/a>/);
  assert.equal(page.includes('>Manage profiles</a>'), false);
});

test('student dashboard uses all-time verified aggregates without downloading the full result history', async () => {
  const api = await read('src/index.js');
  const dashboard = await read('src/components/dashboard.js');
  assert.match(api, /app\.get\('\/api\/student\/dashboard-summary'/);
  assert.match(api, /json_valid\(ps\.attempt_rules_snapshot\) = 1/);
  assert.match(api, /json_type\(json_extract\(ps\.attempt_rules_snapshot, '\$\.profile_configuration'\)\) = 'object'/);
  assert.match(api, /ps\.student_id = r\.student_id/);
  assert.match(dashboard, /apiGet\('\/api\/student\/dashboard-summary'\)/);
  assert.match(dashboard, /All-time totals are complete/);
});

test('dashboard search and chart-period controls perform real filtering', async () => {
  const dashboard = await read('src/components/dashboard.js');
  const html = await read('dashboard.html');
  assert.match(dashboard, /dashboardSearch\.addEventListener\('input'/);
  assert.match(dashboard, /searchStatus\.hidden = !query/);
  assert.match(dashboard, /item\.hidden = !visible/);
  assert.match(dashboard, /\$\('#chart-period'\)\?\.addEventListener\('change'/);
  assert.match(dashboard, /filterResultsForPeriod\(results, period\)/);
  assert.match(html, /id="dashboard-search"/);
  assert.match(html, /id="dashboard-search-mobile"/);
  assert.match(html, /Last 7 days/);
  assert.match(html, /Last 365 days/);
});

test('dashboard renders stat icons, real progress rings and responsive charts', async () => {
  const dashboard = await read('src/components/dashboard.js');
  const html = await read('dashboard.html');
  assert.match(dashboard, /iconEl\.innerHTML = icons\[icon\]/);
  const renderStats = dashboard.slice(dashboard.indexOf('function renderStats'), dashboard.indexOf('function renderProfiles'));
  assert.match(renderStats, /card\.append\(iconEl, info\);\s*return card;/);
  assert.match(renderStats, /grid\.replaceChildren\(\.\.\.entries\.map/);
  assert.doesNotMatch(renderStats, /grid\.appendChild\(card\)/);
  assert.match(html, /profile-progress-circle::before/);
  assert.match(dashboard, /devicePixelRatio/);
  assert.match(dashboard, /ResizeObserver/);
  assert.match(dashboard, /chartResizeObserver = new ResizeObserver/);
  assert.match(dashboard, /renderMistakeBreakdown\(verifiedResults\)/);
  assert.match(dashboard, /renderActivity\(recentResults, examByCode\)/);
  assert.match(dashboard, /Historical score not revalidated/);
  assert.match(dashboard, /activity-report-link/);
});

test('dashboard logout revokes the current server session before clearing local credentials', async () => {
  const dashboard = await read('src/components/dashboard.js');
  assert.match(dashboard, /fetch\('\/api\/auth\/logout'/);
  assert.match(dashboard, /clearSession\(\);\s*location\.assign\('\/login'\)/);
});

test('dashboard recent activity opens the authenticated canonical result detail route', async () => {
  const dashboard = await read('frontend/app/student.js');
  const results = await read('frontend/app/results.js');
  const router = await read('frontend/app/main.js');
  const api = await read('src/index.js');
  assert.match(dashboard, /ROOT \+ ['"]\/results\/['"] \+ positiveId\(result\.id\)/);
  assert.match(results, /api\("\/api\/results\/".*?"\/analysis"\)/);
  assert.match(router, /route\.match/);
  assert.match(router, /\/results/);
  assert.match(router, /renderResultDetail\(Number\(resultMatch\[1\]\)\)/);
  assert.match(api, /app\.get\('\/api\/results\/:resultId\/analysis'/);
});




test('dashboard labels fallback metrics when all-time summary is unavailable and recent history is truncated', async () => {
  const dashboard = await read('src/components/dashboard.js');
  assert.match(dashboard, /const summaryScopeLabel = !summaryAvailable && dashboardHistoryTruncated \? ' · latest 250' : ''/);
  assert.match(dashboard, /'Verified tests' \+ \(stats\.scopeLabel \|\| ''\)/);
  assert.match(dashboard, /'Average net speed' \+ \(stats\.scopeLabel \|\| ''\)/);
  assert.match(dashboard, /Performance cards and charts are based on the latest 250 saved results, not complete all-time totals/);
});


test('dashboard fallback aggregates and charts exclude missing metrics instead of plotting zero', async () => {
  const dashboard = await read('src/components/dashboard.js');
  assert.match(dashboard, /const metric = value => value === null \|\| value === undefined \|\| value === ''/);
  assert.match(dashboard, /fallbackSpeeds = qualificationResults\.map\(result => metric\(result\.net_wpm\)\)\.filter\(value => value !== null\)/);
  assert.match(dashboard, /fallbackAccuracies = qualificationResults\.map\(result => metric\(result\.accuracy\)\)\.filter\(value => value !== null\)/);
  assert.match(dashboard, /averageNetWpm: averageMetric\(fallbackSpeeds\)/);
  assert.match(dashboard, /averageAccuracy: averageMetric\(fallbackAccuracies\)/);
  assert.match(dashboard, /totalTests: qualificationResults\.length/);
  assert.match(dashboard, /practiceSeconds: verifiedResults\.reduce/);
  assert.match(dashboard, /drawLine\('speed-chart', scoped\.map\(result => metric\(result\.net_wpm\)\), 'net WPM'\)/);
  assert.match(dashboard, /drawLine\('accuracy-chart', scoped\.map\(result => metric\(result\.accuracy\)\), 'accuracy %'\)/);
  assert.match(dashboard, /if \(!Number\.isFinite\(value\)\) \{\s*segmentOpen = false;/);
  assert.match(dashboard, /Math\.max\(1, values\.length - 1\)/);
  assert.match(dashboard, /Speed unavailable/);
});


test('practice profile cards never invent a default exam duration when configuration is missing', async () => {
  const practice = await read('src/components/practice.js');
  const page = await read('practice.html');
  assert.ok(practice.includes('const duration=Number(profile.duration_minutes)'));
  assert.doesNotMatch(practice, /profile\.duration_minutes\|\|10/);
  assert.match(practice, /Number\.isFinite\(duration\)&&duration>0\?duration\+' minute test':null/);
  assert.match(page, /practice\.js\?v=tsz-practice-20261228-r1/);
});


test('passage cards never invent a ten-minute duration when an exam duration is unconfigured', async () => {
  const passages = await read('src/components/passages.js');
  const page = await read('passages.html');
  assert.doesNotMatch(passages, /duration_minutes\|\|10/);
  assert.doesNotMatch(passages, /durationSeconds\/60\+' min/);
  assert.match(passages, /const durationFact=Number\.isFinite\(Number\(durationSeconds\)\)&&Number\(durationSeconds\)>0/);
  assert.match(passages, /Duration not configured/);
  assert.match(passages, /Number\(profile\.duration_minutes\?\?exam\.duration_minutes\)\*60/);
  assert.doesNotMatch(passages, /native\.minimumWpm\?\?native\.minimumNetWpm\?\?exam\.passing_wpm\?\?0/);
  assert.match(passages, /No WPM threshold/);
  assert.match(page, /passages\.js\?v=20261231-pdf-profile-font-r2/);
});


test('typing engine refuses to start when no valid exam duration is configured', async () => {
  const engine = await read('src/components/typing-test-engine.js');
  assert.doesNotMatch(engine, /duration_minutes\|\|10/);
  assert.match(engine, /Number\(passage\.duration_minutes\)>0\?Number\(passage\.duration_minutes\)\*60:null/);
  assert.match(engine, /if\(!Number\.isFinite\(Number\(configuredDurationSeconds\)\)\|\|Number\(configuredDurationSeconds\)<=0\)/);
  assert.match(engine, /A valid timed duration is not configured for this examination profile/);
  assert.match(engine, /duration:Number\(configuredDurationSeconds\)/); 
  const page = await read('test.html'); 
  assert.match(page, /typing-test-engine\.js\?v=[^'\"]+/);
  assert.match(engine, /typing-evaluator\.js\?v=[^'\"]+/);
  assert.match(engine, /aiims-cre-config\.js\?v=[^'\"]+/);
  assert.match(engine, /ahc-typing-config\.js\?v=[^'\"]+/);
  assert.match(engine, /native-exam-profiles\.js\?v=[^'\"]+/);
});

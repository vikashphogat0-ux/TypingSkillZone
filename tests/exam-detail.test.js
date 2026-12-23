import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const readProjectFile = relativePath => readFile(new URL(relativePath, root), 'utf8');

test('exam detail template exposes the profile information sections and loads its module', async () => {
  const html = await readProjectFile('exam-detail.html');
  for (const id of [
    'exam-name',
    'exam-description',
    'exam-duration',
    'exam-speed',
    'exam-accuracy',
    'exam-max-errors',
    'exam-language-details',
    'exam-passage-details',
    'exam-evaluation-details',
    'exam-keyboard-details'
  ]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.ok(html.includes("/src/components/exam-detail.js"));
  assert.ok(html.includes('/src/styles/exam-detail.css'), 'exam detail stylesheet link is missing');
});

test('detail component fetches the selected active examination through the public API', async () => {
  const script = await readProjectFile('src/components/exam-detail.js');
  assert.match(script, /fetch\('\/api\/exams\/' \+ encodeURIComponent\(examCode\)/);
  assert.match(script, /payload\.exam/);
  assert.match(script, /document\.createElement/);
  assert.match(script, /description\.textContent = value/);
});

test('examination detail route serves the dedicated template', async () => {
  const source = await readProjectFile('src/index.js');
  assert.match(
    source,
    /app\.get\('\/exams\/:examCode', \(c\) => serveStaticPage\(c, '\/exam-detail\.html', \{ code: c\.req\.param\('examCode'\) \}\)\)/
  );
});

test('detail component JavaScript parses as an ES module', async () => {
  const filePath = fileURLToPath(new URL('../src/components/exam-detail.js', import.meta.url));
  const result = spawnSync(process.execPath, ['--check', filePath], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout || 'JavaScript syntax check failed.');
});


test('shared header covers the public route set and every supported admin role', async () => {
  const header = await readProjectFile('src/components/header.js');
  for (const route of ['/exams', '/practice', '/passages', '/pricing', '/about', '/contact']) {
    assert.ok(header.includes('href="' + route + '"'), 'missing shared navigation link: ' + route);
  }
  for (const role of ['SUPER_ADMIN', 'ADMIN', 'EXAM_MANAGER', 'PASSAGE_MANAGER', 'RESULT_MANAGER', 'STUDENT_SUPPORT', 'INSTITUTE_MANAGER']) {
    assert.ok(header.includes("'" + role + "'"), 'missing admin navigation role: ' + role);
  }
});

test('homepage communicates the seven-step preparation journey without sample dashboard metrics', async () => {
  const home = await readProjectFile('index.html');
  const stepCount = (home.match(/class="home-step"/g) || []).length;
  assert.equal(stepCount, 7);
  assert.match(home, /Master Government Typing Exams/);
  const dashboard = await readProjectFile('dashboard.html');
  assert.doesNotMatch(dashboard, /Priya Sharma|id="completion-percentage">85%/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const read = (file) => readFileSync(join(root, file), 'utf8');

test('shared input icons have explicit dimensions to prevent oversized SVGs', () => {
  const css = read('src/styles/global.css');
  const iconRule = css.match(/\.input-icon\s*\{[^}]+\}/s)?.[0] || '';
  assert.match(iconRule, /width:\s*18px/);
  assert.match(iconRule, /height:\s*18px/);
});

test('auth forms preserve space for leading icons and password controls', () => {
  const css = read('src/styles/site-system.css');
  assert.match(css, /\.auth-form \.input-wrapper \.form-input[\s\S]*?padding-left:\s*44px/);
  assert.match(css, /\.auth-form \.password-toggle svg[\s\S]*?width:\s*18px/);
});

test('exam catalogue cards use profile-backed settings and accessible actions', () => {
  const page = read('exams.html');
  const styles = read('src/styles/site-system.css');
  assert.match(page, /inputMode:\s*String\(row\.input_mode/);
  assert.match(page, /passageFormat:\s*String\(row\.passage_format/);
  assert.match(page, /evaluationMode:\s*String\(row\.evaluation_mode/);
  assert.match(page, /Qualifying speed/);
  assert.match(page, /Test duration/);
  assert.match(page, /View exam details/);
  assert.match(styles, /\.exam-card__metrics/);
  assert.match(styles, /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
});

test('public information and account pages share the common header', () => {
  const pages = ['about.html','pricing.html','contact.html','privacy.html','terms.html','resources.html','login.html','register.html','forgot-password.html','reset-password.html'];
  for (const file of pages) {
    const html = read(file);
    assert.match(html, /id="header-container"/, file + ' must mount the shared header');
    assert.match(html, /src="\/src\/components\/header\.js"/, file + ' must load the shared header controller');
    assert.match(html, /site-system\.css/, file + ' must use the shared visual system');
  }
});

test('exams route continues to serve a dedicated dynamic profile page', () => {
  const routes = read('src/index.js');
  const page = read('src/components/exam-detail.js');
  assert.match(routes, /app\.get\('\/exams\/:examCode'/);
  assert.match(page, /\/api\/exams\//);
});


test('exam profile setting codes render as readable labels', () => {
  const page = read('exams.html');
  const start = page.indexOf('function displaySetting');
  const end = page.indexOf('function renderExamCard', start);
  assert.ok(start >= 0 && end > start);
  const helperSource = page.slice(start, end);
  const displaySetting = new Function('escapeHtml', helperSource + '; return displaySetting;')((value) => String(value));
  assert.equal(displaySetting('paper_to_screen', ''), 'Paper To Screen');
  assert.equal(displaySetting('continuous_passage', ''), 'Continuous Passage');
  assert.equal(displaySetting('character', ''), 'Character');
});

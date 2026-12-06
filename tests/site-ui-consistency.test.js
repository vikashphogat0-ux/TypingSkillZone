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

test('exam catalogue renders only profiles returned by the active exams API', () => {
  const page = read('exams.html');
  const script = read('src/components/exam-catalogue.js');
  assert.match(page, /src="\/src\/components\/exam-catalogue\.js"/);
  assert.match(script, /fetch\('\/api\/exams'/);
  assert.match(script, /Array\.isArray\(payload\.exams\)/);
  assert.match(script, /\.map\(\(profile\) => \(\{/);
  assert.match(script, /code:\s*String\(profile\.code\)/);
  assert.match(script, /name:\s*String\(profile\.name\s*\|\|\s*profile\.code\)/);
  assert.match(script, /language:\s*String\(profile\.language\s*\|\|\s*''\)/);
  assert.match(script, /\/exams\/.*encodeURIComponent\(code\)/);
  for (const invented of ['SSC CHSL', 'AIIMS CRE', 'Rajasthan LDC', 'DSSSB LDC']) {
    assert.equal((page + script).includes(invented), false, 'catalogue must not hardcode ' + invented);
  }
});

test('exam tiles are compact and show only the exam name and database language', () => {
  const page = read('exams.html');
  const script = read('src/components/exam-catalogue.js');
  assert.match(page, /Select an Examination/);
  assert.match(page, /Search your exam/);
  assert.match(page, /language-filters/);
  assert.match(script, /exam-tile__name/);
  assert.match(script, /exam-tile__language/);
  assert.doesNotMatch(script, /Qualifying speed|Test duration|Evaluation|Keyboard/);
  assert.doesNotMatch(page, /Request an Exam|Can.t find your exam/);
});

test('exam catalogue uses a compact responsive tile grid', () => {
  const styles = read('src/styles/exams-page.css');
  assert.match(styles, /grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(styles, /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(styles, /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(styles, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(styles, /\.exam-tile__icon svg[\s\S]*?width:\s*25px[\s\S]*?height:\s*25px/);
});

test('catalogue footer is laid out in columns and its logo cannot grow to SVG defaults', () => {
  const page = read('exams.html');
  const styles = read('src/styles/exams-page.css');
  assert.match(page, /catalogue-footer__main/);
  assert.match(styles, /\.catalogue-footer__main[\s\S]*?grid-template-columns:\s*minmax\(220px,\s*1\.5fr\) repeat\(3,\s*minmax\(120px,\s*\.8fr\)\)/);
  assert.match(styles, /\.catalogue-footer__mark[\s\S]*?width:\s*36px[\s\S]*?height:\s*36px/);
  assert.doesNotMatch(page, /class="logo-icon"/);
  assert.doesNotMatch(page, /cta-card/);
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


test('catalogue preserves the display order supplied by the database API', () => {
  const script = read('src/components/exam-catalogue.js');
  assert.match(script, /Keep the database\/API display_order/);
  assert.doesNotMatch(script, /profiles\.sort\(/);
});

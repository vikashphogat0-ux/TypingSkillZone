import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = path => readFileSync(join(process.cwd(), path), 'utf8');
const theme = read('src/styles/themes/myforexfunds.css');
const fixture = read('tests/visual/myforexfunds-theme.fixture.html');
const fixtureCss = read('tests/visual/myforexfunds-theme.fixture.css');
const globalCss = read('src/styles/global.css');

test('MFF visual foundation retains the extracted core brand colors and shapes', () => {
  for (const declaration of [
    '--mff-primary: #020923',
    '--mff-background: #020923',
    '--mff-surface: #141A32',
    '--mff-surface-deep: #081224',
    '--mff-input-background: #020A26',
    '--mff-text-primary: #FFFFFF',
    '--mff-text-muted: #B8BAC1',
    '--mff-space-unit: 12px',
    '--mff-radius-card-home: 18px',
    '--mff-radius-control: 14px',
    '--mff-radius-pill: 999px'
  ]) assert.ok(theme.includes(declaration), 'Missing extracted theme token: ' + declaration);
});

test('theme variables are opt-in and cannot leak into current application pages', () => {
  assert.match(theme, /:root\[data-theme="myforexfunds"\]/);
  assert.doesNotMatch(theme, /^:root\s*\{/m);
  assert.doesNotMatch(globalCss, /themes\/myforexfunds\.css/);
  assert.doesNotMatch(globalCss, /data-theme=["']myforexfunds/);
});

test('low-contrast extracted link color is documented but not used for active links', () => {
  assert.match(theme, /--mff-link-extracted: #141A32/);
  assert.match(theme, /--mff-link-accessible: #AFC8FF/);
  assert.match(fixtureCss, /color:\s*var\(--mff-link-accessible\)/);
  assert.match(fixtureCss, /outline:3px solid var\(--mff-focus-ring\)/);
});

test('TypingSkillZone language and simulator font stacks remain the safe defaults', () => {
  assert.match(theme, /--mff-font-family-reference:\s*'Poppins'/);
  assert.match(theme, /--mff-font-family:\s*var\(--font-sans, 'IBM Plex Sans'/);
  assert.match(theme, /--mff-font-family-devanagari:\s*var\(--font-devanagari, 'Noto Sans Devanagari'/);
  assert.match(theme, /--mff-font-family-mono:\s*var\(--font-mono, 'IBM Plex Mono'/);
});

test('visual fixture covers header, hero, cards, CTA, form, and responsive footer', () => {
  for (const selector of ['fixture-header','fixture-hero','fixture-card','fixture-button-primary','fixture-form-card','fixture-footer']) {
    assert.ok(fixture.includes(selector), 'Fixture missing component: ' + selector);
    assert.ok(fixtureCss.includes('.' + selector), 'Fixture CSS missing component style: ' + selector);
  }
  assert.match(fixture, /data-theme="myforexfunds"/);
  assert.match(fixture, /href="\.\/myforexfunds-theme\.fixture\.css"/);
  assert.match(fixtureCss, /@media \(max-width:760px\)/);
  assert.match(fixtureCss, /@media \(prefers-reduced-motion:reduce\)/);
});

test('theme foundation is not wired to app routes or runtime behavior in Phase 2', () => {
  const appFiles = ['index.html','home.html','exams.html','dashboard.html','practice.html'];
  for (const file of appFiles) {
    let html;
    try { html = read(file); } catch { continue; }
    assert.doesNotMatch(html, /myforexfunds\.css|data-theme=["']myforexfunds/);
  }
});

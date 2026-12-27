import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path) => readFileSync(resolve(process.cwd(), path), 'utf8');
function luminance(hex) {
  const c = hex.replace('#', '').match(/../g).map((part) => parseInt(part, 16) / 255);
  const l = c.map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return l[0] * 0.2126 + l[1] * 0.7152 + l[2] * 0.0722;
}
function contrastRatio(fg, bg) {
  const v = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (v[0] + 0.05) / (v[1] + 0.05);
}

test('secondary text token meets WCAG AA on white and page surfaces', () => {
  assert.match(read('src/styles/tokens.css'), /--color-slate-500:\s*#53647D/i);
  assert.ok(contrastRatio('#53647D', '#FFFFFF') >= 4.5);
  assert.ok(contrastRatio('#53647D', '#F4F7FC') >= 4.5);
});
test('global typography defaults do not override page-specific heading and paragraph colors', () => {
  const css = read('src/styles/site-system.css');
  assert.match(css, /:where\(body:not\(\.home-page\)\) h1/);
  assert.match(css, /:where\(body:not\(\.home-page\)\) p\s*\{\s*color:\s*var\(--site-muted\)/);
  assert.doesNotMatch(css, /body:not\(\.home-page\) h1,\s*body:not\(\.home-page\) h2/);
});
test('minimal footer uses dark brand surface and accessible foregrounds', () => {
  const css = read('src/styles/site-system.css');
  assert.match(css, /body:not\(\.home-page\) footer\.site-footer\.minimal\s*\{[^}]*background:\s*#0B1426/is);
  assert.match(css, /body:not\(\.home-page\) footer\.site-footer\.minimal \.copyright,[\s\S]*?color:\s*#C8D3E3/i);
  assert.match(css, /body:not\(\.home-page\) footer\.site-footer\.minimal a\s*\{\s*color:\s*#DCE8FF/i);
  assert.ok(contrastRatio('#C8D3E3', '#0B1426') >= 4.5);
  assert.ok(contrastRatio('#DCE8FF', '#0B1426') >= 4.5);
});
test('homepage preview labels and light-section kicker use accessible contrast and readable sizes', () => {
  const css = read('src/styles/homepage.css');
  assert.match(css, /\.home-preview__label\s*\{[^}]*color:\s*#53647D[^}]*font-size:\s*11px/is);
  assert.match(css, /\.home-preview__passage-head\s*\{[^}]*color:\s*#53647D[^}]*font-size:\s*11px/is);
  assert.match(css, /--home-muted:\s*#53647D/i);
  assert.doesNotMatch(css, /#66758B/i);
  assert.match(css, /\.home-page \.home-section:not\(\.home-final-cta\) \.home-kicker\s*\{\s*color:\s*#0E56D9/i);
  assert.ok(contrastRatio('#0E56D9', '#EAF1FF') >= 4.5);
});
test('homepage exam cards collapse to one column on narrow mobile screens', () => {
  assert.match(read('src/styles/homepage.css'), /@media\s*\(max-width:\s*560px\)[\s\S]*?\.home-page \.home-exam-grid\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)/i);
});
test('about page preserves inverse hero and CTA text and readable light-section labels', () => {
  const css = read('src/styles/about.css');
  assert.match(css, /\.about-page \.about-hero h1\s*\{\s*color:\s*#FFFFFF/i);
  assert.match(css, /\.about-page \.about-bottom h2\s*\{\s*color:\s*#FFFFFF/i);
  assert.match(css, /\.about-section \.about-eyebrow\s*\{\s*color:\s*#0E56D9/i);
  assert.match(css, /\.about-footer \.about-shell\s*\{[^}]*color:\s*#53647D/is);
  assert.match(css, /body\.about-page \.about-preview-foot > span:nth-child\(2\)\s*\{\s*color:\s*#53647D/i);
  assert.match(read('about.html'), /class="about-hero-visual" role="img" aria-label=/);
});
test('exam detail metadata uses a contrast-safe muted color on light surfaces', () => {
  const css = read('src/styles/exam-detail.css');
  assert.match(css, /\.exam-detail-page \.exam-detail-breadcrumb\s*\{\s*color:\s*#53647D/i);
  assert.match(css, /\.exam-detail-page \.exam-detail-metric-card small[\s\S]*?color:\s*#53647D/i);
  assert.match(css, /\.exam-detail-page \.exam-detail-next h2\s*\{\s*color:\s*#FFFFFF/i);
});
test('catalogue loading state remains a valid list child and clears busy state', () => {
  const html = read('exams.html');
  const script = read('src/components/exam-catalogue.js');
  assert.match(html, /id="exam-grid" role="list"[^>]*aria-busy="true"/);
  assert.match(html, /class="exams-loading" role="listitem" aria-live="polite"/);
  assert.match(script, /grid\.setAttribute\('aria-busy', 'false'\)/);
});
test('student workspace muted text and dark-sidebar labels use accessible colors', () => {
  const css = read('src/styles/student-pages.css');
  assert.match(css, /\.student-page-heading p,[\s\S]*?color:\s*#53647D/i);
  assert.match(css, /\.student-nav-label\s*\{\s*color:\s*#AEBBD0/i);
  assert.match(css, /\.student-user-email\s*\{\s*color:\s*#AEBBD0/i);
});
test('Passage Studio keeps supporting text legible and the library table scrollable', () => {
  const css = read('src/styles/passage-studio.css');
  assert.match(css, /\.studio-table th,[\s\S]*?color:\s*#53647D/is);
  assert.match(css, /body:not\(\.home-page\) \.passage-studio \.library-panel\s*\{[^}]*overflow-x:\s*auto/is);
  assert.match(css, /body:not\(\.home-page\) \.passage-studio \.passage-actions button\s*\{[^}]*min-height:\s*36px !important/is);
  assert.match(css, /body:not\(\.home-page\) \.passage-studio \.queue-file button\s*\{[^}]*min-height:\s*34px/is);
});
test('all root-page button elements expose a visible or programmatic accessible name', () => {
  const pages = readdirSync(process.cwd()).filter((file) => file.endsWith('.html'));
  const unnamed = [];
  for (const page of pages) {
    const html = read(page);
    for (const match of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)) {
      const attrs = match[1];
      const text = match[2].replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').trim();
      if (!(/\baria-label\s*=|\baria-labelledby\s*=|\btitle\s*=/.test(attrs) || text.length > 0)) unnamed.push({page,button:match[0].slice(0,180)});
    }
  }
  assert.deepEqual(unnamed, []);
});

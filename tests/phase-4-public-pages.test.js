import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (file) => readFileSync(join(process.cwd(), file), 'utf8');

test('public shared header has one structural rule and preserves the dark responsive menu treatment', () => {
  const css = read('src/styles/site-system.css');
  assert.equal((css.match(/\.site-header\s*\{/g) || []).length, 1);
  assert.match(css, /\.site-header\s*\{[^}]*min-height:\s*76px/);
  assert.match(css, /\.site-header \.site-navigation > a[\s\S]*?rgba\(255,255,255/);
  assert.match(css, /@media\s*\(max-width:\s*850px\)[\s\S]*?\.site-header \.site-navigation\s*\{[\s\S]*?background:\s*#101C35/);
});

test('homepage editorial and informational copy use readable text sizes', () => {
  const css = read('src/styles/homepage.css');
  for (const selector of [
    '.home-exam-card__description { font-size: 14px; }',
    '.home-feature-card p { font-size: 14px; }',
    '.home-step p { font-size: 14px; }',
    '.home-faq-item p { font-size: 14px; }',
    '.home-footer__group a { font-size: 14px; }'
  ]) assert.ok(css.includes(selector), 'missing readable homepage rule: ' + selector);
  assert.match(css, /@media\s*\(max-width:\s*560px\)[\s\S]*?\.home-faq-item p\s*\{\s*font-size:\s*14px/);
});

test('homepage has one reduced-motion policy after consolidation', () => {
  const css = read('src/styles/homepage.css');
  assert.equal((css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)/g) || []).length, 1);
  assert.match(css, /animation-duration:\s*\.01ms\s*!important/);
  assert.match(css, /transition-duration:\s*\.01ms\s*!important/);
});

test('public information pages use editorial body and footer type sizes', () => {
  const css = read('src/styles/site-system.css');
  assert.match(css, /\.site-info-page \.site-info-card p,[\s\S]*?font-size:\s*15px/);
  assert.match(css, /\.site-info-page \.site-info-card li\s*\{[^}]*font-size:\s*15px/);
  assert.match(css, /\.site-footer\.minimal \.copyright\s*\{\s*font-size:\s*12px/);
  for (const file of ['pricing.html', 'contact.html', 'privacy.html', 'terms.html', 'resources.html']) {
    const html = read(file);
    assert.match(html, /class="site-info-page"/, file + ' must use the shared information-page system');
    assert.match(html, /site-system\.css/, file + ' must load the shared public stylesheet');
  }
});

test('About, catalogue and exam-detail public pages retain responsive readable supporting text', () => {
  const about = read('src/styles/about.css');
  const catalogue = read('src/styles/exams-page.css');
  const detail = read('src/styles/exam-detail.css');
  assert.match(about, /\.about-hero p,[\s\S]*?\.about-value-card p,[\s\S]*?font-size:\s*15px/);
  assert.match(about, /@media\s*\(max-width:\s*700px\)[\s\S]*?\.about-hero p,[\s\S]*?\.about-value-card p,[\s\S]*?font-size:\s*14px/);
  assert.match(catalogue, /\.catalogue-footer__group a\s*\{\s*font-size:\s*14px/);
  assert.match(detail, /\.exam-detail-info-row dt,[\s\S]*?font-size:\s*14px/);
  assert.match(detail, /@media\s*\(max-width:\s*620px\)[\s\S]*?\.exam-detail-description\s*\{\s*font-size:\s*14px/);
});

test('resource shortcuts open their corresponding sections instead of the top of one generic page', () => {
  const routes = read('src/index.js');
  const resources = read('resources.html');
  assert.match(routes, /'\/resources':\s*'\/resources\.html'/);
  assert.match(routes, /app\.get\('\/guidelines',[\s\S]*?\/resources#guidelines/);
  assert.match(routes, /app\.get\('\/keyboard-layouts',[\s\S]*?\/resources#keyboard-layouts/);
  assert.match(routes, /app\.get\('\/help',[\s\S]*?\/resources#faq/);
  for (const id of ['guidelines', 'keyboard-layouts', 'faq']) {
    assert.match(resources, new RegExp('id="' + id + '"'));
  }
  assert.doesNotMatch(routes, /'\/guidelines':\s*'\/resources\.html'/);
  assert.doesNotMatch(routes, /'\/keyboard-layouts':\s*'\/resources\.html'/);
  assert.doesNotMatch(routes, /'\/help':\s*'\/resources\.html'/);
});

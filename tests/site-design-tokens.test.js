import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('shared site stylesheet defines one canonical brand token block', () => {
  const css = read('src/styles/site-system.css');
  assert.equal((css.match(/:root\s*\{/g) || []).length, 1);
  for (const token of [
    '--site-navy: #101C35',
    '--site-navy-deep: #0B1426',
    '--site-blue: #1769FF',
    '--site-blue-hover: #0E56D9',
    '--site-ink: #17243B',
    '--site-muted: #617188',
    '--site-bg: #F4F7FC',
    '--site-border: #E3E9F2',
    '--site-surface: #FFFFFF',
    '--site-secondary: #EAF1FF',
    '--site-footer: #0B1426'
  ]) assert.ok(css.includes(token), token);
  assert.match(css, /body:not\(\.home-page\) p \{ color: var\(--site-muted\); \}/);
});

test('student workspace semantic colors match the shared site palette', () => {
  const css = read('frontend/styles/tokens.css');
  for (const token of [
    '--ink-950:#101C35',
    '--ink-900:#17243B',
    '--ink-800:#1C3765',
    '--ink-700:#334155',
    '--ink-600:#475569',
    '--ink-500:#617188',
    '--blue-600:#1769FF',
    '--canvas:#F4F7FC',
    '--surface:#FFFFFF',
    '--border:#E3E9F2',
    '--border-strong:#CBD5E1',
    '--success:#147A4A',
    '--success-bg:#EAF7F0',
    '--warning:#946200',
    '--warning-bg:#FFF6DF',
    '--danger:#B42318',
    '--danger-bg:#FFF0EE',
    '--footer:#0B1426'
  ]) assert.ok(css.includes(token), token);
});


function relativeLuminance(hex) {
  const channels = hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255);
  const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function contrastRatio(foreground, background) {
  const values = [relativeLuminance(foreground), relativeLuminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function getColorToken(css, name) {
  const match = css.match(new RegExp(name + ':\\s*(#[0-9a-fA-F]{6})'));
  assert.ok(match, 'missing color token ' + name);
  return match[1];
}

test('semantic status text colors meet WCAG AA contrast against their backgrounds', () => {
  const shared = read('src/styles/tokens.css');
  const student = read('frontend/styles/tokens.css');
  const pairs = [
    ['success', '--color-emerald-600', '--color-emerald-50', '--success', '--success-bg'],
    ['warning', '--color-amber-500', '--color-amber-50', '--warning', '--warning-bg'],
    ['danger', '--color-red-600', '--color-red-50', '--danger', '--danger-bg']
  ];
  for (const [label, sharedText, sharedBg, studentText, studentBg] of pairs) {
    for (const [css, textToken, bgToken] of [
      [shared, sharedText, sharedBg],
      [student, studentText, studentBg]
    ]) {
      const ratio = contrastRatio(getColorToken(css, textToken), getColorToken(css, bgToken));
      assert.ok(ratio >= 4.5, label + ' status text contrast is ' + ratio.toFixed(2) + ':1');
    }
  }
});

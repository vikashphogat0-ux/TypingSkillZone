import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('shared site stylesheet defines one canonical brand token block', () => {
  const css = read('src/styles/site-system.css');
  assert.equal((css.match(/:root\\s*\\{/g) || []).length, 1);
  for (const token of [
    '--site-navy: #101C35',
    '--site-navy-deep: #0B1426',
    '--site-blue: #1769FF',
    '--site-blue-hover: #0E56D9',
    '--site-ink: #17243B',
    '--site-muted: #53647D',
    '--site-bg: #F4F7FC',
    '--site-border: #E3E9F2',
    '--site-surface: #FFFFFF',
    '--site-secondary: #EAF1FF',
    '--site-footer: #0B1426'
  ]) assert.ok(css.includes(token), token);
  assert.match(css, /body:not\\(\\.home-page\\) p \\{ color: var\\(--site-muted\\); \\}/);
});

test('student workspace semantic colors match the shared site palette', () => {
  const css = read('frontend/styles/tokens.css');
  for (const token of [
    '--ink-950:#101C35',
    '--ink-900:#17243B',
    '--ink-800:#1C3765',
    '--ink-700:#334155',
    '--ink-600:#475569',
    '--ink-500:#53647D',
    '--blue-600:#1769FF',
    '--canvas:#F4F7FC',
    '--surface:#FFFFFF',
    '--border:#E3E9F2',
    '--border-strong:#CBD5E1',
    '--success:#16A34A',
    '--success-bg:#F0FDF4',
    '--warning:#F59E0B',
    '--warning-bg:#FFFBEB',
    '--danger:#DC2626',
    '--danger-bg:#FEF2F2',
    '--footer:#0B1426'
  ]) assert.ok(css.includes(token), token);
});

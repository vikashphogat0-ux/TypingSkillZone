import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (file) => readFileSync(join(process.cwd(), file), 'utf8');

function relativeLuminance(hex) {
  const channels = hex.replace('#', '').match(/../g).map((part) => parseInt(part, 16) / 255);
  const linear = channels.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function contrastRatio(foreground, background) {
  const values = [relativeLuminance(foreground), relativeLuminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test('manifest references only the committed scalable application icon', () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.theme_color, '#101C35');
  assert.equal(manifest.background_color, '#F4F7FC');
  assert.equal(manifest.icons.length, 1);
  assert.deepEqual(manifest.icons[0], {
    src: '/icons/typing-skill-zone.svg',
    sizes: 'any',
    type: 'image/svg+xml',
    purpose: 'any maskable'
  });
  assert.match(read('icons/typing-skill-zone.svg'), /<svg[^>]+viewBox="0 0 512 512"/);
});

test('homepage declares the same SVG icon as its favicon', () => {
  const html = read('index.html');
  assert.match(html, /rel="icon" href="\/icons\/typing-skill-zone\.svg" type="image\/svg\+xml"/);
  assert.match(html, /rel="manifest" href="\/manifest\.json"/);
});

test('muted text token meets WCAG AA contrast for normal text on white', () => {
  const tokens = read('src/styles/tokens.css');
  const palette = tokens.match(/--color-slate-500:\s*(#[0-9A-F]{6})/i);
  const muted = tokens.match(/--color-text-muted:\s*var\(--color-slate-500\)/);
  assert.ok(palette, 'slate-500 must be a concrete six-digit color');
  assert.ok(muted, 'muted semantic token must use the audited slate-500 color');
  assert.ok(contrastRatio(palette[1], '#FFFFFF') >= 4.5, 'muted text must reach 4.5:1 contrast');
});

test('existing English, condensed, mono and Devanagari font stacks remain intact', () => {
  const tokens = read('src/styles/tokens.css');
  assert.match(tokens, /--font-sans:\s*'IBM Plex Sans'/);
  assert.match(tokens, /--font-sans-condensed:\s*'IBM Plex Sans Condensed'/);
  assert.match(tokens, /--font-mono:\s*'IBM Plex Mono'/);
  assert.match(tokens, /--font-devanagari:\s*'Noto Sans Devanagari'/);
});


test('primary brand blue meets WCAG AA contrast when used as normal text on white', () => {
  const tokens = read('src/styles/tokens.css');
  const primary = tokens.match(/--color-blue-600:\s*(#[0-9A-F]{6})/i);
  assert.ok(primary, 'primary brand blue must be a concrete six-digit color');
  assert.ok(contrastRatio(primary[1], '#FFFFFF') >= 4.5, 'primary blue must reach 4.5:1 on white');
});


test('keyboard focus indicators use high-contrast brand blue on light surfaces', () => {
  const tokens = read('src/styles/tokens.css');
  const global = read('src/styles/global.css');
  assert.match(tokens, /--color-focus:\\s*var\\(--color-blue-600\\)/);
  assert.match(tokens, /--shadow-focus:\\s*0 0 0 3px var\\(--color-focus\\)/);
  assert.match(global, /outline: 2px solid var\\(--color-focus\\)/);
  assert.ok(contrastRatio('#1769FF', '#FFFFFF') >= 3, 'focus indicator must reach 3:1 against white');
});

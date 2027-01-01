import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = path => readFileSync(resolve(process.cwd(), path), 'utf8');

function luminance(hex) {
  const channels = hex.replace('#', '').match(/../g).map(part => parseInt(part, 16) / 255);
  const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function contrast(foreground, background) {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function token(name) {
  const css = read('frontend/styles/tokens.css');
  const match = css.match(new RegExp(name + ':\\s*(#[0-9A-F]{6})', 'i'));
  assert.ok(match, 'Missing concrete color token: ' + name);
  return match[1];
}

test('the active frontend shell loads only the TypingSkillZone frontend design system', () => {
  const html = read('frontend/index.html');
  const main = read('frontend/app/main.js');
  assert.match(html, /href="\/frontend\/styles\/tokens\.css(?:\?[^"]*)?"/);
  assert.match(html, /href="\/frontend\/styles\/app\.css(?:\?[^"]*)?"/);
  assert.match(html, /src="\/frontend\/app\/main\.js(?:\?[^"]*)?"/);
  assert.match(main, /\/frontend\/styles\/admin\.css/);
  assert.doesNotMatch(html, /myforexfunds|\/src\/styles\//i);
  assert.doesNotMatch(main, /myforexfunds\.css|data-theme=["']myforexfunds/i);
});

test('muted text meets WCAG AA on the active page, card and tinted surfaces', () => {
  const muted = token('--ink-500');
  for (const surface of ['#FFFFFF', '#F4F7FC', '#F8FAFE', '#EEF2F8', '#EAF1FF']) {
    assert.ok(
      contrast(muted, surface) >= 4.5,
      'Muted text ' + muted + ' must reach 4.5:1 on ' + surface
    );
  }
});

test('primary actions and semantic status text meet WCAG AA on their active surfaces', () => {
  assert.ok(contrast(token('--blue-600'), '#FFFFFF') >= 4.5);
  assert.ok(contrast(token('--blue-700'), '#FFFFFF') >= 4.5);
  assert.ok(contrast(token('--success'), token('--success-bg')) >= 4.5);
  assert.ok(contrast(token('--warning'), token('--warning-bg')) >= 4.5);
  assert.ok(contrast(token('--danger'), token('--danger-bg')) >= 4.5);
});

test('the active UI keeps consistent brand typography and surfaces', () => {
  const tokens = read('frontend/styles/tokens.css');
  const app = read('frontend/styles/app.css');
  const admin = read('frontend/styles/admin.css');
  assert.match(tokens, /--font-ui:"IBM Plex Sans"/);
  assert.match(tokens, /--font-display:"IBM Plex Sans Condensed"/);
  assert.match(tokens, /--font-mono:"IBM Plex Mono"/);
  assert.match(tokens, /--font-hi:"Noto Sans Devanagari"/);
  assert.match(app, /font:\s*400 15px\/1\.6 var\(--font-ui\)/);
  assert.match(admin, /var\(--font-ui\)/);
  assert.match(app, /\.test-input-panel textarea:focus-visible\{[^}]*outline:2px solid var\(--blue-600\)/);
  assert.doesNotMatch(app, /\.test-input-panel textarea:focus\{outline:0/);
  assert.match(tokens, /--canvas:#F4F7FC/);
  assert.match(tokens, /--surface:#FFFFFF/);
  assert.match(tokens, /--footer:#0B1426/);
});

test('hero entrance motion is lightweight and disabled for reduced-motion users', () => {
  const html = read('frontend/index.html');
  const app = read('frontend/styles/app.css');
  assert.match(html, /app\.css\?v=20270101-r20/);
  assert.match(app, /prefers-reduced-motion:no-preference/);
  assert.match(app, /hero-copy-enter 420ms/);
  assert.match(app, /hero-preview-enter 520ms/);
  assert.doesNotMatch(app, /animation:\s*[^;]*infinite/);
});

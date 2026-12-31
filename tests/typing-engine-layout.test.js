import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../test.html', import.meta.url), 'utf8');

test('typing workspace has a compact layout for short desktop and landscape viewports', () => {
  assert.match(html, /@media\s*\(max-height:\s*620px\)\s*and\s*\(min-width:\s*641px\)/);
  assert.match(html, /\.test-layout\s*\{\s*height:\s*100vh;\s*height:\s*100dvh;\s*min-height:\s*0;/);
  assert.match(html, /\.test-input-area\s*\{\s*min-height:\s*120px;\s*max-height:\s*40vh;/);
});

test('mobile typing workspace remains vertically scrollable when the on-screen keyboard opens', () => {
  assert.match(html, /@media\s*\(max-width:640px\)[\s\S]*?body:has\(\.test-layout\)\s*\{\s*overflow:auto;/);
  assert.match(html, /\.test-layout\s*\{\s*height:auto;\s*min-height:100vh;\s*overflow:visible;/);
});

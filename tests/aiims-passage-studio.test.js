import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [page, controller, api] = await Promise.all([
  readFile(new URL('../admin-passages.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/admin-passages.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/index.js', import.meta.url), 'utf8')
]);

test('Passage Studio exposes and groups AIIMS CRE timed-practice profiles', () => {
  assert.match(page, /id="aiims-profile-guidance"/);
  assert.match(controller, /AIIMS CRE timed practice profiles/);
  assert.match(controller, /getAiimsCreProfile/);
  assert.match(controller, /Minimum examination-text keystrokes/);
  assert.match(controller, /countKeystrokes\(content\)/);
});

test('Passage Studio blocks AIIMS passages below the profile keystroke and format gates', () => {
  assert.match(controller, /AIIMS CRE requires at least/);
  assert.match(controller, /AIIMS CRE passages must use paragraph or tabbed formatting/);
});

test('API enforces AIIMS passage requirements across import, create, update, publish and schedule', () => {
  assert.match(api, /function validateAiimsCrePassage/);
  assert.match(api, /validateAiimsCrePassage\(exam, file\.content, fileFormat\)/);
  assert.match(api, /validateAiimsCrePassage\(exam, data\.content, data\.format\)/);
  assert.match(api, /data\.content \?\? current\.content/);
  assert.match(api, /One or more AIIMS CRE passages do not meet publication requirements/);
  assert.match(api, /validateAiimsCrePassage\(\{ code: passage\.exam_code \}, passage\.content, passage\.format\)/);
});

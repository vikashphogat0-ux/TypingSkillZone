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
  assert.match(api, /function validateExamPassageRules/);
  assert.match(api, /validateExamPassageRules\(exam, file\.content, fileFormat, file\.formatterConfig \|\| data\.formatterConfig\)/);
  assert.match(api, /validateExamPassageRules\(exam, data\.content, data\.format, data\.formatterConfig\)/);
  assert.match(api, /data\.content \?\? current\.content/);
  assert.match(api, /One or more examination passages do not meet their profile requirements/);
  assert.match(api, /validateExamPassageRules\(\{ code: passage\.exam_code, profile_configuration: passage\.profile_configuration \}, passage\.content, passage\.format, passage\.formatter_config\)/);
});

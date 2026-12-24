import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [page, controller, api, validator] = await Promise.all([
  readFile(new URL('../admin-passages.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/admin-passages.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/index.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/passage-validation.js', import.meta.url), 'utf8')
]);

test('Passage Studio exposes and groups AIIMS CRE timed-practice profiles', () => {
  assert.match(page, /id="aiims-profile-guidance"/);
  assert.match(controller, /AIIMS CRE timed practice profiles/);
  assert.match(controller, /getAiimsCreProfile/);
  assert.match(controller, /validateExamPassageRules/);
  assert.match(validator, /countKeystrokes\(content\)/);
});

test('Passage Studio and the API share the AIIMS keystroke and format validation', () => {
  assert.match(controller, /validateExamPassageRules\(exam,content,format\(\)/);
  assert.match(validator, /AIIMS CRE requires at least/);
  assert.match(validator, /AIIMS CRE passages must use paragraph or tabbed formatting/);
});

test('API uses the shared profile validator across import, create, update, publish and schedule', () => {
  assert.match(api, /import \{ validateExamPassageRules \} from '\.\/passage-validation\.js'/);
  assert.match(api, /validateExamPassageRules\(exam, file\.content, fileFormat, file\.formatterConfig \|\| data\.formatterConfig\)/);
  assert.match(api, /validateExamPassageRules\(exam, data\.content, data\.format, data\.formatterConfig\)/);
  assert.match(api, /data\.content \?\? current\.content/);
  assert.match(api, /One or more examination passages do not meet their profile requirements/);
  assert.match(api, /validateExamPassageRules\(\{ code: passage\.exam_code, profile_configuration: passage\.profile_configuration \}, passage\.content, passage\.format, passage\.formatter_config\)/);
});

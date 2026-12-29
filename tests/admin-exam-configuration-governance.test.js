import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = file => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

test('admin examination screen is edit-only for the approved profile catalogue', () => {
  const html = read('admin-exams.html');
  const js = read('src/components/admin-exams.js');
  assert.doesNotMatch(html, /Add examination|Create or update stored configuration|>Save exam</);
  assert.match(html, /Edit approved examination/);
  assert.match(js, /if\(!id\)\{setMessage\('Select an existing approved examination/);
  assert.match(js, /api\('\/api\/admin\/exams\/'\+id,\{method:'PATCH'/);
  assert.doesNotMatch(js, /method:id\?'PATCH':'POST'/);
});

test('admin API refuses new examination records even when an approved code is supplied', () => {
  const source = read('src/index.js');
  assert.match(source, /app\.post\('\/api\/admin\/exams',[\s\S]{0,300}Creating examination profiles is disabled[\s\S]{0,100}405/);
  assert.match(source, /app\.patch\('\/api\/admin\/exams\/:examId'/);
});

test('native exam admin API rejects input modes outside each profile allowlist', () => {
  const source = read('src/index.js');
  assert.match(source, /nativeOverride\.inputModeOptions === undefined/);
  assert.match(source, /nativeOverride\.inputModeOptions\.every\(value => allowedModes\.includes\(value\)\)/);
  assert.match(source, /!validModeOptions/);
});

test('native exam admin API rejects out-of-range error allowance and penalty overrides', () => {
  const source = read('src/index.js');
  assert.match(source, /const validScoringOverrides = \[/);
  assert.match(source, /\['errorAllowancePercentage', 0, 100, false\]/);
  assert.match(source, /\['errorRelaxationPercentage', 0, 100, false\]/);
  assert.match(source, /\['excessErrorPenaltyWords', 0, 1000, true\]/);
  assert.match(source, /!validScoringOverrides/);
});


test('native exam admin API rejects overrides that weaken code-owned editing restrictions', () => {
  const source = read('src/index.js');
  assert.match(source, /const validEditingControls = \[/);
  assert.match(source, /'backspaceRule', 'backspaceAllowed', 'deleteAllowed'/);
  assert.match(source, /nativeOverride\[key\] === undefined \|\| nativeOverride\[key\] === base\?\.\[key\]/);
  assert.match(source, /!validEditingControls/);
});

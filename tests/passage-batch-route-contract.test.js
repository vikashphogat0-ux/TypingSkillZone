import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');

test('grouped passage import is protected by both authentication and admin authorization', () => {
  assert.match(source, /app\.post\('\/api\/admin\/passages\/import-batch',\s*authMiddleware,\s*adminMiddleware,\s*zValidator\('json', passageBatchImportSchema\)/);
});

test('grouped import schema bounds profile groups and per-profile file chunks', () => {
  const schemaStart = source.indexOf('const passageBatchImportSchema');
  const schemaEnd = source.indexOf('const passageAssignmentSchema', schemaStart);
  assert.notEqual(schemaStart, -1);
  const schema = source.slice(schemaStart, schemaEnd);
  assert.match(schema, /groups:\s*z\.array/);
  assert.match(schema, /\.min\(1\)\.max\(25\)/);
  assert.match(schema, /files:\s*z\.array/);
  assert.match(schema, /\.min\(1\)\.max\(10\)/);
  assert.match(schema, /new Set\(data\.groups\.map\(\(group\) => group\.examId\)\)/);
});

test('grouped import validates approved profile and language before creating draft passages', () => {
  const routeStart = source.indexOf("app.post('/api/admin/passages/import-batch'");
  const routeEnd = source.indexOf("app.post('/api/admin/passages/bulk-status'", routeStart);
  assert.notEqual(routeStart, -1);
  const route = source.slice(routeStart, routeEnd);
  assert.match(route, /isApprovedExamProfileCode\(exam\.code\)/);
  assert.match(route, /exam\.language.*group\.language/);
  assert.match(route, /validateExamPassageRules\(exam, file\.content, fileFormat, fileConfig\)/);
  assert.match(route, /status:\s*'draft'/);
});

test('grouped import keeps passage numbering and duplicate-source checks profile scoped', () => {
  const routeStart = source.indexOf("app.post('/api/admin/passages/import-batch'");
  const routeEnd = source.indexOf("app.post('/api/admin/passages/bulk-status'", routeStart);
  const route = source.slice(routeStart, routeEnd);
  assert.match(route, /WHERE exam_id = \? AND source_sha256 = \?/);
  assert.match(route, /WHERE exam_id = \? AND passage_number = \?/);
  assert.match(route, /let nextNumber = Number\(highest\?\.last_number \|\| 0\) \+ 1/);
  assert.match(route, /groupResults\.push/);
  assert.match(route, /rejected\.push/);
});


test('same source file may produce multiple distinct passage candidates without self-deduplication', () => {
  const routeStart = source.indexOf("app.post('/api/admin/passages/import-batch'");
  const routeEnd = source.indexOf("app.post('/api/admin/passages/bulk-status'", routeStart);
  const route = source.slice(routeStart, routeEnd);
  assert.match(route, /source_sha256 = \? AND source_content = \?/);
  assert.match(route, /file\.originalContent/);
});


test('rejected candidates do not consume the next passage number', () => {
  const routeStart = source.indexOf("app.post('/api/admin/passages/import-batch'");
  const routeEnd = source.indexOf("app.post('/api/admin/passages/bulk-status'", routeStart);
  const route = source.slice(routeStart, routeEnd);
  const perFileCatch = route.slice(route.indexOf("} catch (error) {", route.indexOf("for (const [fileIndex")), route.indexOf("groupResults.push"));
  assert.match(perFileCatch, /rejected\.push/);
  assert.doesNotMatch(perFileCatch, /nextNumber\s*=/);
  assert.match(route, /created\.push\(passage\);\s*nextNumber = candidateNumber \+ 1;/);
});

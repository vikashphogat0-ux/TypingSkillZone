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


test('resumable import endpoint is admin-only and validates stable batch and candidate UUIDs', () => {
  const start = source.indexOf("app.post('/api/admin/passages/import-batch-resumable'");
  const end = source.indexOf("app.get('/api/admin/passages/import-batches/:batchId'", start);
  const route = source.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(route, /authMiddleware,\s*adminMiddleware,\s*zValidator\('json', resumablePassageBatchImportSchema\)/);
  assert.match(route, /INSERT OR IGNORE INTO passage_import_batches/);
  assert.match(route, /INSERT OR IGNORE INTO passage_import_batch_files/);
  assert.match(route, /clientFileId/);
});

test('resumable passage insert and terminal checkpoint are committed in one D1 batch', () => {
  const start = source.indexOf("app.post('/api/admin/passages/import-batch-resumable'");
  const end = source.indexOf("app.get('/api/admin/passages/import-batches/:batchId'", start);
  const route = source.slice(start, end);
  assert.match(route, /lease_until = datetime\('now', '\+5 minutes'\)/);
  assert.match(route, /INSERT INTO passages[\s\S]+SELECT[\s\S]+lease_token = \?/);
  assert.match(route, /const results = await db\.batch\(\[insertStatement, checkpointStatement\]\)/);
  assert.match(route, /status = 'imported'[\s\S]+passage_id = \(SELECT id FROM passages/);
  assert.match(route, /lease_token = NULL/);
  assert.match(route, /status = 'failed'/);
});

test('batch recovery endpoint scopes checkpoint reads to the authenticated admin', () => {
  const start = source.indexOf("app.get('/api/admin/passages/import-batches/:batchId'");
  const end = source.indexOf("app.post('/api/admin/passages/bulk-status'", start);
  const route = source.slice(start, end);
  assert.match(route, /authMiddleware, adminMiddleware/);
  assert.match(route, /WHERE batch_id = \? AND created_by = \?/);
  assert.match(route, /SELECT f\.client_file_id[\s\S]+FROM passage_import_batch_files/);
});


test('only failed candidates without a passage can be rebound to corrected source metadata', () => {
  const start = source.indexOf("app.post('/api/admin/passages/import-batch-resumable'");
  const end = source.indexOf("app.get('/api/admin/passages/import-batches/:batchId'", start);
  const route = source.slice(start, end);
  assert.match(route, /checkpointMismatch\(\) && checkpoint\?\.status === 'failed' && !checkpoint\.passage_id/);
  assert.match(route, /status = 'pending'[\s\S]+status = 'failed' AND passage_id IS NULL/);
  assert.match(route, /checkpoint\.content_fingerprint !== contentFingerprint/);
});

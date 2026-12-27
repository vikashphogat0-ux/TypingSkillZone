import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');

test('resumable batch initialization is admin-only and validates stable candidate identities', () => {
  assert.match(source, /app\.post\('\/api\/admin\/passages\/import-batches',\s*authMiddleware,\s*adminMiddleware,\s*zValidator\('json', passageImportBatchCreateSchema\)/);
  const start = source.indexOf('const passageImportBatchCreateSchema');
  const end = source.indexOf("app.post('/api/admin/passages/import-batches'", start);
  const schema = source.slice(start, end);
  assert.match(schema, /batchId: z\.string\(\)\.uuid\(\)/);
  assert.match(schema, /clientFileId: z\.string\(\)\.uuid\(\)/);
  assert.match(schema, /expectedFiles === data\.files\.length/);
  assert.match(schema, /new Set\(data\.files\.map\(\(file\) => file\.clientFileId\)\)/);
});

test('batch initialization is idempotent, owner-scoped and rejects metadata conflicts', () => {
  const start = source.indexOf("app.post('/api/admin/passages/import-batches'");
  const end = source.indexOf("app.get('/api/admin/passages/import-batches/:batchId'", start);
  const route = source.slice(start, end);
  assert.match(route, /INSERT OR IGNORE INTO passage_import_batches/);
  assert.match(route, /Number\(batch\.created_by\) !== userId/);
  assert.match(route, /different candidate count/);
  assert.match(route, /datetime\('now', '\+7 days'\)/);
  assert.match(route, /INSERT OR IGNORE INTO passage_import_batch_files/);
  assert.match(route, /already registered with different source metadata/);
  assert.match(route, /for \(let offset = 0; offset < files\.length; offset \+= 25\)/);
});

test('batch status API returns only the authenticated admin owner’s checkpoint records', () => {
  const start = source.indexOf("app.get('/api/admin/passages/import-batches/:batchId'");
  const end = source.indexOf("app.post('/api/admin/passages/import-batch'", start);
  const route = source.slice(start, end);
  assert.match(route, /authMiddleware, adminMiddleware/);
  assert.match(route, /WHERE batch_id = \? AND created_by = \?/);
  assert.match(route, /passage_import_batch_files WHERE batch_id = \?/);
  assert.match(route, /client_file_id/);
  assert.match(route, /error_message/);
});

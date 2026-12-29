import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('resumable import checkpoints are additive and retain ownership and passage references', async () => {
  const migration = await read('../migrations/0036_resumable_passage_import_batches.sql');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS passage_import_batches/);
  assert.match(migration, /created_by INTEGER NOT NULL/);
  assert.match(migration, /expires_at TEXT NOT NULL/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS passage_import_batch_files/);
  assert.match(migration, /UNIQUE \(batch_id, client_file_id\)/);
  assert.match(migration, /status IN \('pending','processing','imported','skipped','failed'\)/);
  assert.match(migration, /FOREIGN KEY \(passage_id\) REFERENCES passages\(id\)/);
});

test('resumable import route requires admin auth and stable UUID identities', async () => {
  const source = await read('../src/index.js');
  assert.match(source, /app\.post\('\/api\/admin\/passages\/import-batch-resumable', authMiddleware, adminMiddleware/);
  assert.match(source, /batchId: z\.string\(\)\.uuid\(\)/);
  assert.match(source, /clientFileId: z\.string\(\)\.uuid\(\)/);
  assert.match(source, /Candidate IDs must be unique within each profile request/);
});

test('passage insert and imported checkpoint are committed in one D1 batch', async () => {
  const source = await read('../src/index.js');
  const start = source.indexOf("app.post('/api/admin/passages/import-batch-resumable'");
  const end = source.indexOf("app.get('/api/admin/passages/import-batches/:batchId'", start);
  const route = source.slice(start, end);
  assert.match(route, /UPDATE passage_import_batch_files SET status = 'processing'/);
  assert.match(route, /lease_until <= datetime\('now'\)/);
  assert.match(route, /await db\.batch\(\[insertStatement, checkpointStatement\]\)/);
  assert.match(route, /status = 'imported', passage_id = \(SELECT id FROM passages/);
  assert.match(route, /let claimed = false/);
  assert.match(route, /claimed = true/);
  assert.match(route, /if \(claimed\)/);
  assert.match(route, /status = 'failed'/);
});

test('checkpoint status endpoint is scoped to the authenticated admin owner', async () => {
  const source = await read('../src/index.js');
  const start = source.indexOf("app.get('/api/admin/passages/import-batches/:batchId'");
  const end = source.indexOf("app.post('/api/admin/passages/bulk-status'", start);
  const route = source.slice(start, end);
  assert.match(route, /authMiddleware, adminMiddleware/);
  assert.match(route, /WHERE batch_id = \? AND created_by = \?/);
  assert.match(route, /FROM passage_import_batch_files f LEFT JOIN passages p ON p.id = f.passage_id WHERE f.batch_id = [?]/);
});

test('browser draft storage uses IndexedDB and restores server-verified import state', async () => {
  const store = await read('../src/components/passage-import-draft-store.js');
  const ui = await read('../src/components/admin-passages.js');
  assert.match(store, /indexedDB\.open/);
  assert.match(store, /savePassageImportDraft/);
  assert.match(ui, /savePassageImportDraft, loadPassageImportDraft, clearPassageImportDraft/);
  assert.match(ui, /restoreImportDraft/);
  assert.match(ui, /import-batches\//);
  assert.match(ui, /import-batch-resumable/);
  assert.match(ui, /clientFileId:secureId\(\)/);
  assert.match(ui, /Already-imported candidates were removed from the retry queue/);
});

test('full batch limits do not block idempotent re-registration of existing candidates', async () => {
  const migration = await read('../migrations/0036_resumable_passage_import_batches.sql');
  assert.match(migration, /expected_files FROM passage_import_batches WHERE batch_id = NEW\.batch_id\) >= 500[\s\S]*?NOT EXISTS/);
  assert.match(migration, /WHERE batch_id = NEW\.batch_id AND client_file_id = NEW\.client_file_id/);
});

test('expired import claims cannot overwrite or commit over a newer worker lease', async () => {
  const migration = await read('../migrations/0036_resumable_passage_import_batches.sql');
  const source = await read('../src/index.js');
  assert.match(migration, /lease_token TEXT/);
  const start = source.indexOf("app.post('/api/admin/passages/import-batch-resumable'");
  const end = source.indexOf("app.get('/api/admin/passages/import-batches/:batchId'", start);
  const route = source.slice(start, end);
  assert.match(route, /const leaseToken = crypto\.randomUUID\(\)/);
  assert.match(route, /lease_token = \?/);
  assert.match(route, /WHERE batch_id = \? AND client_file_id = \? AND lease_token = \?/);
});

test('batch remains processing while any candidate is pending or actively leased', async () => {
  const source = await read('../src/index.js');
  const start = source.indexOf("app.post('/api/admin/passages/import-batch-resumable'");
  const end = source.indexOf("app.get('/api/admin/passages/import-batches/:batchId'", start);
  const route = source.slice(start, end);
  assert.match(route, /status IN \('pending','processing'\).*AS active/);
  assert.match(route, /Number\(checkpointState\?\.active \|\| 0\) > 0 \? 'processing'/);
  assert.match(route, /Number\(checkpointState\?\.failed \|\| 0\) > 0 \? 'failed'/);
});

test('expired batch retry reconciles completed checkpoints before assigning new candidate IDs', async () => {
  const ui = await read('../src/components/admin-passages.js');
  const start = ui.indexOf('async function savePassages');
  const end = ui.indexOf('function statusPill', start);
  const save = ui.slice(start, end);
  assert.match(save, /if\(error\.status===410\)/);
  assert.match(save, /api\('\/api\/admin\/passages\/import-batches\//);
  assert.match(save, /filter\(file=>\['imported','skipped'\]\.includes\(file\.status\)\)/);
  assert.match(save, /const pendingCandidates=candidates\.filter/);
  assert.match(save, /pendingCandidates\.forEach\(item=>\{item\.clientFileId=secureId\(\)/);
  assert.match(save, /batchExpired=true/);
});

test('local review queues restore even before a server batch has been created', async () => {
  const ui = await read('../src/components/admin-passages.js');
  const start = ui.indexOf('async function restoreImportDraft');
  const end = ui.indexOf('const cur', start);
  const restore = ui.slice(start, end);
  assert.match(restore, /if\(!draft\?\.queue\?\.length\)return/);
  assert.match(restore, /if\(!draft\.batchId\)\{(?:importBatchId=null;)?updateQueue\(\);return;\}/);
});

test('browser import drafts are isolated by authenticated admin identity', async () => {
  const store = await read('../src/components/passage-import-draft-store.js');
  const ui = await read('../src/components/admin-passages.js');
  assert.match(store, /draftKey=ownerId=>'admin:'\+String\(ownerId\|\|'unknown'\)/);
  assert.match(store, /savePassageImportDraft\(batchId,queue,ownerId\)/);
  assert.match(store, /loadPassageImportDraft\(ownerId\)/);
  assert.match(store, /clearPassageImportDraft\(ownerId\)/);
  assert.match(ui, /const draftOwnerId=\(\(\)=>/);
  assert.match(ui, /savePassageImportDraft\(importBatchId,queue,draftOwnerId\)/);
});

test('Passage Studio library and source-version actions surface rejected API operations in the page', async () => {
  const ui = await read('../src/components/admin-passages.js');
  assert.match(ui, /const btn=\(label,fn,cls='btn-outline'\)=>\{[\s\S]*?result\.catch\(error=>msg\(error\.message/);
  assert.match(ui, /restore\.addEventListener\('click',async\(\)=>\{try\{/);
  assert.match(ui, /catch\(error\)\{msg\(error\.message\|\|'Unable to restore this source version\.'/);
});

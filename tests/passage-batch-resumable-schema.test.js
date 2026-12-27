import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(new URL('../migrations/0036_resumable_passage_import_batches.sql', import.meta.url), 'utf8');

test('resumable import migration creates owner-scoped durable batches', () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS passage_import_batches/);
  assert.match(migration, /batch_id TEXT PRIMARY KEY/);
  assert.match(migration, /created_by INTEGER NOT NULL/);
  assert.match(migration, /FOREIGN KEY \(created_by\) REFERENCES users\(id\)/);
  assert.match(migration, /expected_files INTEGER NOT NULL CHECK \(expected_files BETWEEN 1 AND 1000\)/);
  assert.match(migration, /expires_at TEXT NOT NULL/);
});

test('resumable import migration has a unique stable candidate key per batch', () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS passage_import_batch_files/);
  assert.match(migration, /client_file_id TEXT NOT NULL/);
  assert.match(migration, /UNIQUE \(batch_id, client_file_id\)/);
  assert.match(migration, /FOREIGN KEY \(batch_id\) REFERENCES passage_import_batches\(batch_id\) ON DELETE CASCADE/);
});

test('checkpoint states and passage references are constrained', () => {
  assert.match(migration, /'pending','processing','completed','partial','failed','expired'/);
  assert.match(migration, /'pending','imported','skipped','failed'/);
  assert.match(migration, /FOREIGN KEY \(passage_id\) REFERENCES passages\(id\) ON DELETE SET NULL/);
  assert.match(migration, /idx_passage_import_batch_files_status/);
});

test('D1 checkpoint schema stores no source passage body or binary payload', () => {
  assert.doesNotMatch(migration, /original_content|source_content|blob|base64_payload/i);
  assert.match(migration, /source_sha256 TEXT/);
  assert.match(migration, /source_filename TEXT NOT NULL/);
});

test('passage records have a unique server-enforced batch and candidate identity', () => {
  assert.match(migration, /ALTER TABLE passages ADD COLUMN import_batch_id TEXT/);
  assert.match(migration, /ALTER TABLE passages ADD COLUMN import_file_id TEXT/);
  assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS idx_passages_import_identity/);
  assert.match(migration, /ON passages\(import_batch_id, import_file_id\)/);
  assert.match(migration, /WHERE import_batch_id IS NOT NULL AND import_file_id IS NOT NULL/);
});

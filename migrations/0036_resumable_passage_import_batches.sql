-- Durable checkpoints for resumable Passage Studio imports.
-- Source file bytes remain in the browser's IndexedDB; D1 stores only bounded
-- metadata and the authoritative per-candidate import outcome.
CREATE TABLE IF NOT EXISTS passage_import_batches (
  batch_id TEXT PRIMARY KEY,
  created_by INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','processing','completed','partial','failed','expired')),
  expected_files INTEGER NOT NULL CHECK (expected_files BETWEEN 1 AND 1000),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_passage_import_batches_owner_updated
  ON passage_import_batches(created_by, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_passage_import_batches_expiry
  ON passage_import_batches(expires_at, status);

CREATE TABLE IF NOT EXISTS passage_import_batch_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id TEXT NOT NULL,
  client_file_id TEXT NOT NULL,
  exam_id INTEGER,
  source_filename TEXT NOT NULL,
  source_sha256 TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','imported','skipped','failed')),
  passage_id INTEGER,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (batch_id) REFERENCES passage_import_batches(batch_id) ON DELETE CASCADE,
  FOREIGN KEY (exam_id) REFERENCES examinations(id) ON DELETE SET NULL,
  FOREIGN KEY (passage_id) REFERENCES passages(id) ON DELETE SET NULL,
  UNIQUE (batch_id, client_file_id)
);

CREATE INDEX IF NOT EXISTS idx_passage_import_batch_files_status
  ON passage_import_batch_files(batch_id, status, id);

CREATE INDEX IF NOT EXISTS idx_passage_import_batch_files_passage
  ON passage_import_batch_files(passage_id);

-- A passage row itself carries the idempotency key. This closes the crash window
-- between passage creation and checkpoint status updates.
ALTER TABLE passages ADD COLUMN import_batch_id TEXT;
ALTER TABLE passages ADD COLUMN import_file_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_passages_import_identity
  ON passages(import_batch_id, import_file_id)
  WHERE import_batch_id IS NOT NULL AND import_file_id IS NOT NULL;

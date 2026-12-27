-- Durable checkpoints for resumable Passage Studio imports.
-- Source bytes remain in browser IndexedDB; D1 stores bounded metadata and outcomes.
CREATE TABLE IF NOT EXISTS passage_import_batches (
  batch_id TEXT PRIMARY KEY,
  created_by INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','processing','completed','partial','failed','expired')),
  expected_files INTEGER NOT NULL DEFAULT 0 CHECK (expected_files BETWEEN 0 AND 500),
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
  content_fingerprint TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','processing','imported','skipped','failed')),
  passage_id INTEGER,
  error_message TEXT,
  lease_until TEXT,
  lease_token TEXT,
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

-- Keep expected candidate counts correct under retries and concurrent requests.
CREATE TRIGGER IF NOT EXISTS trg_passage_import_batch_files_limit
BEFORE INSERT ON passage_import_batch_files
WHEN (SELECT expected_files FROM passage_import_batches WHERE batch_id = NEW.batch_id) >= 500
  AND NOT EXISTS (
    SELECT 1 FROM passage_import_batch_files
    WHERE batch_id = NEW.batch_id AND client_file_id = NEW.client_file_id
  )
  AND NOT EXISTS (
    SELECT 1 FROM passage_import_batch_files
    WHERE batch_id = NEW.batch_id AND client_file_id = NEW.client_file_id
  )
BEGIN
  SELECT RAISE(ABORT, 'Import batch candidate limit of 500 exceeded.');
END;

CREATE TRIGGER IF NOT EXISTS trg_passage_import_batch_files_count
AFTER INSERT ON passage_import_batch_files
BEGIN
  UPDATE passage_import_batches
  SET expected_files = expected_files + 1, updated_at = datetime('now')
  WHERE batch_id = NEW.batch_id;
END;

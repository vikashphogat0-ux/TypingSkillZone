-- Additive D1 migration: persisted passage library and examination-level typing rules.
-- This migration preserves all existing users, profiles, sessions and results.

ALTER TABLE examinations ADD COLUMN evaluation_mode TEXT NOT NULL DEFAULT 'character';
ALTER TABLE examinations ADD COLUMN error_penalty REAL NOT NULL DEFAULT 1;
ALTER TABLE examinations ADD COLUMN max_errors INTEGER;
ALTER TABLE examinations ADD COLUMN backspace_allowed INTEGER NOT NULL DEFAULT 1;
ALTER TABLE examinations ADD COLUMN delete_allowed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE examinations ADD COLUMN arrow_keys_allowed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE examinations ADD COLUMN paste_disabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE examinations ADD COLUMN show_errors_live INTEGER NOT NULL DEFAULT 1;
ALTER TABLE examinations ADD COLUMN passage_format TEXT NOT NULL DEFAULT 'continuous';
ALTER TABLE examinations ADD COLUMN input_mode TEXT NOT NULL DEFAULT 'paper-to-screen';

CREATE TABLE IF NOT EXISTS passages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_id INTEGER NOT NULL,
  passage_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  language TEXT NOT NULL,
  format TEXT NOT NULL DEFAULT 'continuous',
  difficulty TEXT NOT NULL DEFAULT 'standard',
  word_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  display_order INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (exam_id) REFERENCES examinations(id),
  FOREIGN KEY (created_by) REFERENCES users(id),
  UNIQUE (exam_id, passage_number)
);

CREATE INDEX IF NOT EXISTS idx_passages_exam_status_order
  ON passages (exam_id, status, display_order, passage_number);

CREATE INDEX IF NOT EXISTS idx_passages_language_status
  ON passages (language, status);

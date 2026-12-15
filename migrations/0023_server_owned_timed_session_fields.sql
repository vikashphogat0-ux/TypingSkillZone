-- Add server-owned attempt mode and first-typing timestamp to practice sessions.
-- Existing rows remain intact and are marked legacy; no historical start times
-- are reinterpreted and no student, passage, session or result rows are deleted.
ALTER TABLE practice_sessions
  ADD COLUMN attempt_mode TEXT NOT NULL DEFAULT 'legacy'
  CHECK (attempt_mode IN ('exam', 'mock', 'practice', 'legacy'));

ALTER TABLE practice_sessions
  ADD COLUMN typing_started_at TEXT;

-- Existing sessions deliberately retain NULL typing_started_at. Their original
-- started_at value records session preparation, not necessarily first input.

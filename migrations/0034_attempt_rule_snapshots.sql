-- Preserve the exact passage text and examination rules used by each new attempt.
-- Existing sessions are left untouched; their legacy reporting fallback remains available.
ALTER TABLE practice_sessions ADD COLUMN reference_text_snapshot TEXT;
ALTER TABLE practice_sessions ADD COLUMN passage_language_snapshot TEXT;
ALTER TABLE practice_sessions ADD COLUMN attempt_rules_snapshot TEXT;

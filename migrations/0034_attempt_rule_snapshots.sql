-- Preserve the exact passage language and examination rules used by each new attempt.
-- reference_text_snapshot is part of the pre-existing production schema and is included in schema.sql.
-- Existing sessions are left untouched; their legacy reporting fallback remains available.
ALTER TABLE practice_sessions ADD COLUMN passage_language_snapshot TEXT;
ALTER TABLE practice_sessions ADD COLUMN attempt_rules_snapshot TEXT;

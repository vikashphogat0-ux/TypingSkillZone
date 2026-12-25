-- Preserve source format metadata in every recoverable Passage Studio source snapshot.
ALTER TABLE passage_source_versions ADD COLUMN source_format TEXT;

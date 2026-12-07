-- Additive result/session linkage for persistent, per-attempt typing analysis.
-- Existing sessions and historical results remain intact; legacy results keep a NULL session link.
ALTER TABLE practice_sessions ADD COLUMN input_metrics TEXT;
ALTER TABLE results ADD COLUMN practice_session_id INTEGER REFERENCES practice_sessions(id);

CREATE INDEX IF NOT EXISTS idx_results_practice_session
  ON results(practice_session_id);

-- A practice session may produce only one saved result, even under concurrent requests.
-- Existing production data was checked for duplicates before introducing this constraint.
CREATE UNIQUE INDEX IF NOT EXISTS idx_results_practice_session_unique
  ON results(practice_session_id) WHERE practice_session_id IS NOT NULL;

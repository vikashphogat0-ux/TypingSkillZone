-- Additive performance indexes for hot read queries (idempotent).
-- Safe for existing D1 databases; verified against schema.sql.

-- Keyset pagination & history queries on GET /api/results
CREATE INDEX IF NOT EXISTS idx_results_student_created_id
  ON results(student_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_results_student_profile_created_id
  ON results(student_id, examination_profile_id, created_at DESC, id DESC);

-- Practice session lookups by student, profile, and recency
CREATE INDEX IF NOT EXISTS idx_practice_sessions_student_profile_started
  ON practice_sessions(student_id, exam_profile_id, started_at DESC);

-- Active student profile lookups by user and exam
CREATE INDEX IF NOT EXISTS idx_student_profiles_user_exam_status
  ON student_profiles(user_id, exam_id, status);

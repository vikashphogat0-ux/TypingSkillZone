-- Additive Passage Studio upgrade. Existing passages and historical results are retained.
-- Existing formatted content is copied into source_content as its initial source snapshot.

ALTER TABLE passages ADD COLUMN source_content TEXT;
UPDATE passages SET source_content = content WHERE source_content IS NULL;
ALTER TABLE passages ADD COLUMN source_filename TEXT;
ALTER TABLE passages ADD COLUMN source_mime_type TEXT;
ALTER TABLE passages ADD COLUMN source_sha256 TEXT;
ALTER TABLE passages ADD COLUMN source_format TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE passages ADD COLUMN month INTEGER;
ALTER TABLE passages ADD COLUMN year INTEGER;
ALTER TABLE passages ADD COLUMN character_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE passages ADD COLUMN paragraph_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE passages ADD COLUMN estimated_duration_seconds INTEGER;
ALTER TABLE passages ADD COLUMN formatter_config TEXT NOT NULL DEFAULT '{}';
ALTER TABLE passages ADD COLUMN scheduled_at TEXT;
ALTER TABLE passages ADD COLUMN published_at TEXT;
ALTER TABLE passages ADD COLUMN source_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE passages ADD COLUMN source_reviewed_at TEXT;

UPDATE passages
SET character_count = length(content),
    paragraph_count = CASE
      WHEN trim(content) = '' THEN 0
      ELSE length(content) - length(replace(content, char(10), '')) + 1
    END
WHERE character_count = 0;

CREATE INDEX IF NOT EXISTS idx_passages_exam_month_year
  ON passages(exam_id, year, month, passage_number);
CREATE INDEX IF NOT EXISTS idx_passages_scheduled
  ON passages(status, scheduled_at);

CREATE TABLE IF NOT EXISTS passage_source_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  passage_id INTEGER NOT NULL,
  version_number INTEGER NOT NULL,
  source_content TEXT NOT NULL,
  source_filename TEXT,
  source_mime_type TEXT,
  source_sha256 TEXT,
  change_reason TEXT NOT NULL,
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (passage_id) REFERENCES passages(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id),
  UNIQUE(passage_id, version_number)
);
CREATE INDEX IF NOT EXISTS idx_passage_source_versions_passage
  ON passage_source_versions(passage_id, version_number DESC);

CREATE TABLE IF NOT EXISTS student_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  group_type TEXT NOT NULL DEFAULT 'group' CHECK(group_type IN ('group','batch')),
  institute_id INTEGER,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY(institute_id) REFERENCES institutes(id),
  FOREIGN KEY(created_by) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_student_groups_institute_type
  ON student_groups(institute_id, group_type, status);

CREATE TABLE IF NOT EXISTS student_group_members (
  group_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  added_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(group_id, user_id),
  FOREIGN KEY(group_id) REFERENCES student_groups(id) ON DELETE CASCADE,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(added_by) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_student_group_members_user
  ON student_group_members(user_id, group_id);

CREATE TABLE IF NOT EXISTS institute_memberships (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  institute_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  batch_name TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  added_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY(institute_id) REFERENCES institutes(id) ON DELETE CASCADE,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(added_by) REFERENCES users(id),
  UNIQUE(institute_id, user_id, batch_name)
);
CREATE INDEX IF NOT EXISTS idx_institute_memberships_user
  ON institute_memberships(user_id, status, institute_id);
CREATE INDEX IF NOT EXISTS idx_institute_memberships_batch
  ON institute_memberships(institute_id, batch_name, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_institute_memberships_unique_batch
  ON institute_memberships(institute_id, user_id, COALESCE(batch_name, ''));

CREATE TABLE IF NOT EXISTS passage_assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  passage_id INTEGER NOT NULL,
  target_type TEXT NOT NULL CHECK(target_type IN ('student','profile','exam','institute','batch','group','plan')),
  target_id TEXT NOT NULL,
  starts_at TEXT,
  ends_at TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY(passage_id) REFERENCES passages(id) ON DELETE CASCADE,
  FOREIGN KEY(created_by) REFERENCES users(id),
  UNIQUE(passage_id, target_type, target_id)
);
CREATE INDEX IF NOT EXISTS idx_passage_assignments_passage
  ON passage_assignments(passage_id, status);
CREATE INDEX IF NOT EXISTS idx_passage_assignments_target
  ON passage_assignments(target_type, target_id, status);

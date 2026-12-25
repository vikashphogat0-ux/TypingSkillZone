-- D1 schema for Typing Skill Zone.
-- Use only for a new local database. Production schema changes must be
-- introduced through reviewed, additive migrations; never rerun this file
-- against production as a routine deployment step.

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  email_verification_token TEXT,
  role TEXT DEFAULT 'USER',
  status TEXT DEFAULT 'pending',
  last_login_at TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS examinations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  language TEXT NOT NULL,
  keyboard TEXT NOT NULL,
  duration_minutes INTEGER DEFAULT 10,
  passing_wpm INTEGER DEFAULT 30,
  passing_accuracy REAL DEFAULT 90,
  evaluation_mode TEXT NOT NULL DEFAULT 'character',
  error_penalty REAL NOT NULL DEFAULT 1,
  max_errors INTEGER,
  backspace_allowed INTEGER NOT NULL DEFAULT 1,
  delete_allowed INTEGER NOT NULL DEFAULT 0,
  arrow_keys_allowed INTEGER NOT NULL DEFAULT 0,
  paste_disabled INTEGER NOT NULL DEFAULT 1,
  show_errors_live INTEGER NOT NULL DEFAULT 1,
  passage_format TEXT NOT NULL DEFAULT 'continuous',
  input_mode TEXT NOT NULL DEFAULT 'paper-to-screen',
  status TEXT DEFAULT 'active',
  display_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS student_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  exam_id INTEGER NOT NULL,
  language TEXT NOT NULL,
  keyboard TEXT NOT NULL,
  priority INTEGER DEFAULT 1,
  qualification TEXT,
  progress INTEGER DEFAULT 0,
  status TEXT DEFAULT 'active',
  plan TEXT DEFAULT 'free',
  profile_completion INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (exam_id) REFERENCES examinations(id)
);

CREATE TABLE IF NOT EXISTS practice_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL,
  exam_profile_id INTEGER NOT NULL,
  passage_id INTEGER NOT NULL,
  passage_number INTEGER NOT NULL,
  gross_wpm REAL DEFAULT 0,
  net_wpm REAL DEFAULT 0,
  accuracy REAL DEFAULT 0,
  total_errors INTEGER DEFAULT 0,
  typed_text TEXT,
  reference_text_snapshot TEXT,
  input_metrics TEXT,
  started_at TEXT NOT NULL,
  last_activity_at TEXT,
  ended_at TEXT,
  status TEXT DEFAULT 'active',
  FOREIGN KEY (student_id) REFERENCES users(id),
  FOREIGN KEY (exam_profile_id) REFERENCES student_profiles(id)
);

CREATE TABLE IF NOT EXISTS results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL,
  examination_profile_id INTEGER NOT NULL,
  examination_code TEXT NOT NULL,
  passage_id INTEGER NOT NULL,
  passage_number INTEGER NOT NULL,
  gross_wpm REAL NOT NULL,
  net_wpm REAL NOT NULL,
  accuracy REAL NOT NULL,
  total_errors INTEGER NOT NULL,
  qualification TEXT NOT NULL,
  time_taken INTEGER NOT NULL,
  source TEXT DEFAULT 'mock',
  practice_session_id INTEGER REFERENCES practice_sessions(id),
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (student_id) REFERENCES users(id),
  FOREIGN KEY (examination_profile_id) REFERENCES student_profiles(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_results_practice_session_unique
  ON results(practice_session_id) WHERE practice_session_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS institutes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  admin_name TEXT NOT NULL,
  admin_email TEXT NOT NULL,
  admin_phone TEXT,
  email TEXT,
  phone TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  pincode TEXT,
  plan TEXT DEFAULT 'basic',
  settings TEXT,
  status TEXT DEFAULT 'active',
  registered_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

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

CREATE INDEX IF NOT EXISTS idx_passages_exam_status_order ON passages (exam_id, status, display_order, passage_number);
CREATE INDEX IF NOT EXISTS idx_passages_language_status ON passages (language, status);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_student_profiles_user ON student_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_practice_sessions_student ON practice_sessions(student_id);
CREATE INDEX IF NOT EXISTS idx_results_student ON results(student_id);
CREATE INDEX IF NOT EXISTS idx_institutes_code ON institutes(code);

INSERT OR IGNORE INTO examinations
(code, name, language, keyboard, duration_minutes, passing_wpm, passing_accuracy, display_order, status)
VALUES
('SSC_CGL', 'SSC CGL', 'English', 'QWERTY', 10, 35, 90, 1, 'active'),
('SSC_CGL_HINDI', 'SSC CGL Hindi', 'Hindi', 'INSCRIPT', 10, 30, 90, 2, 'active'),
('IBPS_PO', 'IBPS PO', 'English', 'QWERTY', 10, 35, 90, 3, 'active'),
('RRB_NTPC', 'RRB NTPC', 'English', 'QWERTY', 10, 30, 90, 4, 'active'),
('HIGH_COURT', 'High Court LDC', 'English', 'QWERTY', 10, 40, 95, 5, 'active');

-- Role-based authorization tables for a fresh local D1 database.
CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  is_system INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS permissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS role_permissions (
  role_id INTEGER NOT NULL,
  permission_id INTEGER NOT NULL,
  PRIMARY KEY(role_id, permission_id),
  FOREIGN KEY(role_id) REFERENCES roles(id) ON DELETE CASCADE,
  FOREIGN KEY(permission_id) REFERENCES permissions(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS user_roles (
  user_id INTEGER NOT NULL,
  role_id INTEGER NOT NULL,
  assigned_by INTEGER,
  assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(user_id, role_id),
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(role_id) REFERENCES roles(id) ON DELETE CASCADE,
  FOREIGN KEY(assigned_by) REFERENCES users(id)
);
INSERT OR IGNORE INTO roles(code,name,description) VALUES
('SUPER_ADMIN','Super Admin','Full system control'),
('ADMIN','Admin','Platform administration'),
('EXAM_MANAGER','Examination Manager','Manage examination configuration'),
('PASSAGE_MANAGER','Passage Manager','Manage passages and distribution'),
('RESULT_MANAGER','Result Manager','Review examination results'),
('STUDENT_SUPPORT','Student Support','Support student accounts'),
('INSTITUTE_MANAGER','Institute Manager','Manage institute operations'),
('USER','Student','Student portal access');
INSERT OR IGNORE INTO permissions(code,description) VALUES
('students.read','View student records'),
('students.write','Manage student records'),
('students.suspend','Suspend and reactivate student accounts'),
('exams.read','View examination profiles'),
('exams.write','Manage examination profiles and rules'),
('passages.read','View passage library'),
('passages.write','Create and format passages'),
('passages.publish','Publish and unpublish passages'),
('passages.assign','Assign passages'),
('results.read','View results'),
('results.manage','Manage result review workflows'),
('institutes.read','View institutes'),
('institutes.write','Manage institutes and batches'),
('subscriptions.read','View subscription records'),
('subscriptions.write','Manage subscription plans'),
('payments.read','View payment records'),
('notifications.write','Send notifications'),
('roles.write','Manage roles and permissions'),
('roles.read','View roles and their permission assignments'),
('content.write','Manage public content'),
('settings.write','Manage system settings'),
('audit.read','View audit logs');
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.code='SUPER_ADMIN';
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='ADMIN' AND p.code NOT IN ('roles.write','settings.write','audit.read');
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.code='ADMIN' AND p.code='roles.read';
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='EXAM_MANAGER' AND p.code IN ('exams.read','exams.write');
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='PASSAGE_MANAGER' AND p.code IN ('exams.read','passages.read','passages.write','passages.publish','passages.assign');
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='RESULT_MANAGER' AND p.code IN ('exams.read','results.read','results.manage');
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='STUDENT_SUPPORT' AND p.code IN ('exams.read','students.read','students.write','students.suspend');
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='INSTITUTE_MANAGER' AND p.code IN ('exams.read','institutes.read','institutes.write','students.read');

-- Authentication sessions and standalone token records.
CREATE TABLE IF NOT EXISTS user_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  token_id TEXT NOT NULL UNIQUE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  ip_address TEXT,
  user_agent TEXT,
  remember_me INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_active ON user_sessions(user_id, expires_at, revoked_at);
CREATE TABLE IF NOT EXISTS email_verifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_email_verifications_user ON email_verifications(user_id, expires_at);
CREATE TABLE IF NOT EXISTS password_resets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets(user_id, expires_at);

-- Student personal profile fields; safe additive migration.
ALTER TABLE users ADD COLUMN mobile TEXT;
ALTER TABLE users ADD COLUMN date_of_birth TEXT;
ALTER TABLE users ADD COLUMN gender TEXT;
ALTER TABLE users ADD COLUMN state TEXT;
ALTER TABLE users ADD COLUMN district TEXT;
ALTER TABLE users ADD COLUMN address TEXT;
CREATE INDEX IF NOT EXISTS idx_users_mobile ON users(mobile);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_mobile_unique ON users(mobile) WHERE mobile IS NOT NULL AND mobile <> '';

-- Role-permission defaults for the current admin workflow.
INSERT OR IGNORE INTO permissions(code,description)
VALUES ('roles.read','View roles and their permission assignments');
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='EXAM_MANAGER' AND p.code IN ('exams.read','exams.write');
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='PASSAGE_MANAGER' AND p.code IN ('passages.read','passages.write','passages.publish','passages.assign','exams.read');
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='RESULT_MANAGER' AND p.code IN ('results.read','results.manage');
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='STUDENT_SUPPORT' AND p.code IN ('students.read','students.write','students.suspend');
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='INSTITUTE_MANAGER' AND p.code IN ('institutes.read','institutes.write','students.read');

-- Administrative audit log with server-generated actor, action and request context.
CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_user_id INTEGER,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  before_data TEXT,
  after_data TEXT,
  ip_address TEXT,
  user_agent TEXT,
  correlation_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (actor_user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_admin_audit_actor_date ON admin_audit_logs(actor_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_admin_audit_resource ON admin_audit_logs(resource_type, resource_id, created_at);

-- Consistent default permission grants for the current D1 bootstrap schema.
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='SUPER_ADMIN';

INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='ADMIN' AND p.code='roles.read';

INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code IN ('EXAM_MANAGER','PASSAGE_MANAGER','RESULT_MANAGER','STUDENT_SUPPORT','INSTITUTE_MANAGER')
AND p.code='exams.read';

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_mobile_unique
  ON users(mobile) WHERE mobile IS NOT NULL AND mobile <> '';

ALTER TABLE users ADD COLUMN terms_accepted_at TEXT;
ALTER TABLE users ADD COLUMN referral_code TEXT;
ALTER TABLE users ADD COLUMN marketing_opt_in INTEGER NOT NULL DEFAULT 0;

INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code IN ('ADMIN','EXAM_MANAGER','PASSAGE_MANAGER','RESULT_MANAGER','STUDENT_SUPPORT','INSTITUTE_MANAGER')
AND p.code='roles.read';


-- Passage Studio extension for fresh local databases.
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
  source_format TEXT,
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

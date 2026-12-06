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
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (student_id) REFERENCES users(id),
  FOREIGN KEY (examination_profile_id) REFERENCES student_profiles(id)
);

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

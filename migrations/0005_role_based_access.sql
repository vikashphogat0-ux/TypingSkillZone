-- Additive role-based access control tables and defaults.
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
('content.write','Manage public content'),
('settings.write','Manage system settings'),
('audit.read','View audit logs');
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.code='SUPER_ADMIN';
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='ADMIN' AND p.code NOT IN ('roles.write','settings.write','audit.read');

-- Role portal entry and specialist default permissions.
INSERT OR IGNORE INTO permissions(code,description) VALUES ('roles.read','View roles and their permission assignments');
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.code='ADMIN' AND p.code='roles.read';
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.code='SUPER_ADMIN';
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code IN ('EXAM_MANAGER','PASSAGE_MANAGER','RESULT_MANAGER','STUDENT_SUPPORT','INSTITUTE_MANAGER') AND p.code='exams.read';
INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.code='SUPER_ADMIN';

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

INSERT OR IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code IN ('ADMIN','EXAM_MANAGER','PASSAGE_MANAGER','RESULT_MANAGER','STUDENT_SUPPORT','INSTITUTE_MANAGER')
AND p.code='roles.read';

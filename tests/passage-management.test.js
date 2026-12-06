import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/index.js';
import { signJWT } from '../src/middleware/auth.js';

const secret = 'test-secret-that-is-long-enough-for-hmac-256';

function passageDb(options = {}) {
  const state = { statements: [], inserts: [], user: options.user || { id: 7, role: 'ADMIN', status: 'active' } };
  return {
    state,
    prepare(sql) {
      const statement = {
        values: [],
        bind(...values) {
          this.values = values;
          state.statements.push({ sql, values });
          return this;
        },
        async first() {
          if (sql.includes('FROM roles r JOIN role_permissions')) {
            if (options.permission === null || state.user.role !== 'ADMIN' || (this.values[1] === 'roles.write' && !options.allowRoleWrite) || this.values[1] === 'audit.read') return null;
            return { code: this.values[1] };
          }
          if (sql.includes('FROM user_sessions WHERE token_id = ?')) return { id: 99 };
          if (sql.includes('SELECT id, role, status FROM users WHERE id = ?')) return state.user;
          if (sql.includes('SELECT id, language FROM examinations') || sql.includes('SELECT id, language, keyboard FROM examinations')) return options.exam ?? { id: 2, language: 'English', keyboard: 'QWERTY' };
          if (sql.includes('SELECT id FROM student_profiles WHERE user_id = ? AND exam_id = ?')) return options.existingProfile ?? null;
          if (sql.includes('SELECT id, exam_id FROM student_profiles')) return Object.hasOwn(options, 'profile') ? options.profile : { id: 5, exam_id: 2 };
          if (sql.includes('SELECT id, passage_number FROM passages WHERE id = ? AND exam_id = ?')) return Object.hasOwn(options, 'passage') ? options.passage : { id: 10, passage_number: 1 };
          if (sql.includes('SELECT sp.id AS profile_id')) return Object.hasOwn(options, 'profile') ? options.profile : { profile_id: 5, exam_id: 2 };
          if (sql.includes('SELECT p.*, e.language AS exam_language')) return options.currentPassage ?? { id: 10, language: 'English', exam_language: 'English' };
          if (sql.includes('SELECT * FROM passages WHERE id = ?')) return options.savedPassage ?? { id: 10, passage_number: 1, title: 'A saved passage' };
          if (sql.includes('SELECT (SELECT COUNT(*) FROM users)')) return options.counts ?? { users: 3, active_users: 2, pending_users: 1, examinations: 5, active_examinations: 5, institutes: 0, passages: 4, published_passages: 2, results: 8 };
          return null;
        },
        async run() {
          if (sql.includes('INSERT INTO passages')) state.inserts.push({ sql, values: this.values });
          if (sql.includes('INSERT INTO practice_sessions')) state.inserts.push({ sql, values: this.values });
          return { meta: { changes: 1, last_row_id: 10 } };
        },
        async all() {
          if (sql.includes('GROUP BY role')) return { results: [{ role: 'ADMIN', user_count: 1 }, { role: 'USER', user_count: 2 }] };
          return { results: [] };
        }
      };
      return statement;
    }
  };
}

async function request(path, options = {}, db = passageDb(), userId = 7) {
  const token = await signJWT({ userId, jti: 'passage-test-session-012345678901234567890123' }, secret);
  return app.request(path, {
    ...options,
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  }, {
    DB: db,
    JWT_SECRET: secret,
    FRONTEND_URL: 'https://typingskillzone.in'
  });
}

test('student profile creation rejects a language or keyboard that differs from the exam', async () => {
  const db = passageDb();
  const response = await request('/api/student/profiles', {
    method: 'POST',
    body: JSON.stringify({ examId: 2, language: 'Hindi', keyboard: 'Remington', priority: 2 })
  }, db);
  assert.equal(response.status, 400);
  assert.equal(db.state.inserts.length, 0);
});

test('student cannot create a duplicate active exam profile', async () => {
  const db = passageDb({ existingProfile: { id: 12 } });
  const response = await request('/api/student/profiles', {
    method: 'POST',
    body: JSON.stringify({ examId: 2, language: 'English', keyboard: 'QWERTY', priority: 2 })
  }, db);
  assert.equal(response.status, 409);
  assert.equal(db.state.inserts.length, 0);
});

test('admin passage creation stores a word count and default publication fields', async () => {
  const db = passageDb();
  const response = await request('/api/admin/passages', {
    method: 'POST',
    body: JSON.stringify({
      examId: 2,
      passageNumber: 1,
      title: 'A saved passage',
      content: 'This passage contains six words for a meaningful practice session.',
      language: 'English',
      format: 'continuous',
      difficulty: 'standard',
      status: 'published',
      displayOrder: 0
    })
  }, db);
  assert.equal(response.status, 201);
  const insert = db.state.inserts.find(entry => entry.sql.includes('INSERT INTO passages'));
  assert.ok(insert);
  assert.equal(insert.values[7], 10);
  assert.equal(insert.values[8], 'published');
});

test('admin passage creation rejects an examination language mismatch', async () => {
  const db = passageDb();
  const response = await request('/api/admin/passages', {
    method: 'POST',
    body: JSON.stringify({
      examId: 2,
      passageNumber: 1,
      title: 'Hindi passage',
      content: 'This sample text is long enough to satisfy the minimum content length.',
      language: 'Hindi',
      format: 'continuous',
      difficulty: 'standard',
      status: 'draft',
      displayOrder: 0
    })
  }, db);
  assert.equal(response.status, 400);
  assert.equal(db.state.inserts.length, 0);
});

test('practice session creation rejects a passage that is not published for the selected exam', async () => {
  const db = passageDb({ passage: null });
  const response = await request('/api/practice/sessions', {
    method: 'POST',
    body: JSON.stringify({ passageId: 99, passageNumber: 1, examProfileId: 5 })
  }, db);
  assert.equal(response.status, 404);
  assert.equal(db.state.inserts.length, 0);
});

test('student passage listing requires an owned active examination profile', async () => {
  const db = passageDb({ profile: null });
  const response = await request('/api/practice/passages?profileId=55', { method: 'GET' }, db);
  assert.equal(response.status, 404);
});

test('non-admin accounts cannot read the admin dashboard', async () => {
  const db = passageDb({ user: { id: 7, role: 'USER', status: 'active' } });
  const response = await request('/api/admin/dashboard', { method: 'GET' }, db);
  assert.equal(response.status, 403);
});

test('admin dashboard returns database counts and role totals', async () => {
  const db = passageDb();
  const response = await request('/api/admin/dashboard', { method: 'GET' }, db);
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.counts.users, 3);
  assert.equal(payload.counts.published_passages, 2);
  assert.deepEqual(payload.roles, [{ role: 'ADMIN', user_count: 1 }, { role: 'USER', user_count: 2 }]);
});

test('standard Admin cannot grant roles to another account', async () => {
  const db = passageDb();
  const response = await request('/api/admin/users/42/role', {
    method: 'PATCH',
    body: JSON.stringify({ role: 'ADMIN' })
  }, db);
  assert.equal(response.status, 403);
  assert.equal(db.state.inserts.length, 0);
});

test('account cannot change its own role even when requesting Super Admin', async () => {
  const db = passageDb({ user: { id: 7, role: 'SUPER_ADMIN', status: 'active' } });
  const response = await request('/api/admin/users/7/role', {
    method: 'PATCH',
    body: JSON.stringify({ role: 'SUPER_ADMIN' })
  }, db);
  assert.equal(response.status, 400);
});

test('standard Admin cannot read the restricted audit feed', async () => {
  const db = passageDb();
  const response = await request('/api/admin/audit-logs', { method: 'GET' }, db);
  assert.equal(response.status, 403);
});

test('Admin with an accidental roles.write grant still cannot promote another user', async () => {
  const db = passageDb({ allowRoleWrite: true });
  const response = await request('/api/admin/users/42/role', {
    method: 'PATCH',
    body: JSON.stringify({ role: 'SUPER_ADMIN' })
  }, db);
  assert.equal(response.status, 403);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/index.js';
import { signJWT } from '../src/middleware/auth.js';

const JWT_SECRET = 'runtime-test-secret-that-is-long-enough-123';
const USER_ID = 11;
const PROFILE_ID = 7;
const SESSION_ID = 'runtime-test-session-id-00000000000000000001';

class MockD1 {
  constructor({ ownerId = USER_ID, updateChanges = 1, reloadMissing = false } = {}) {
    this.ownerId = ownerId;
    this.updateChanges = updateChanges;
    this.reloadMissing = reloadMissing;
    this.keyboard = 'Mangal Inscript';
    this.updateCalls = 0;
  }

  prepare(sql) {
    const db = this;
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      async first() {
        if (sql.includes('FROM user_sessions WHERE token_id')) return { id: 1 };
        if (sql.includes('SELECT id, role, status FROM users')) return { id: USER_ID, role: 'USER', status: 'active' };
        if (sql.includes('FROM student_profiles sp JOIN examinations e')) {
          const [profileId, userId] = values;
          if (Number(profileId) !== PROFILE_ID || Number(userId) !== db.ownerId) return null;
          return {
            id: PROFILE_ID,
            keyboard: db.keyboard,
            code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI',
            profile_configuration: '{}'
          };
        }
        if (sql.includes('SELECT * FROM student_profiles WHERE id')) {
          if (db.reloadMissing) return null;
          const [profileId, userId] = values;
          if (Number(profileId) !== PROFILE_ID || Number(userId) !== db.ownerId) return null;
          return { id: PROFILE_ID, user_id: USER_ID, keyboard: db.keyboard, status: 'active' };
        }
        throw new Error('Unexpected mock first() SQL: ' + sql);
      },
      async run() {
        if (sql.includes('UPDATE user_sessions SET last_seen_at')) return { success: true, meta: { changes: 1 } };
        if (sql.includes('UPDATE student_profiles SET keyboard')) {
          db.updateCalls += 1;
          if (db.updateChanges === 1) db.keyboard = values[0];
          return { success: true, meta: { changes: db.updateChanges } };
        }
        throw new Error('Unexpected mock run() SQL: ' + sql);
      }
    };
  }
}

async function requestKeyboardUpdate(db, keyboard, userId = USER_ID) {
  const token = await signJWT({ userId, jti: SESSION_ID }, JWT_SECRET);
  return app.request('/api/student/profiles/' + PROFILE_ID + '/keyboard', {
    method: 'PATCH',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ keyboard })
  }, { DB: db, JWT_SECRET });
}

test('runtime API rejects cross-user profile updates without writing', async () => {
  const db = new MockD1({ ownerId: USER_ID + 1 });
  const response = await requestKeyboardUpdate(db, 'Kruti Dev 010');
  assert.equal(response.status, 404);
  assert.equal(db.updateCalls, 0);
});

test('runtime API rejects a keyboard outside the AIIMS profile allow-list', async () => {
  const db = new MockD1();
  const response = await requestKeyboardUpdate(db, 'Remington Gail');
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.deepEqual(body.allowedKeyboards, ['Mangal Inscript', 'Kruti Dev 010 (branch-permitted only)']);
  assert.equal(db.updateCalls, 0);
});

test('runtime API persists an allowed AIIMS keyboard and returns the reloaded profile', async () => {
  const db = new MockD1();
  const response = await requestKeyboardUpdate(db, 'Kruti Dev 010');
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.profile.keyboard, 'Kruti Dev 010 (branch-permitted only)');
  assert.equal(db.keyboard, 'Kruti Dev 010 (branch-permitted only)');
  assert.equal(db.updateCalls, 1);
});

test('runtime API reports a conflict when the guarded update changes zero rows', async () => {
  const db = new MockD1({ updateChanges: 0 });
  const response = await requestKeyboardUpdate(db, 'Kruti Dev 010');
  assert.equal(response.status, 409);
  assert.equal(db.updateCalls, 1);
  assert.equal(db.keyboard, 'Mangal Inscript');
});

test('runtime API reports a conflict when the updated active profile cannot be reloaded', async () => {
  const db = new MockD1({ reloadMissing: true });
  const response = await requestKeyboardUpdate(db, 'Kruti Dev 010');
  assert.equal(response.status, 409);
  assert.equal(db.keyboard, 'Kruti Dev 010 (branch-permitted only)');
});

class EnsureMockD1 {
  constructor({ updateChanges = 1, reloadMissing = false } = {}) {
    this.updateChanges = updateChanges;
    this.reloadMissing = reloadMissing;
    this.keyboard = 'Unsupported Legacy Keyboard';
    this.updateCalls = 0;
  }
  prepare(sql) {
    const db = this;
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      async first() {
        if (sql.includes('FROM user_sessions WHERE token_id')) return { id: 1 };
        if (sql.includes('SELECT id, role, status FROM users')) return { id: USER_ID, role: 'USER', status: 'active' };
        if (sql.includes('FROM examinations WHERE id = ? AND status =')) {
          return { id: 3, code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI', language: 'Hindi', keyboard: 'Mangal Inscript', profile_configuration: '{}' };
        }
        if (sql.includes("FROM student_profiles WHERE user_id = ? AND exam_id = ? AND status = 'active'")) {
          return { id: PROFILE_ID, user_id: USER_ID, exam_id: 3, keyboard: db.keyboard, status: 'active' };
        }
        if (sql.includes("FROM student_profiles WHERE id = ? AND user_id = ? AND status = 'active'")) {
          if (db.reloadMissing) return null;
          return { id: PROFILE_ID, user_id: USER_ID, exam_id: 3, keyboard: db.keyboard, status: 'active' };
        }
        throw new Error('Unexpected ensure mock first() SQL: ' + sql);
      },
      async run() {
        if (sql.includes('UPDATE user_sessions SET last_seen_at')) return { success: true, meta: { changes: 1 } };
        if (sql.includes('UPDATE student_profiles SET keyboard')) {
          db.updateCalls += 1;
          if (db.updateChanges === 1) db.keyboard = values[0];
          return { success: true, meta: { changes: db.updateChanges } };
        }
        throw new Error('Unexpected ensure mock run() SQL: ' + sql);
      }
    };
  }
}

async function requestEnsure(db) {
  const token = await signJWT({ userId: USER_ID, jti: SESSION_ID }, JWT_SECRET);
  return app.request('/api/student/profiles/ensure', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ examId: 3 })
  }, { DB: db, JWT_SECRET });
}

test('ensure repairs an unsupported AIIMS keyboard and returns the current active profile', async () => {
  const db = new EnsureMockD1();
  const response = await requestEnsure(db);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.profile.keyboard, 'Mangal Inscript');
  assert.equal(db.keyboard, 'Mangal Inscript');
  assert.equal(db.updateCalls, 1);
});

test('ensure returns conflict when the guarded AIIMS keyboard repair updates zero rows', async () => {
  const db = new EnsureMockD1({ updateChanges: 0 });
  const response = await requestEnsure(db);
  assert.equal(response.status, 409);
  assert.equal(db.keyboard, 'Unsupported Legacy Keyboard');
  assert.equal(db.updateCalls, 1);
});

test('ensure returns conflict when the repaired active AIIMS profile cannot be reloaded', async () => {
  const db = new EnsureMockD1({ reloadMissing: true });
  const response = await requestEnsure(db);
  assert.equal(response.status, 409);
  assert.equal(db.keyboard, 'Mangal Inscript');
});
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import app from '../src/index.js';
import { signJWT, verifyJWT } from '../src/middleware/auth.js';

const secret = 'test-secret-that-is-long-enough-for-hmac-256';

function fakeDb(options = {}) {
  const state = { statements: [], inserted: false, revoked: false };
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
          if (sql.includes('FROM user_sessions WHERE token_id = ?')) {
            return options.session === null ? null : { id: 99 };
          }
          if (sql.includes('SELECT id, role, status FROM users WHERE id = ?')) {
            return options.user || { id: 7, role: 'USER', status: 'active' };
          }
          if (sql.includes('SELECT ps.id, ps.status, ps.attempt_mode, ps.typing_started_at') && sql.includes('FROM practice_sessions ps JOIN student_profiles')) {
            return options.currentSession === null ? null : (options.currentSession || {
              id: 99, status: 'active', attempt_mode: 'practice',
              typing_started_at: '2026-12-08 10:00:00', code: 'DELHI_POLICE_HCM_EN',
              input_mode: 'paper-to-screen', profile_configuration: '{}', duration_minutes: 10,
              attempt_rules_snapshot: JSON.stringify({
                snapshot_version: 1, code: 'DELHI_POLICE_HCM_EN', duration_minutes: 10,
                evaluation_mode: 'character', error_penalty: 1, max_errors: null,
                passing_wpm: 0, passing_accuracy: 0, profile_configuration: '{}'
              })
            });
          }
          if (sql.includes('SELECT sp.id, sp.exam_id, sp.plan, e.code FROM student_profiles')) {
            return options.profile ?? null;
          }
          return null;
        },
        async run() {
          if (sql.includes('UPDATE user_sessions SET revoked_at')) {
            state.revoked = true;
            state.revocationSql = sql;
            state.revocationValues = this.values;
          }
          if (sql.includes('INSERT INTO results')) state.inserted = true;
          if (sql.includes('UPDATE practice_sessions')) {
            state.sessionUpdateSql = sql;
            state.sessionUpdateValues = this.values;
            return { meta: { changes: options.sessionChanges ?? 0 } };
          }
          return { meta: { changes: 1, last_row_id: 1 } };
        },
        async all() {
          return { results: [] };
        }
      };
      return statement;
    }
  };
}

async function authorizedRequest(path, init, db) {
  const token = await signJWT({ userId: 7, jti: 'test-session-id-012345678901234567890123456789' }, secret);
  return app.request(path, {
    ...init,
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      ...(init.headers || {})
    }
  }, {
    DB: db,
    JWT_SECRET: secret,
    FRONTEND_URL: 'https://typingskillzone.in'
  });
}

test('JWT signature and required expiry are validated', async () => {
  const token = await signJWT({ userId: 42 }, secret, 60);
  const payload = await verifyJWT(token, secret);
  assert.equal(payload.userId, 42);
  assert.ok(payload.exp > Math.floor(Date.now() / 1000));
});

function createExpiredToken(secret) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({
    userId: 42,
    iat: Math.floor(Date.now() / 1000) - 120,
    exp: Math.floor(Date.now() / 1000) - 60
  });
  const signature = createHmac('sha256', secret)
    .update(header + '.' + payload)
    .digest('base64url');
  return header + '.' + payload + '.' + signature;
}

test('expired JWT is rejected', async () => {
  assert.equal(await verifyJWT(createExpiredToken(secret), secret), null);
});

test('JWT signed with another secret is rejected', async () => {
  const token = await signJWT({ userId: 42 }, secret, 60);
  assert.equal(await verifyJWT(token, secret + '-wrong'), null);
});

test('malformed JWT is rejected', async () => {
  assert.equal(await verifyJWT('not.a.jwt', secret), null);
  assert.equal(await verifyJWT('a.b.c.d', secret), null);
});

test('pending accounts cannot access protected routes', async () => {
  const db = fakeDb({ user: { id: 7, role: 'USER', status: 'pending' } });
  const response = await authorizedRequest('/api/user/profile', { method: 'GET' }, db);
  assert.equal(response.status, 403);
});

test('practice session updates are scoped to the authenticated student', async () => {
  const db = fakeDb({ sessionChanges: 0 });
  const response = await authorizedRequest('/api/practice/sessions/99', {
    method: 'PATCH',
    body: JSON.stringify({ typedText: 'sample', status: 'active' })
  }, db);
  assert.equal(response.status, 409);
  assert.match(db.state.sessionUpdateSql, /WHERE id = \? AND student_id = \? AND status = 'active'/);
  assert.deepEqual(db.state.sessionUpdateValues.slice(-2), [99, 7]);
});

test('result creation rejects a profile not owned by the authenticated student', async () => {
  const db = fakeDb({ profile: null });
  const response = await authorizedRequest('/api/results', {
    method: 'POST',
    body: JSON.stringify({
      examinationProfileId: 99,
      examinationCode: 'SSC_CGL',
      passageId: 1,
      passageNumber: 1,
      sessionId: 100
    })
  }, db);
  assert.equal(response.status, 404);
  assert.equal(db.state.inserted, false);
});

test('revoked or expired database sessions cannot access protected routes', async () => {
  const db = fakeDb({ session: null });
  const response = await authorizedRequest('/api/user/profile', { method: 'GET' }, db);
  assert.equal(response.status, 401);
});

test('logout revokes only the authenticated session', async () => {
  const db = fakeDb();
  const response = await authorizedRequest('/api/auth/logout', { method: 'POST' }, db);
  assert.equal(response.status, 200);
  assert.equal(db.state.revoked, true);
  assert.match(db.state.revocationSql, /WHERE token_id = \? AND user_id = \?/);
  assert.deepEqual(db.state.revocationValues, [
    'test-session-id-012345678901234567890123456789',
    7
  ]);
});

test('JWTs without a persisted session identifier are rejected', async () => {
  const db = fakeDb();
  const token = await signJWT({ userId: 7 }, secret);
  const response = await app.request('/api/user/profile', {
    headers: { Authorization: 'Bearer ' + token }
  }, {
    DB: db,
    JWT_SECRET: secret,
    FRONTEND_URL: 'https://typingskillzone.in'
  });
  assert.equal(response.status, 401);
});

test('registration requires a normalized mobile number and accepted terms', async () => {
  const response = await app.request('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Test Student',
      email: 'student@example.invalid',
      password: 'StrongPassword#123'
    })
  }, {
    DB: fakeDb(),
    JWT_SECRET: secret,
    RESEND_API_KEY: 'test-key',
    EMAIL_FROM: 'Typing Skill Zone <support@typingskillzone.in>',
    FRONTEND_URL: 'https://typingskillzone.in'
  });
  assert.equal(response.status, 400);
});

test('invalid calendar dates are rejected by the student profile API', async () => {
  const db = fakeDb();
  const response = await authorizedRequest('/api/user/profile', {
    method: 'PUT',
    body: JSON.stringify({ dateOfBirth: '2026-02-30' })
  }, db);
  assert.equal(response.status, 400);
});


test('detailed typing analysis is scoped to the authenticated student and exact result ID', async () => {
  const db = fakeDb();
  const response = await authorizedRequest('/api/results/123/analysis', { method: 'GET' }, db);
  assert.equal(response.status, 404);
  const query = db.state.statements.find(statement => statement.sql.includes('FROM results r'));
  assert.ok(query, 'analysis query must be executed');
  assert.match(query.sql, /WHERE r\.id = \? AND r\.student_id = \?/);
  assert.deepEqual(query.values, [123, 7]);
  assert.match(query.sql, /ps\.id = r\.practice_session_id\s+AND ps\.student_id = r\.student_id/);
});

test('invalid result IDs cannot trigger a transcript lookup', async () => {
  const db = fakeDb();
  const response = await authorizedRequest('/api/results/0/analysis', { method: 'GET' }, db);
  assert.equal(response.status, 400);
  assert.equal(db.state.statements.some(statement => statement.sql.includes('FROM results r')), false);
});

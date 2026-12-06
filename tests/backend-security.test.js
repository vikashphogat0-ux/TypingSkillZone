import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import app from '../src/index.js';
import { signJWT, verifyJWT } from '../src/middleware/auth.js';

const secret = 'test-secret-that-is-long-enough-for-hmac-256';

function fakeDb(options = {}) {
  const state = { statements: [], inserted: false };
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
          if (sql.includes('SELECT id, role, status FROM users WHERE id = ?')) {
            return options.user || { id: 7, role: 'USER', status: 'active' };
          }
          if (sql.includes('SELECT sp.id, e.code FROM student_profiles')) {
            return options.profile ?? null;
          }
          return null;
        },
        async run() {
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
  const token = await signJWT({ userId: 7 }, secret);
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
    body: JSON.stringify({ netWPM: 35 })
  }, db);
  assert.equal(response.status, 404);
  assert.match(db.state.sessionUpdateSql, /WHERE id = \? AND student_id = \?/);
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
      grossWPM: 50,
      netWPM: 45,
      accuracy: 95,
      errors: 2,
      qualification: 'Qualified',
      timeTaken: 600,
      source: 'mock'
    })
  }, db);
  assert.equal(response.status, 404);
  assert.equal(db.state.inserted, false);
});

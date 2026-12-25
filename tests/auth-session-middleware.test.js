import test from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { authMiddleware, adminMiddleware, studentMiddleware, signJWT } from '../src/middleware/auth.js';

const JWT_SECRET = 'stage7-test-secret-that-is-at-least-32-characters';
const TOKEN_ID = 'stage7-session-token-id-000000000000000000000000000000000000';
const USER_ID = 73;

async function hashToken(token) {
  const digest = new Uint8Array(await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token)
  ));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}

class FakeStatement {
  constructor(db, sql) {
    this.db = db;
    this.sql = sql;
    this.values = [];
  }

  bind(...values) {
    this.values = values;
    return this;
  }

  async first() {
    if (this.sql.includes('FROM user_sessions')) {
      const [tokenId, userId, tokenHash] = this.values;
      const session = this.db.session;
      if (!session || session.token_id !== tokenId ||
          Number(session.user_id) !== Number(userId) ||
          session.token_hash !== tokenHash ||
          session.revoked_at !== null || !session.is_unexpired) {
        return null;
      }
      return { id: session.id };
    }

    if (this.sql.includes('FROM users')) {
      const [userId] = this.values;
      return this.db.user && Number(this.db.user.id) === Number(userId)
        ? { id: this.db.user.id, role: this.db.user.role, status: this.db.user.status }
        : null;
    }

    return null;
  }

  async run() {
    if (this.sql.includes('UPDATE user_sessions SET last_seen_at')) {
      this.db.lastSeenUpdates += 1;
    }
    return { success: true };
  }
}

function createDatabase({ user = { id: USER_ID, role: 'SUPER_ADMIN', status: 'active' }, session = null } = {}) {
  const db = {
    user,
    session,
    lastSeenUpdates: 0,
    prepare(sql) {
      return new FakeStatement(this, sql);
    }
  };
  return db;
}

function createApp(db) {
  const app = new Hono();
  app.use('*', async (c, next) => {
    c.set('db', db);
    await next();
  });
  app.get('/protected', authMiddleware, c => c.json({
    user: c.get('user'),
    authSessionId: c.get('authSessionId')
  }));
  app.get('/student-protected', authMiddleware, studentMiddleware, c => c.json({
    user: c.get('user')
  }));
  app.get('/api/admin/me', authMiddleware, adminMiddleware, c => c.json({
    user: c.get('user')
  }));
  return app;
}

async function createValidSession(db, overrides = {}) {
  const token = await signJWT({ userId: USER_ID, jti: TOKEN_ID }, JWT_SECRET);
  db.session = {
    id: 19,
    token_id: TOKEN_ID,
    user_id: USER_ID,
    token_hash: await hashToken(token),
    revoked_at: null,
    is_unexpired: true,
    ...overrides
  };
  return token;
}

test('auth middleware rejects requests without a bearer token', async () => {
  const db = createDatabase();
  const response = await createApp(db).request('/protected', {}, { JWT_SECRET });
  assert.equal(response.status, 401);
  assert.equal(db.lastSeenUpdates, 0);
});

test('auth middleware verifies the JWT and its matching active database session', async () => {
  const db = createDatabase();
  const token = await createValidSession(db);
  const response = await createApp(db).request('/protected', {
    headers: { Authorization: `Bearer ${token}` }
  }, { JWT_SECRET });

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.user, { userId: USER_ID, role: 'SUPER_ADMIN' });
  assert.equal(body.authSessionId, TOKEN_ID);
  assert.equal(db.lastSeenUpdates, 1);
});

test('auth middleware rejects a tampered JWT signature', async () => {
  const db = createDatabase();
  const token = await createValidSession(db);
  const parts = token.split('.');
  parts[2] = (parts[2][0] === 'A' ? 'B' : 'A') + parts[2].slice(1);
  const response = await createApp(db).request('/protected', {
    headers: { Authorization: `Bearer ${parts.join('.')}` }
  }, { JWT_SECRET });

  assert.equal(response.status, 401);
  assert.equal(db.lastSeenUpdates, 0);
});

test('auth middleware rejects revoked, expired or non-matching database sessions', async () => {
  for (const sessionOverrides of [
    { revoked_at: '2026-12-08T00:00:00Z' },
    { is_unexpired: false },
    { token_hash: 'not-the-presented-token-hash' }
  ]) {
    const db = createDatabase();
    const token = await createValidSession(db, sessionOverrides);
    const response = await createApp(db).request('/protected', {
      headers: { Authorization: `Bearer ${token}` }
    }, { JWT_SECRET });
    assert.equal(response.status, 401);
    assert.equal(db.lastSeenUpdates, 0);
  }
});

test('auth middleware uses the current database role and rejects inactive accounts', async () => {
  const db = createDatabase({
    user: { id: USER_ID, role: 'ADMIN', status: 'active' }
  });
  const token = await createValidSession(db);
  const response = await createApp(db).request('/protected', {
    headers: { Authorization: `Bearer ${token}` }
  }, { JWT_SECRET });

  assert.equal(response.status, 200);
  assert.equal((await response.json()).user.role, 'ADMIN');

  db.user.status = 'suspended';
  const secondResponse = await createApp(db).request('/protected', {
    headers: { Authorization: `Bearer ${token}` }
  }, { JWT_SECRET });
  assert.equal(secondResponse.status, 403);
  assert.equal(db.lastSeenUpdates, 1);
});

test('student API middleware allows USER accounts and blocks every administrator role', async () => {
  const privilegedRoles = ['SUPER_ADMIN', 'ADMIN', 'EXAM_MANAGER', 'PASSAGE_MANAGER', 'RESULT_MANAGER', 'STUDENT_SUPPORT', 'INSTITUTE_MANAGER'];
  for (const role of privilegedRoles) {
    const db = createDatabase({ user: { id: USER_ID, role, status: 'active' } });
    const token = await createValidSession(db);
    const response = await createApp(db).request('/student-protected', {
      headers: { Authorization: `Bearer ${token}` }
    }, { JWT_SECRET });
    assert.equal(response.status, 403, role + ' must not access student APIs');
    assert.deepEqual(await response.json(), { error: 'Student access required.' });
  }

  const db = createDatabase({ user: { id: USER_ID, role: 'USER', status: 'active' } });
  const token = await createValidSession(db);
  const response = await createApp(db).request('/student-protected', {
    headers: { Authorization: `Bearer ${token}` }
  }, { JWT_SECRET });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).user.role, 'USER');
});

test('auth middleware rejects a validly signed token without a session identifier', async () => {
  const db = createDatabase();
  const token = await signJWT({ userId: USER_ID }, JWT_SECRET);
  const response = await createApp(db).request('/protected', {
    headers: { Authorization: `Bearer ${token}` }
  }, { JWT_SECRET });

  assert.equal(response.status, 401);
  assert.equal(db.lastSeenUpdates, 0);
});

test('auth middleware reports missing or weak JWT configuration without querying sessions', async () => {
  for (const secret of [undefined, 'too-short']) {
    const db = createDatabase();
    const token = await signJWT({ userId: USER_ID, jti: TOKEN_ID }, JWT_SECRET);
    const response = await createApp(db).request('/protected', {
      headers: { Authorization: `Bearer ${token}` }
    }, { JWT_SECRET: secret });
    assert.equal(response.status, 503);
    assert.equal(db.lastSeenUpdates, 0);
  }
});


test('student sessions cannot enter administrator APIs while administrator sessions can', async () => {
  const studentDb = createDatabase({
    user: { id: USER_ID, role: 'USER', status: 'active' }
  });
  const studentToken = await createValidSession(studentDb);
  const blocked = await createApp(studentDb).request('/api/admin/me', {
    headers: { Authorization: `Bearer ${studentToken}` }
  }, { JWT_SECRET });

  assert.equal(blocked.status, 403);
  assert.deepEqual(await blocked.json(), {
    error: 'Insufficient permissions: exams.read'
  });

  const adminDb = createDatabase({
    user: { id: USER_ID, role: 'SUPER_ADMIN', status: 'active' }
  });
  const adminToken = await createValidSession(adminDb);
  const allowed = await createApp(adminDb).request('/api/admin/me', {
    headers: { Authorization: `Bearer ${adminToken}` }
  }, { JWT_SECRET });

  assert.equal(allowed.status, 200);
  assert.equal((await allowed.json()).user.role, 'SUPER_ADMIN');
});

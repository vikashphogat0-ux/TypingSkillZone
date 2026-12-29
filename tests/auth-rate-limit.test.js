import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/index.js';
import {
  getLoginRateLimitKey,
  isLoginRateLimited,
  recordFailedLogin,
  LOGIN_RATE_LIMIT_POLICY
} from '../src/middleware/auth-rate-limit.js';

const SECRET = 'test-secret-that-is-long-enough-for-hmac-256';

function createRateLimitDb() {
  const state = { attempts: 0, windowStartedAt: Date.now(), blockedUntil: 0, userLookups: 0 };
  return {
    state,
    prepare(sql) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          if (sql.includes('SELECT 1 AS blocked FROM auth_login_rate_limits')) {
            return state.blockedUntil > Date.now() ? { blocked: 1 } : null;
          }
          if (sql.includes('INSERT INTO auth_login_rate_limits')) {
            const now = Date.now();
            if (now - state.windowStartedAt >= LOGIN_RATE_LIMIT_POLICY.windowMinutes * 60 * 1000) {
              state.windowStartedAt = now;
              state.attempts = 0;
              state.blockedUntil = 0;
            }
            state.attempts += 1;
            if (state.attempts >= LOGIN_RATE_LIMIT_POLICY.maxFailedAttempts) {
              state.blockedUntil = now + LOGIN_RATE_LIMIT_POLICY.blockMinutes * 60 * 1000;
            }
            return {
              attempts: state.attempts,
              blocked_until: state.blockedUntil ? new Date(state.blockedUntil).toISOString() : null
            };
          }
          if (sql.includes('SELECT * FROM users WHERE email = ?')) {
            state.userLookups += 1;
            return null;
          }
          return null;
        }
      };
    }
  };
}

test('login rate-limit keys are deterministic, secret-bound and do not expose the IP address', async () => {
  const first = await getLoginRateLimitKey('203.0.113.7', SECRET);
  assert.equal(first, await getLoginRateLimitKey('203.0.113.7', SECRET));
  assert.notEqual(first, await getLoginRateLimitKey('203.0.113.7', SECRET + '-different'));
  assert.notEqual(first, await getLoginRateLimitKey('203.0.113.8', SECRET));
  assert.equal(first.includes('203.0.113.7'), false);
  assert.equal(await getLoginRateLimitKey('', SECRET), null);
});

test('D1 login limiter blocks after 20 failed attempts in a 15-minute window', async () => {
  const db = createRateLimitDb();
  const key = await getLoginRateLimitKey('203.0.113.9', SECRET);
  assert.equal(await isLoginRateLimited(db, key), false);
  for (let attempt = 1; attempt < LOGIN_RATE_LIMIT_POLICY.maxFailedAttempts; attempt += 1) {
    assert.equal(await recordFailedLogin(db, key), false);
  }
  assert.equal(await recordFailedLogin(db, key), true);
  assert.equal(await isLoginRateLimited(db, key), true);
});

test('regular and administrator login endpoints share the IP failure budget', async () => {
  const db = createRateLimitDb();
  const env = {
    DB: db,
    JWT_SECRET: SECRET,
    FRONTEND_URL: 'https://typingskillzone.in'
  };
  const request = (path) => app.request(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '198.51.100.24'
    },
    body: JSON.stringify({ email: 'unknown@example.invalid', password: 'wrong-password' })
  }, env);

  for (let attempt = 0; attempt < 19; attempt += 1) {
    const response = await request(attempt % 2 ? '/api/auth/login' : '/api/admin/auth/login');
    assert.equal(response.status, 401);
  }
  const twentieth = await request('/api/auth/login');
  assert.equal(twentieth.status, 429);
  const lookupsBeforeBlockedRequest = db.state.userLookups;
  const blocked = await request('/api/admin/auth/login');
  assert.equal(blocked.status, 429);
  assert.equal(db.state.userLookups, lookupsBeforeBlockedRequest);
});

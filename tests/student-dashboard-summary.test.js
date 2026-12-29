import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import app from '../src/index.js';
import { signJWT } from '../src/middleware/auth.js';

const secret = 'dashboard-summary-test-secret-with-at-least-32-chars';
const sessionId = 'dashboard-summary-session-id-012345678901';

function dashboardDb() {
  const state = { queries: [], latestProfileResults: [{ examination_profile_id: 19, net_wpm: 52.5, accuracy: 98 }], summary: { total_tests: 12, practice_seconds: 7200, average_net_wpm: 41.5, best_net_wpm: 63, average_accuracy: 96.25 } };
  return {
    state,
    prepare(sql) {
      const statement = {
        values: [],
        bind(...values) { this.values = values; state.queries.push({ sql, values }); return this; },
        async first() {
          if (sql.includes('FROM user_sessions WHERE token_id = ?')) return { id: 1 };
          if (sql.includes('SELECT id, role, status FROM users WHERE id = ?')) return { id: 7, role: 'USER', status: 'active' };
          if (sql.includes('FROM results r') && sql.includes('JOIN practice_sessions ps')) return state.summary;
          return null;
        },
        async all() { return { results: state.latestProfileResults }; },
        async run() { return { meta: { changes: 1 } }; }
      };
      return statement;
    }
  };
}

async function request(path, db, withAuth = true) {
  const headers = {};
  if (withAuth) {
    const token = await signJWT({ userId: 7, jti: sessionId }, secret);
    headers.Authorization = 'Bearer ' + token;
    db.state.expectedTokenHash = createHash('sha256').update(token).digest('hex');
  }
  return app.request(path, { headers }, {
    DB: db, JWT_SECRET: secret, FRONTEND_URL: 'https://typingskillzone.in'
  });
}

test('student dashboard summary returns verified all-time metrics for the authenticated student', async () => {
  const db = dashboardDb();
  const response = await request('/api/student/dashboard-summary', db);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.latestProfileResults, [{ profileId: 19, netWpm: 52.5, accuracy: 98 }]);
  assert.deepEqual(body.summary, {
    totalTests: 12,
    practiceSeconds: 7200,
    averageNetWpm: 41.5,
    bestNetWpm: 63,
    averageAccuracy: 96.25
  });
  const query = db.state.queries.find(item => item.sql.includes('FROM results r'));
  assert.ok(query);
  assert.deepEqual(query.values, [7]);
  assert.match(query.sql, /json_valid\(ps\.attempt_rules_snapshot\) = 1/);
  assert.match(query.sql, /json_type\(json_extract\(ps\.attempt_rules_snapshot, '\$\.profile_configuration'\)\) = 'object'/);
  assert.match(query.sql, /ps\.student_id = r\.student_id/);
  assert.match(query.sql, /ps\.reference_text_snapshot IS NOT NULL/);
  assert.match(query.sql, /r\.time_taken IS NOT NULL/);
  assert.match(query.sql, /CAST\(r\.time_taken AS REAL\) > 0/);
  assert.match(query.sql, /timed_practice\.allowEarlySubmission/);
  assert.match(query.sql, /CASE WHEN json_valid\(ps\.attempt_rules_snapshot\) = 1 THEN CASE WHEN json_type\(ps\.attempt_rules_snapshot\) = 'object' THEN/);
  assert.match(query.sql, /r\.source, 'exam'/);
  assert.match(query.sql, /r\.time_taken IS NOT NULL/);
  assert.match(query.sql, /CAST\(r\.time_taken AS REAL\) > 0/);
  assert.match(query.sql, /timed_practice\.allowEarlySubmission/);
  assert.match(query.sql, /r\.source, 'exam'/);
});

test('student dashboard summary requires an authenticated student session', async () => {
  const response = await request('/api/student/dashboard-summary', dashboardDb(), false);
  assert.equal(response.status, 401);
});

test('student dashboard summary handles an empty verified history without invented averages', async () => {
  const db = dashboardDb();
  db.state.summary = { total_tests: 0, practice_seconds: 0, average_net_wpm: null, best_net_wpm: null, average_accuracy: null };
  const response = await request('/api/student/dashboard-summary', db);
  const body = await response.json();
  assert.deepEqual(body.summary, {
    totalTests: 0, practiceSeconds: 0, averageNetWpm: null, bestNetWpm: null, averageAccuracy: null
  });
});

test('student dashboard latest profile scores use the newest verified result per profile', async () => {
  const db = dashboardDb();
  db.state.latestProfileResults = [
    { examination_profile_id: 19, net_wpm: 52.5, accuracy: 98 },
    { examination_profile_id: 20, net_wpm: null, accuracy: 91.5 }
  ];
  const response = await request('/api/student/dashboard-summary', db);
  const body = await response.json();
  assert.deepEqual(body.latestProfileResults, [
    { profileId: 19, netWpm: 52.5, accuracy: 98 },
    { profileId: 20, netWpm: null, accuracy: 91.5 }
  ]);
  const latestQuery = db.state.queries.find(item => item.sql.includes('ROW_NUMBER() OVER'));
  assert.ok(latestQuery);
  assert.deepEqual(latestQuery.values, [7]);
  assert.match(latestQuery.sql, /PARTITION BY r\.examination_profile_id ORDER BY r\.created_at DESC, r\.id DESC/);
  assert.match(latestQuery.sql, /json_valid\(ps\.attempt_rules_snapshot\) = 1/);
});

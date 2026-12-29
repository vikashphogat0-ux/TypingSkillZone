import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import app from '../src/index.js';
import { signJWT } from '../src/middleware/auth.js';

const secret = 'dashboard-summary-test-secret-with-at-least-32-chars';
const sessionId = 'dashboard-summary-session-id-012345678901';

function dashboardDb() {
  const state = { queries: [], latestProfileResults: [{ examination_profile_id: 19, net_wpm: 52.5, accuracy: 98 }], practiceSeconds: 7200, summary: { total_tests: 12, average_net_wpm: 41.5, best_net_wpm: 63, average_accuracy: 96.25 } };
  return {
    state,
    prepare(sql) {
      const statement = {
        values: [],
        bind(...values) { this.values = values; state.queries.push({ sql, values }); return this; },
        async first() {
          if (sql.includes('FROM user_sessions WHERE token_id = ?')) return { id: 1 };
          if (sql.includes('SELECT id, role, status FROM users WHERE id = ?')) return { id: 7, role: 'USER', status: 'active' };
          if (sql.includes('SUM(r.time_taken)') && sql.includes('FROM results r')) return { practice_seconds: state.practiceSeconds };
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
  const query = db.state.queries.find(item => item.sql.includes('COUNT(*) AS total_tests'));
  assert.ok(query);
  assert.deepEqual(query.values, [7]);
  assert.match(query.sql, /json_valid\(ps\.attempt_rules_snapshot\) = 1/);
  assert.match(query.sql, /json_type\(json_extract\(ps\.attempt_rules_snapshot, '\$\.profile_configuration'\)\) = 'object'/);
  assert.match(query.sql, /ps\.student_id = r\.student_id/);
  assert.match(query.sql, /ps\.reference_text_snapshot IS NOT NULL/);
  assert.match(query.sql, /r\.time_taken IS NOT NULL/);
  assert.match(query.sql, /CAST\(r\.time_taken AS REAL\) > 0/);
  assert.match(query.sql, /timed_practice\.allowEarlySubmission/);
  assert.match(query.sql, /lower\(COALESCE\(r\.source, 'exam'\)\) <> 'practice'/);
  assert.match(query.sql, /lower\(COALESCE\(ps\.attempt_mode, 'exam'\)\) <> 'practice'/);
  assert.match(query.sql, /lower\(trim\(COALESCE\(r\.qualification, ''\)\)\) <> 'practice only'/);
  assert.match(query.sql, /snapshot_version'\) IS NULL OR json_type/);
  assert.doesNotMatch(query.sql, /AND\s+OR/);
  const activityQuery = db.state.queries.find(item => item.sql.includes('SUM(r.time_taken)'));
  assert.ok(activityQuery);
  assert.match(activityQuery.sql, /lower\(COALESCE\(r\.source, 'exam'\)\) = 'practice'/);
  assert.match(activityQuery.sql, /lower\(COALESCE\(ps\.attempt_mode, 'exam'\)\) = 'practice'/);
  const latestQuery = db.state.queries.find(item => item.sql.includes('ROW_NUMBER() OVER'));
  assert.match(latestQuery.sql, /lower\(COALESCE\(r\.source, 'exam'\)\) <> 'practice'/);
  assert.match(latestQuery.sql, /lower\(COALESCE\(ps\.attempt_mode, 'exam'\)\) <> 'practice'/);
  assert.match(latestQuery.sql, /lower\(trim\(COALESCE\(r\.qualification, ''\)\)\) <> 'practice only'/);
});


test('practice-only attempts contribute practice time but never qualification aggregates', async () => {
  const db = dashboardDb();
  db.state.summary = { total_tests: 2, average_net_wpm: 44, best_net_wpm: 51, average_accuracy: 97 };
  db.state.practiceSeconds = 900;
  db.state.latestProfileResults = [{ examination_profile_id: 19, net_wpm: 51, accuracy: 98 }];
  const response = await request('/api/student/dashboard-summary', db);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.summary.totalTests, 2);
  assert.equal(body.summary.practiceSeconds, 900);
  assert.equal(body.summary.averageNetWpm, 44);
  assert.deepEqual(body.latestProfileResults, [{ profileId: 19, netWpm: 51, accuracy: 98 }]);
  const qualificationQuery = db.state.queries.find(item => item.sql.includes('COUNT(*) AS total_tests'));
  const activityQuery = db.state.queries.find(item => item.sql.includes('SUM(r.time_taken)'));
  const latestQuery = db.state.queries.find(item => item.sql.includes('ROW_NUMBER() OVER'));
  assert.match(qualificationQuery.sql, /source, 'exam'\)\) <> 'practice'/);
  assert.match(activityQuery.sql, /source, 'exam'\)\) = 'practice'/);
  assert.match(latestQuery.sql, /qualification, ''\)\)\) <> 'practice only'/);
});

test('student dashboard summary requires an authenticated student session', async () => {
  const response = await request('/api/student/dashboard-summary', dashboardDb(), false);
  assert.equal(response.status, 401);
});

test('student dashboard summary handles an empty verified history without invented averages', async () => {
  const db = dashboardDb();
  db.state.summary = { total_tests: 0, average_net_wpm: null, best_net_wpm: null, average_accuracy: null };
  db.state.practiceSeconds = 0;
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

test('dashboard fallback excludes practice-only results from examination performance metrics', async () => {
  const source = await readFile(new URL('../src/components/dashboard.js', import.meta.url), 'utf8');
  assert.match(source, /const qualificationResults = verifiedResults\.filter/);
  assert.match(source, /String\(result\.source \|\| 'exam'\)\.toLowerCase\(\) !== 'practice'/);
  assert.match(source, /String\(result\.qualification \|\| ''\)\.trim\(\)\.toLowerCase\(\) !== 'practice only'/);
  assert.match(source, /totalTests: qualificationResults\.length/);
  assert.match(source, /practiceSeconds: verifiedResults\.reduce/);
});

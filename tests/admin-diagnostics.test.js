import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const worker = fs.readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
const auth = fs.readFileSync(new URL('../src/middleware/auth.js', import.meta.url), 'utf8');
const page = fs.readFileSync(new URL('../admin-diagnostics.html', import.meta.url), 'utf8');
const client = fs.readFileSync(new URL('../src/components/admin-diagnostics.js', import.meta.url), 'utf8');

test('diagnostics API is protected by authentication and admin permission middleware', () => {
  assert.match(worker, /app\.get\('\/api\/admin\/diagnostics',\s*authMiddleware,\s*adminMiddleware/);
  assert.match(auth, /path\.startsWith\('\/api\/admin\/dashboard'\)\) return 'exams\.read';/);
  assert.match(auth, /path\.startsWith\('\/api\/admin\/diagnostics'\)\) return 'audit\.read';/);
});

test('diagnostics endpoint checks D1 connectivity, required tables and active practice content', () => {
  const start = worker.indexOf("app.get('/api/admin/diagnostics'");
  const end = worker.indexOf("app.get('/api/admin/dashboard'", start);
  assert.ok(start >= 0 && end > start, 'diagnostics route must be registered before dashboard route');
  const route = worker.slice(start, end);
  for (const token of ['SELECT 1 AS ok', 'sqlite_master', 'users', 'examinations', 'passages', 'student_profiles', 'practice_sessions', 'results', 'admin_audit_logs', 'published_passages']) {
    assert.ok(route.includes(token), 'diagnostics must cover ' + token);
  }
  assert.doesNotMatch(route, /SELECT\s+\*|JWT_SECRET|password|token_hash/i, 'diagnostics must not expose sensitive records or credentials');
});

test('diagnostics page loads the guarded admin shell and reports browser errors safely', () => {
  assert.match(page, /admin-guard\.js/);
  assert.match(page, /admin-diagnostics\.js/);
  assert.match(page, /id="diag-checks"/);
  assert.match(client, /addEventListener\('error'/);
  assert.match(client, /addEventListener\('unhandledrejection'/);
  assert.match(client, /HTTP request failed/);
  assert.match(client, /textContent/);
  assert.doesNotMatch(client, /innerHTML\s*=/, 'diagnostic details must be rendered as text, not HTML');
});

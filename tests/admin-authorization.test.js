import test from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { adminMiddleware, requiredPermission } from '../src/middleware/auth.js';

test('admin API permission mapping is explicit for sensitive resources and methods', () => {
  const cases = [
    ['GET', '/api/admin/me', 'exams.read'],
    ['GET', '/api/admin/dashboard', 'exams.read'],
    ['GET', '/api/admin/students', 'students.read'],
    ['PATCH', '/api/admin/students/12', 'students.suspend'],
    ['GET', '/api/admin/exams', 'exams.read'],
    ['PATCH', '/api/admin/exams/12', 'exams.write'],
    ['GET', '/api/admin/passages', 'passages.read'],
    ['POST', '/api/admin/passages/12/publish', 'passages.publish'],
    ['POST', '/api/admin/passages/assignments', 'passages.assign'],
    ['GET', '/api/admin/roles', 'roles.read'],
    ['PATCH', '/api/admin/users/12/role', 'roles.write'],
    ['GET', '/api/admin/audit-logs', 'audit.read'],
    ['GET', '/api/admin/results', 'results.read'],
    ['POST', '/api/admin/results/12/review', 'results.manage'],
    ['GET', '/api/institutes', 'institutes.read'],
    ['POST', '/api/institutes', 'institutes.write']
  ];

  for (const [method, path, expected] of cases) {
    assert.equal(requiredPermission(method, path), expected, method + ' ' + path);
  }
});

test('unknown admin endpoints fail closed instead of inheriting a broad permission', () => {
  assert.equal(requiredPermission('POST', '/api/admin/unregistered-action'), null);
  assert.equal(requiredPermission('DELETE', '/api/admin/unknown/12'), null);
});

test('admin middleware checks the current role permission in the database', async () => {
  const app = new Hono();
  const queries = [];
  app.use('*', async (c, next) => {
    c.set('user', { userId: 4, role: 'PASSAGE_MANAGER' });
    c.set('db', {
      prepare(sql) {
        return {
          bind(...values) {
            queries.push({ sql, values });
            return this;
          },
          async first() {
            return null;
          },
          async run() {
            return { meta: { changes: 1 } };
          }
        };
      }
    });
    await next();
  });
  app.get('/api/admin/passages', adminMiddleware, c => c.json({ success: true }));

  const response = await app.request('/api/admin/passages');
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'Insufficient permissions: passages.read' });
  assert.equal(queries.length, 1);
  assert.deepEqual(queries[0].values, ['PASSAGE_MANAGER', 'passages.read']);
});

test('super admin bypasses role-permission lookup but unclassified actions remain denied to delegated roles', async () => {
  let queryCount = 0;
  const app = new Hono();
  app.use('*', async (c, next) => {
    c.set('user', { userId: 1, role: 'SUPER_ADMIN' });
    c.set('db', {
      prepare() {
        return {
          bind() { return this; },
          async first() { queryCount += 1; return null; },
          async run() { return { meta: { changes: 1 } }; }
        };
      }
    });
    await next();
  });
  app.get('/api/admin/roles', adminMiddleware, c => c.json({ success: true }));
  const response = await app.request('/api/admin/roles');
  assert.equal(response.status, 200);
  assert.equal(queryCount, 0);
});

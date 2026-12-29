import test from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { adminMiddleware, requiredPermission } from '../src/middleware/auth.js';

function createDb(allowedPermission = null) {
  const state = { permissionChecks: 0, auditWrites: 0 };
  return {
    state,
    prepare(sql) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          if (sql.includes('SELECT p.code FROM roles')) {
            state.permissionChecks += 1;
            return allowedPermission && allowedPermission === values[1]
              ? { code: allowedPermission }
              : null;
          }
          return null;
        },
        async run() {
          if (sql.includes('INSERT INTO admin_audit_logs')) state.auditWrites += 1;
          return { meta: { changes: 1 } };
        }
      };
    }
  };
}

function createApp(user, db, path = '/api/admin/passages/7/publish', method = 'POST') {
  const app = new Hono();
  app.use('*', async (c, next) => {
    c.set('user', user);
    c.set('db', db);
    await next();
  });
  app.on(method, path, adminMiddleware, c => c.json({ success: true }));
  return app;
}

test('admin permission map distinguishes read, write, publish, assign and privileged operations', () => {
  const cases = [
    ['GET', '/api/admin/exams', 'exams.read'],
    ['PATCH', '/api/admin/exams/7', 'exams.write'],
    ['GET', '/api/admin/passages', 'passages.read'],
    ['POST', '/api/admin/passages/7/publish', 'passages.publish'],
    ['POST', '/api/admin/passages/bulk-assign', 'passages.assign'],
    ['GET', '/api/admin/roles', 'roles.read'],
    ['PATCH', '/api/admin/users/7/role', 'roles.write'],
    ['GET', '/api/admin/diagnostics', 'audit.read'],
    ['GET', '/api/institutes', 'institutes.read'],
    ['POST', '/api/institutes', 'institutes.write']
  ];
  for (const [method, path, permission] of cases) {
    assert.equal(requiredPermission(method, path), permission, method + ' ' + path);
  }
  assert.equal(requiredPermission('POST', '/api/admin/unregistered-action'), null);
});

test('administrator middleware denies a role without the required permission', async () => {
  const db = createDb('passages.read');
  const response = await createApp(
    { userId: 11, role: 'PASSAGE_MANAGER' },
    db
  ).request('/api/admin/passages/7/publish', { method: 'POST' });

  assert.equal(response.status, 403);
  assert.equal(db.state.permissionChecks, 1);
  assert.equal(db.state.auditWrites, 0);
});

test('administrator middleware allows the exact assigned permission and audits successful writes', async () => {
  const db = createDb('passages.publish');
  const response = await createApp(
    { userId: 12, role: 'PASSAGE_MANAGER' },
    db
  ).request('/api/admin/passages/7/publish', { method: 'POST' });

  assert.equal(response.status, 200);
  assert.equal(db.state.permissionChecks, 1);
  assert.equal(db.state.auditWrites, 1);
});

test('administrator middleware fails closed for unmapped routes', async () => {
  const db = createDb('exams.read');
  const response = await createApp(
    { userId: 13, role: 'ADMIN' },
    db,
    '/api/admin/unregistered-action',
    'POST'
  ).request('/api/admin/unregistered-action', { method: 'POST' });

  assert.equal(response.status, 403);
  assert.equal(db.state.permissionChecks, 0);
});

test('SUPER_ADMIN bypasses role permission lookup while other administrator roles do not', async () => {
  const superDb = createDb(null);
  const superResponse = await createApp(
    { userId: 1, role: 'SUPER_ADMIN' },
    superDb,
    '/api/admin/unregistered-action',
    'GET'
  ).request('/api/admin/unregistered-action');
  assert.equal(superResponse.status, 200);
  assert.equal(superDb.state.permissionChecks, 0);

  const adminDb = createDb(null);
  const adminResponse = await createApp(
    { userId: 2, role: 'ADMIN' },
    adminDb,
    '/api/admin/unregistered-action',
    'GET'
  ).request('/api/admin/unregistered-action');
  assert.equal(adminResponse.status, 403);
  assert.equal(adminDb.state.permissionChecks, 0);
});

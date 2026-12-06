import test from 'node:test';
import assert from 'node:assert/strict';
import { requiredPermission } from '../src/middleware/auth.js';

test('RBAC maps read and write operations to separate permissions', () => {
  assert.equal(requiredPermission('GET', '/api/admin/dashboard'), 'exams.read');
  assert.equal(requiredPermission('GET', '/api/admin/students'), 'students.read');
  assert.equal(requiredPermission('PATCH', '/api/admin/students/17'), 'students.suspend');
  assert.equal(requiredPermission('GET', '/api/admin/exams'), 'exams.read');
  assert.equal(requiredPermission('POST', '/api/admin/exams'), 'exams.write');
  assert.equal(requiredPermission('GET', '/api/admin/passages'), 'passages.read');
  assert.equal(requiredPermission('POST', '/api/admin/passages'), 'passages.write');
  assert.equal(requiredPermission('GET', '/api/institutes'), 'institutes.read');
  assert.equal(requiredPermission('PATCH', '/api/institutes/5'), 'institutes.write');
});

test('RBAC rejects admin routes without an explicit permission mapping', () => {
  assert.equal(requiredPermission('DELETE', '/api/admin/system/unknown'), null);
});

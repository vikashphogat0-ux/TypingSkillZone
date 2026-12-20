import test from 'node:test';
import assert from 'node:assert/strict';
import { createDb } from '../src/db.js';

test('createDb returns the configured Cloudflare D1 binding unchanged', () => {
  const d1 = { prepare() {} };
  assert.equal(createDb(d1), d1);
});

test('createDb rejects a missing or invalid D1 binding', () => {
  assert.throws(() => createDb(null), /Cloudflare D1 binding DB is not configured/);
  assert.throws(() => createDb(undefined), /Cloudflare D1 binding DB is not configured/);
  assert.throws(() => createDb('not-a-d1-binding'), /Cloudflare D1 binding DB is not configured/);
  assert.throws(() => createDb({ query() {} }), /Cloudflare D1 binding DB is not configured/);
});

test('createDb does not accept a database URL in place of a D1 binding', () => {
  assert.throws(() => createDb('postgresql://user:pass@example.test/database'), /Cloudflare D1 binding DB is not configured/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../login.html', import.meta.url), 'utf8');

function loadResolver() {
  const start = html.indexOf('function resolvePostLoginDestination(');
  const end = html.indexOf('const requestedRedirect =', start);
  assert.notEqual(start, -1, 'login page must define its role-aware redirect resolver');
  assert.notEqual(end, -1, 'login page must use the redirect resolver');
  const source = html.slice(start, end).trim();
  return runInNewContext('(' + source + ')', { URL });
}

test('administrator roles default to the admin workspace', () => {
  const resolve = loadResolver();
  for (const role of [
    'SUPER_ADMIN', 'ADMIN', 'EXAM_MANAGER', 'PASSAGE_MANAGER',
    'RESULT_MANAGER', 'STUDENT_SUPPORT', 'INSTITUTE_MANAGER'
  ]) {
    assert.equal(resolve(role, null, 'https://typingskillzone.in'), '/admin', role);
  }
});

test('ordinary users default to the student dashboard', () => {
  const resolve = loadResolver();
  assert.equal(resolve('USER', null, 'https://typingskillzone.in'), '/dashboard');
});

test('same-origin return paths are preserved only within the role area', () => {
  const resolve = loadResolver();
  const origin = 'https://typingskillzone.in';
  assert.equal(resolve('SUPER_ADMIN', '/admin/passages?status=draft', origin), '/admin/passages?status=draft');
  assert.equal(resolve('USER', '/results?limit=20', origin), '/results?limit=20');
  assert.equal(resolve('SUPER_ADMIN', '/dashboard', origin), '/admin');
  assert.equal(resolve('USER', '/admin/roles', origin), '/dashboard');
});

test('external and authentication-page redirects are rejected', () => {
  const resolve = loadResolver();
  const origin = 'https://typingskillzone.in';
  assert.equal(resolve('USER', 'https://example.com/phishing', origin), '/dashboard');
  assert.equal(resolve('USER', '//example.com/phishing', origin), '/dashboard');
  assert.equal(resolve('USER', '/login?redirect=/admin', origin), '/dashboard');
  assert.equal(resolve('USER', '/register', origin), '/dashboard');
});

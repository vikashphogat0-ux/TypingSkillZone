import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('administrator login has a dedicated page alias and API endpoint', () => {
  const worker = read('src/index.js');
  const login = read('login.html');
  assert.match(worker, /'\/admin\/login': '\/login\.html'/);
  assert.match(worker, /app\.post\('\/api\/admin\/auth\/login'/);
  assert.match(login, /window\.location\.pathname[^;]*'\/admin\/login'/);
  assert.match(login, /isAdminLogin \? '\/api\/admin\/auth\/login' : '\/api\/auth\/login'/);
});

test('ordinary sign-in cannot create an administrator session through the user endpoint', () => {
  const worker = read('src/index.js');
  const ordinaryLogin = worker.slice(worker.indexOf("app.post('/api/auth/login'"), worker.indexOf("app.post('/api/admin/auth/login'"));
  assert.match(ordinaryLogin, /adminRoles\.has/);
  assert.match(ordinaryLogin, /Please sign in at \/admin\/login/);
});

test('admin sign-in rejects non-admin roles before issuing a session', () => {
  const worker = read('src/index.js');
  const adminLogin = worker.slice(worker.indexOf("app.post('/api/admin/auth/login'"), worker.indexOf("app.post('/api/auth/logout'"));
  assert.match(adminLogin, /adminRoles\.has/);
  assert.ok(adminLogin.indexOf('adminRoles.has') < adminLogin.indexOf('issueAuthSession'));
  assert.match(adminLogin, /restricted to administrator accounts/);
});

test('homepage exposes the admin dashboard only after server-side role verification', () => {
  const homepage = read('src/homepage.js');
  const html = read('index.html');
  assert.match(homepage, /fetch\('\/api\/admin\/me'/);
  assert.match(homepage, /setVisibility\('\[data-admin\]', true\)/);
  assert.match(html, /href="\/admin" data-admin hidden/);
});

test('admin page guard uses the dedicated admin sign-in path and preserves ordinary user sessions on 403', () => {
  const guard = read('src/components/admin-guard.js');
  assert.match(guard, /'\/admin\/login\?redirect='/);
  assert.match(guard, /if \(response\.status === 401\)/);
  assert.match(guard, /if \(!response\.ok\) throw new Error/);
  assert.ok(guard.indexOf('if (response.status === 401)') < guard.indexOf('if (!response.ok)'));
});

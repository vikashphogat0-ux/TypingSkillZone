import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('administrator login is owned by the clean frontend and uses a separate API/session', () => {
  const worker = read('src/index.js');
  const main = read('frontend/app/main.js');
  const auth = read('frontend/app/auth.js');
  assert.ok(main.includes('route==="/login"||route==="/admin/login"'));
  assert.ok(worker.includes("app.post('/api/admin/auth/login'"));
  assert.ok(auth.includes('admin?"/api/admin/auth/login":"/api/auth/login"'));
  assert.ok(auth.includes('writeAdminSession(result)'));
  assert.ok(auth.includes('writeStudentSession(result)'));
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

test('public homepage only displays normal-user session state', () => {
  const homepage = read('src/homepage.js');
  const html = read('index.html');
  assert.match(homepage, /localStorage\.getItem\('tsz_auth_token'\)/);
  assert.doesNotMatch(homepage, /api\/admin\/me|data-admin/);
  assert.doesNotMatch(html, /data-admin|Admin logged in/);
});

test('admin page guard uses the dedicated admin sign-in path and preserves ordinary user sessions on 403', () => {
  const guard = read('src/components/admin-guard.js');
  assert.match(guard, /'\/admin\/login\?redirect='/);
  assert.match(guard, /tsz_admin_auth_token/);
  assert.doesNotMatch(guard, /getItem\('tsz_auth_token'\)/);
  assert.match(guard, /const clearSession = \(\) => \{[\s\S]*?tsz_admin_authenticated[\s\S]*?tsz_admin_auth_token[\s\S]*?tsz_admin_user_name[\s\S]*?tsz_admin_user_email/);
  assert.doesNotMatch(guard, /removeItem\('tsz_auth_token'\)/);
  assert.match(guard, /if \(response\.status === 401\)/);
  assert.match(guard, /if \(!response\.ok\) throw new Error/);
  assert.ok(guard.indexOf('if (response.status === 401)') < guard.indexOf('if (!response.ok)'));
});

test('admin and user login sessions use separate storage keys', () => {
  const login = read('login.html');
  const adminFiles = [
    'src/components/admin-guard.js',
    'src/components/admin-nav.js',
    'src/components/admin-dashboard.js',
    'src/components/admin-exams.js',
    'src/components/admin-passages.js'
  ];
  assert.match(login, /isAdminLogin \? 'tsz_admin_' : 'tsz_'/);
  for (const path of adminFiles) {
    const source = read(path);
    assert.match(source, /tsz_admin_auth_token/);
    assert.doesNotMatch(source, /getItem\('tsz_auth_token'\)/);
  }
  const nav = read('src/components/admin-nav.js');
  assert.match(nav, /tsz_admin_auth_token/);
  assert.match(nav, /assign\('\/admin\/login'\)/);
});

test('every admin module sends missing admin sessions to the dedicated admin login route', () => {
  const modules = [
    'src/components/admin-dashboard.js',
    'src/components/admin-audit-logs.js',
    'src/components/admin-exam-profiles.js',
    'src/components/admin-exams.js',
    'src/components/admin-institutes.js',
    'src/components/admin-passages.js',
    'src/components/admin-roles.js',
    'src/components/admin-students.js',
    'src/components/admin-diagnostics.js'
  ];
  for (const path of modules) {
    const source = read(path);
    assert.ok(source.includes("location.replace('/admin/login?redirect='"), path + ' must use the dedicated administrator sign-in route');
    assert.ok(!source.includes("location.replace('/login?redirect='"), path + ' must not redirect administrators to student sign-in');
  }
});

test('admin roles uses the administrator identity endpoint instead of the student-only profile endpoint', () => {
  const roles = read('src/components/admin-roles.js');
  const worker = read('src/index.js');
  assert.ok(roles.includes("api('/api/admin/me')"));
  assert.ok(!roles.includes("api('/api/user/profile')"));
  assert.ok(worker.includes("app.get('/api/admin/me', authMiddleware, adminMiddleware"));
});


test('frontend login redirects stay inside the matching student or administrator workspace', () => {
  const auth = read('frontend/app/auth.js');
  assert.ok(auth.includes('function safeRedirect(value,fallback,admin=false)'));
  assert.ok(auth.includes('routePath==="/admin"||(routePath.startsWith("/admin/")&&!routePath.startsWith("/admin/login"))'));
  assert.ok(auth.includes('safeRedirect(params.get("redirect"),fallback,admin)'));
  assert.ok(auth.includes('safeRedirect(new URLSearchParams(location.search).get("redirect"),admin?ROOT+"/admin":ROOT+"/dashboard",admin)'));
});

test('registration page renders a valid student sign-in link', () => {
  const auth = read('frontend/app/auth.js');
  assert.ok(auth.includes("href=\"'+ROOT+'/login\">Sign in"));
  assert.ok(!auth.includes('href=ROOT+"/login"'));
});

test('admin guard clears only the admin session when server-side role access is revoked', () => {
  const guard = read('src/components/admin-guard.js');
  assert.match(guard, /if \(response\.status === 403\) \{\s*clearSession\(\);\s*throw new Error\('This account no longer has administrator access\.'\);\s*\}/);
  const clear = guard.slice(guard.indexOf('const clearSession'), guard.indexOf('if (!token)'));
  assert.match(clear, /tsz_admin_auth_token/);
  assert.doesNotMatch(clear, /tsz_auth_token/);
  assert.match(guard, /if \(response\.status === 401\) \{\s*clearSession\(\)/);
  assert.match(guard, /if \(!response\.ok\) throw new Error\('Unable to verify administrator access\.'\)/);
});

test('admin dashboard clears revoked admin sessions without touching student sessions', () => {
  const dashboard = read('src/components/admin-dashboard.js');
  const clear = dashboard.slice(dashboard.indexOf('const clearAdminSession'), dashboard.indexOf('const redirectToLogin'));
  assert.match(clear, /tsz_admin_auth_token/);
  assert.doesNotMatch(clear, /tsz_auth_token/);
  assert.match(dashboard, /response\.status===401\|\|response\.status===403/);
  assert.match(dashboard, /cache:'no-store'/);
  assert.match(dashboard, /if\(!message\)return/);
});

test('admin role management keeps role data visible when identity lookup is temporarily unavailable', () => {
  const roles = read('src/components/admin-roles.js');
  assert.match(roles, /Promise\.allSettled/);
  assert.match(roles, /rolesResult\.status==='rejected'/);
  assert.match(roles, /panel\.hidden=true/);
  assert.match(roles, /SUPER_ADMIN/);
  const clear = roles.slice(roles.indexOf('const clearAdminSession'), roles.indexOf('const redirectToLogin'));
  assert.match(clear, /tsz_admin_auth_token/);
  assert.doesNotMatch(clear, /tsz_auth_token/);
  assert.match(roles, /response\.status===401\|\|response\.status===403/);
});

test('Passage Studio clears revoked admin credentials but preserves student sessions', () => {
  const studio = read('src/components/admin-passages.js');
  const clear = studio.slice(studio.indexOf('const clearAdminSession'), studio.indexOf('const redirectToAdminLogin'));
  assert.match(clear, /tsz_admin_auth_token/);
  assert.doesNotMatch(clear, /tsz_auth_token/);
  assert.match(studio, /response\.status===401\|\|response\.status===403/);
  assert.match(studio, /cache:'no-store'/);
  assert.match(studio, /location\.replace\('\/admin\/login\?redirect='/);
});

test('admin examination controller remains syntactically valid and disables caching for authenticated requests', () => {
  const source = read('src/components/admin-exams.js');
  assert.equal(source.includes('\\n if(!response.ok)'), false);
  assert.match(source, /cache:'no-store'/);
  assert.doesNotThrow(() => new Function(source));
});

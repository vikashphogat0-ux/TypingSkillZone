import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [passageController, worker, adminGuard, loginPage] = await Promise.all([
  readFile(new URL('../src/components/passages.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/index.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/admin-guard.js', import.meta.url), 'utf8'),
  readFile(new URL('../login.html', import.meta.url), 'utf8')
]);

test('first visit to an exam passage library ensures the signed-in student profile before loading passages', () => {
  const loadExam = passageController.indexOf("api('/api/exams/'+encodeURIComponent(examCode))");
  const ensureProfile = passageController.indexOf("api('/api/student/profiles/ensure'");
  const loadPassages = passageController.indexOf("api('/api/practice/passages?profileId='");
  assert.ok(loadExam >= 0, 'exam metadata must be resolved first');
  assert.ok(ensureProfile > loadExam, 'profile ensure must follow exam resolution');
  assert.ok(loadPassages > ensureProfile, 'passages must load only after profile ensure');
  assert.match(passageController, /body:JSON\.stringify\(\{examId:Number\(exam\.id\)\}\)/);
  assert.match(passageController, /profile=ensured\.profile/);
});

test('profile ensure endpoint is student-authenticated and accepts only a positive exam ID', () => {
  assert.match(worker, /app\.use\('\/api\/student\/\*', authMiddleware, studentMiddleware\)/);
  assert.match(worker, /app\.post\('\/api\/student\/profiles\/ensure', zValidator\('json', z\.object\(\{ examId: z\.number\(\)\.int\(\)\.positive\(\) \}\)\.strict\(\)/);
  assert.match(worker, /const \{ examId \} = c\.req\.valid\('json'\)/);
  assert.match(worker, /WHERE id = \? AND status = 'active'/);
  assert.match(worker, /isApprovedExamProfileCode\(exam\.code\)/);
});

test('profile ensure reuses the current active profile and creates only a missing one for the authenticated user', () => {
  const start = worker.indexOf("app.post('/api/student/profiles/ensure'");
  const end = worker.indexOf("app.post('/api/student/profiles'", start + 1);
  const route = worker.slice(start, end);
  assert.match(route, /SELECT \* FROM student_profiles WHERE user_id = \? AND exam_id = \? AND status = 'active'/);
  assert.match(route, /if \(!profile\) \{/);
  assert.match(route, /INSERT INTO student_profiles \(user_id, exam_id, language, keyboard, priority, progress, status, created_at, updated_at\)/);
  assert.match(route, /WHERE id = \? AND user_id = \?/);
  assert.match(route, /return c\.json\(\{ success: true, profile \}/);
});

test('admin and student browser sessions remain isolated during sign-in and admin authorization', () => {
  assert.match(loginPage, /const sessionPrefix = isAdminLogin \? 'tsz_admin_' : 'tsz_'/);
  assert.match(loginPage, /localStorage\.setItem\(sessionPrefix \+ 'auth_token', result\.token\)/);
  assert.match(adminGuard, /tsz_admin_auth_token/);
  assert.doesNotMatch(adminGuard, /getItem\('tsz_auth_token'\)/);
  assert.doesNotMatch(adminGuard, /removeItem\('tsz_auth_token'\)/);
});

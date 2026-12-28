import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Hono } from 'hono';
import { registerLegacyPageRedirects } from '../src/legacy-page-redirects.js';

const createApp = () => {
  const app = new Hono();
  registerLegacyPageRedirects(app);
  return app;
};

test('direct legacy HTML pages redirect to the clean frontend routes', async () => {
  const app = createApp();
  const cases = [
    ['/index.html', '/'],
    ['/about.html', '/about'],
    ['/contact.html', '/contact'],
    ['/privacy.html', '/privacy'],
    ['/terms.html', '/terms'],
    ['/resources.html', '/resources'],
    ['/login.html', '/login'],
    ['/register.html', '/register'],
    ['/forgot-password.html', '/forgot-password'],
    ['/reset-password.html', '/reset-password'],
    ['/dashboard.html', '/dashboard'],
    ['/practice.html', '/practice'],
    ['/passages.html', '/passages'],
    ['/exams.html', '/exams'],
    ['/results.html', '/results'],
    ['/analytics.html', '/analytics'],
    ['/profile.html', '/profile'],
    ['/mock-exams.html', '/exams'],
    ['/pricing.html', '/register'],
    ['/subscription.html', '/dashboard'],
    ['/admin.html', '/admin'],
    ['/admin-students.html', '/admin/students'],
    ['/admin-institutes.html', '/admin/institutes'],
    ['/admin-exams.html', '/admin/profiles'],
    ['/admin-exam-profiles.html', '/admin/profiles'],
    ['/admin-passages.html', '/admin/passages'],
    ['/admin-roles.html', '/admin/roles'],
    ['/admin-content.html', '/admin/passages'],
    ['/admin-audit-logs.html', '/admin/audit'],
    ['/admin-diagnostics.html', '/admin/diagnostics']
  ];
  for (const [path, target] of cases) {
    const response = await app.request(path);
    assert.equal(response.status, 308, path);
    assert.equal(response.headers.get('Location'), target, path);
  }
});

test('legacy simulator, exam-detail and result-detail links preserve valid identifiers', async () => {
  const app = createApp();
  const testResponse = await app.request('/test.html?profileId=7&passageId=12&displayMode=highlighted');
  assert.equal(testResponse.status, 308);
  assert.equal(testResponse.headers.get('Location'), '/test/7/12?displayMode=highlighted');

  const invalidTest = await app.request('/test.html?profileId=0&passageId=bad');
  assert.equal(invalidTest.headers.get('Location'), '/exams');

  const exam = await app.request('/exam-detail.html?code=AIIMS_CRE_LDC_UDC_JAA_SAA_EN');
  assert.equal(exam.headers.get('Location'), '/exams/AIIMS_CRE_LDC_UDC_JAA_SAA_EN');

  const result = await app.request('/result-detail.html?resultId=42');
  assert.equal(result.headers.get('Location'), '/results/42');
});

test('legacy canonical routes converge on the same clean workspaces', async () => {
  const app = createApp();
  const cases = [
    ['/dashboard/practice', '/practice'],
    ['/dashboard/mock-exams', '/exams'],
    ['/dashboard/passages', '/passages'],
    ['/dashboard/results', '/results'],
    ['/dashboard/analytics', '/analytics'],
    ['/dashboard/profile', '/profile'],
    ['/dashboard/subscription', '/dashboard'],
    ['/library', '/passages'],
    ['/mock-exams', '/exams'],
    ['/pricing', '/register'],
    ['/subscription', '/dashboard'],
    ['/admin/exams', '/admin/profiles'],
    ['/admin/exam-profiles', '/admin/profiles'],
    ['/admin/audit-logs', '/admin/audit'],
    ['/admin/content', '/admin/passages'],
    ['/admin/content/paragraphs', '/admin/passages'],
    ['/test/7/next', '/passages?profileId=7'],
    ['/guidelines', '/resources#guidelines'],
    ['/keyboard-layouts', '/resources#keyboard-layouts'],
    ['/help', '/resources#faq']
  ];
  for (const [path, target] of cases) {
    const response = await app.request(path);
    assert.equal(response.status, 308, path);
    assert.equal(response.headers.get('Location'), target, path);
  }
});

test('all redirected root HTML pages are configured to run through the Worker first', async () => {
  const wrangler = await readFile(new URL('../wrangler.toml', import.meta.url), 'utf8');
  for (const page of [
    'index.html','about.html','contact.html','privacy.html','terms.html','resources.html',
    'login.html','register.html','forgot-password.html','reset-password.html','dashboard.html',
    'practice.html','passages.html','exams.html','results.html','analytics.html','profile.html',
    'mock-exams.html','pricing.html','subscription.html','test.html','exam-detail.html',
    'result-detail.html','admin.html','admin-students.html','admin-institutes.html',
    'admin-exams.html','admin-exam-profiles.html','admin-passages.html','admin-roles.html',
    'admin-content.html','admin-audit-logs.html','admin-diagnostics.html'
  ]) assert.ok(wrangler.includes('"/'+page+'"'), 'Worker-first routing is missing /'+page);
  for (const route of ['/admin/exams','/admin/exam-profiles','/admin/audit-logs','/admin/content','/admin/content/*']) {
    assert.ok(!wrangler.includes('"' + route + '"'), route + ' is redundant with /admin/*');
  }
});

test('the clean admin workspace owns institute management', async () => {
  const admin = await readFile(new URL('../frontend/app/admin.js', import.meta.url), 'utf8');
  const worker = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(admin, /if\(route==='\/admin\/institutes'\)\{await renderInstitutes\(\);return;\}/);
  assert.match(admin, /api\('\/api\/institutes'/);
  assert.match(admin, /data-institute-status/);
  assert.match(worker, /registerLegacyPageRedirects\(app\)/);
  assert.match(worker, /'\/admin\/institutes'/);
});

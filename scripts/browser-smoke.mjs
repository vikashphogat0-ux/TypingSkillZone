import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';

const root = process.cwd();
const port = Number(process.env.BROWSER_SMOKE_PORT || 8787);
const baseURL = `http://127.0.0.1:${port}`;
const pages = fs.readdirSync(root)
  .filter(name => name.toLowerCase().endsWith('.html'))
  .sort();

if (pages.length < 30) {
  throw new Error(`Expected at least 30 root HTML pages; found ${pages.length}. Check page discovery.`);
}

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff'
};

const server = http.createServer((request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, baseURL).pathname);
  } catch {
    response.writeHead(400).end('Bad request');
    return;
  }
  if (pathname === '/') pathname = '/index.html';
  if (pathname === '/login' || pathname === '/admin/login') pathname = '/login.html';
  if (pathname === '/admin') pathname = '/admin.html';
  if (pathname === '/admin/passages') pathname = '/admin-passages.html';
  if (pathname === '/admin/diagnostics') pathname = '/admin-diagnostics.html';
  const filename = path.resolve(root, `.${pathname}`);
  if (filename !== root && !filename.startsWith(root + path.sep)) {
    response.writeHead(403).end('Forbidden');
    return;
  }
  fs.stat(filename, (error, stat) => {
    if (error || !stat.isFile()) {
      response.writeHead(404).end('Not found');
      return;
    }
    response.writeHead(200, {
      'Content-Type': mimeTypes[path.extname(filename).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    fs.createReadStream(filename).pipe(response);
  });
});

await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(port, '127.0.0.1', resolve);
});

let browser;
const failures = [];
const missingTitles = [];
const results = [];

try {
  browser = await chromium.launch({ headless: true });
  const faviconResponse = await fetch(`${baseURL}/favicon.ico`);
  if (!faviconResponse.ok) failures.push(`favicon.ico: expected HTTP 200, received ${faviconResponse.status}`);
  const faviconType = faviconResponse.headers.get('content-type') || '';
  if (!faviconType.includes('image/x-icon')) failures.push(`favicon.ico: expected image/x-icon content type, received ${faviconType || 'none'}`);
  for (const filename of pages) {
    const page = await browser.newPage();
    await page.addInitScript(() => {
      localStorage.setItem('tsz_admin_auth_token', 'browser-smoke-admin-token');
      localStorage.setItem('tsz_auth_token', 'browser-smoke-student-token');
    });
    await page.route('**/api/admin/me', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ user: { id: 1, name: 'Browser Smoke Admin', role: 'SUPER_ADMIN' } })
    }));
    await page.route('**/api/user/profile', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ user: { id: 2, name: 'Browser Smoke Student', role: 'STUDENT' } })
    }));
    await page.route('**/api/admin/dashboard', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ counts: {}, recentResults: [], activity: [] })
    }));
    if (filename === 'passages.html') {
      await page.route('**/api/exams/SMOKE', route => route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ exam: { id: 999, code: 'SMOKE', name: 'Browser Smoke Exam', language: 'English', duration_minutes: 10 } })
      }));
      await page.route('**/api/student/profiles/ensure', route => route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ profile: { id: 999, exam_id: 999, language: 'English', duration_minutes: 10 } })
      }));
      await page.route('**/api/practice/passages?profileId=999', route => route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ passages: [], availability: { publishedPassages: 0 } })
      }));
    }
    const pageErrors = [];
    const resourceErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('response', response => {
      const request = response.request();
      const type = request.resourceType();
      if (['script', 'stylesheet', 'image', 'font'].includes(type)
        && response.status() >= 400
        && new URL(response.url()).hostname === '127.0.0.1') {
        resourceErrors.push(`${response.status()} ${response.url()}`);
      }
    });
    page.on('requestfailed', request => {
      const type = request.resourceType();
      if (['script', 'stylesheet', 'image', 'font'].includes(type)
        && new URL(request.url()).hostname === '127.0.0.1') {
        resourceErrors.push(`FAILED ${request.url()} (${request.failure()?.errorText || 'unknown'})`);
      }
    });

    try {
      const targetURL = filename === 'passages.html' ? `${baseURL}/passages.html?examCode=SMOKE` : `${baseURL}/${filename}`;
      const response = await page.goto(targetURL, {
        waitUntil: 'load',
        timeout: 10000
      });
      await page.waitForTimeout(150);
      if (!response || response.status() >= 400) {
        failures.push(`${filename}: navigation returned ${response?.status() ?? 'no response'}`);
      }
      const title = await page.title();
      if (!title.trim()) {
        missingTitles.push(filename);
        const diagnostic = await page.evaluate(() => ({
          url: location.href,
          titleCount: document.querySelectorAll('head title').length,
          titleText: document.querySelector('head title')?.textContent ?? null,
          head: document.head?.innerHTML.slice(0, 1600) ?? null,
          authTokenPresent: Boolean(localStorage.getItem('tsz_auth_token'))
        }));
        failures.push(filename + ': browser document title is empty after page load; diagnostic=' + JSON.stringify(diagnostic));
      }
      if (pageErrors.length) failures.push(`${filename}: JavaScript errors: ${pageErrors.join(' | ')}`);
      if (resourceErrors.length) failures.push(`${filename}: local asset errors: ${resourceErrors.join(' | ')}`);
      results.push({ page: filename, status: response?.status() ?? null, title });
    } catch (error) {
      failures.push(`${filename}: ${error.message}`);
    } finally {
      await page.close();
    }
  }


  // Exercise authenticated student dashboard data rendering with isolated API fixtures.
  const studentDashboard = await browser.newPage();
  await studentDashboard.addInitScript(() => localStorage.setItem('tsz_auth_token', 'browser-smoke-student-token'));
  await studentDashboard.route('**/api/user/profile', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ user: { id: 2, name: 'Smoke Student', plan: 'free', profileCompletion: 75 } })
  }));
  await studentDashboard.route('**/api/student/profiles', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ profiles: [{ id: 31, exam_id: 41, language: 'English', progress: 20 }] })
  }));
  const studentResultRequests = [];
  studentDashboard.on('request', request => { if (new URL(request.url()).pathname === '/api/results') studentResultRequests.push(request.url()); });
  await studentDashboard.route(/\/api\/results(?:\?.*)?$/, route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ results: [{ id: 51, examination_profile_id: 31, examination_code: 'SMOKE', passage_number: 1, net_wpm: 42, accuracy: 96, time_taken: 120, historical_integrity: 'verified', created_at: new Date().toISOString() }], hasMore: false })
  }));
  await studentDashboard.route('**/api/exams', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ exams: [{ id: 41, code: 'SMOKE', name: 'Browser Smoke Examination', language: 'English' }] })
  }));
  const studentErrors = [];
  studentDashboard.on('pageerror', error => studentErrors.push(error.message));
  await studentDashboard.goto(`${baseURL}/dashboard.html`, { waitUntil: 'load' });
  await studentDashboard.waitForFunction(() => document.querySelectorAll('#stats-grid .stat-card .stat-value').length === 6, null, { timeout: 10000 });
  const firstStat = await studentDashboard.locator('#stats-grid .stat-card .stat-value').first().textContent();
  if (firstStat?.trim() !== '1') {
    const diagnostic = await studentDashboard.evaluate(() => ({ stats: document.querySelector('#stats-grid')?.textContent, notice: document.querySelector('#dashboard-data-notice')?.textContent, activity: document.querySelector('#activity-list')?.textContent }));
    failures.push(`dashboard.html: expected one verified saved attempt, received ${firstStat?.trim() || 'no value'}; resultRequests=${JSON.stringify(studentResultRequests)}; state=${JSON.stringify(diagnostic)}`);
  }
  const studentState = await studentDashboard.evaluate(() => ({
    welcome: document.querySelector('#welcome-name')?.textContent,
    profile: document.querySelector('#profiles-grid')?.textContent,
    activity: document.querySelector('#activity-list')?.textContent,
    stats: document.querySelector('#stats-grid')?.textContent
  }));
  if (studentState.welcome !== 'Smoke') failures.push(`dashboard.html: authenticated student greeting mismatch (${studentState.welcome})`);
  if (!studentState.profile?.includes('Browser Smoke Examination')) failures.push('dashboard.html: authenticated examination profile did not render');
  if (!studentState.activity?.includes('42 WPM')) failures.push('dashboard.html: recent activity did not render mocked result');
  if (studentErrors.length) failures.push(`dashboard.html: authenticated workflow JavaScript errors: ${studentErrors.join(' | ')}`);
  await studentDashboard.close();

  // Saved dashboard results must remain visible when only the public exam catalogue fails.
  const catalogueOutageDashboard = await browser.newPage();
  await catalogueOutageDashboard.addInitScript(() => localStorage.setItem('tsz_auth_token', 'browser-smoke-student-token'));
  await catalogueOutageDashboard.route('**/api/user/profile', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ user: { id: 2, name: 'Smoke Student', plan: 'free', profileCompletion: 75 } })
  }));
  await catalogueOutageDashboard.route('**/api/student/profiles', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ profiles: [{ id: 31, exam_id: 41, exam_code: 'SMOKE', exam_name: 'Stored Examination Name', language: 'English', progress: 20 }] })
  }));
  await catalogueOutageDashboard.route(/\/api\/results(?:\?.*)?$/, route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ results: [{ id: 51, examination_profile_id: 31, examination_code: 'SMOKE', exam_name: 'Stored Examination Name', passage_number: 1, net_wpm: 42, accuracy: 96, time_taken: 120, historical_integrity: 'verified', created_at: new Date().toISOString() }], hasMore: false })
  }));
  await catalogueOutageDashboard.route('**/api/exams*', route => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Catalogue temporarily unavailable' })
  }));
  const outageErrors = [];
  catalogueOutageDashboard.on('pageerror', error => outageErrors.push(error.message));
  await catalogueOutageDashboard.goto(`${baseURL}/dashboard.html`, { waitUntil: 'load' });
  await catalogueOutageDashboard.waitForFunction(() => document.querySelectorAll('#stats-grid .stat-card .stat-value').length === 6, null, { timeout: 10000 }).catch(async error => {
    const diagnostic = await catalogueOutageDashboard.evaluate(() => ({
      url: location.href,
      stats: document.querySelector('#stats-grid')?.textContent,
      notice: document.querySelector('#dashboard-data-notice')?.textContent,
      profile: document.querySelector('#profiles-grid')?.textContent,
      activity: document.querySelector('#activity-list')?.textContent
    }));
    throw new Error('Catalogue-outage dashboard did not finish rendering: ' + JSON.stringify(diagnostic) + '; ' + error.message);
  });
const outageTotalTests = await catalogueOutageDashboard.locator('#stats-grid .stat-card .stat-value').first().textContent();
if (outageTotalTests?.trim() !== '1') failures.push(`dashboard.html: expected one verified saved attempt during catalogue outage, received ${outageTotalTests?.trim() || 'no value'}`);
  const outageState = await catalogueOutageDashboard.evaluate(() => ({
    profile: document.querySelector('#profiles-grid')?.textContent,
    activity: document.querySelector('#activity-list')?.textContent,
    notice: document.querySelector('#dashboard-data-notice')?.textContent
  }));
  if (!outageState.profile?.includes('Stored Examination Name')) failures.push('dashboard.html: profile did not use its stored examination name during catalogue outage');
  if (!outageState.activity?.includes('Stored Examination Name') || !outageState.activity?.includes('42 WPM')) failures.push('dashboard.html: saved activity was hidden during catalogue outage');
  if (!outageState.notice?.includes('examination catalogue')) failures.push('dashboard.html: catalogue outage was not reported to the student');
  if (outageErrors.length) failures.push(`dashboard.html: catalogue-outage JavaScript errors: ${outageErrors.join(' | ')}`);
  await catalogueOutageDashboard.close();

  // Student session expiry must clear the session and return to the login page.
  const expiredStudent = await browser.newPage();
  await expiredStudent.addInitScript(() => {
    if (!sessionStorage.getItem('__browserSmokeStudentSeeded')) {
      localStorage.setItem('tsz_auth_token', 'expired-student-token');
      sessionStorage.setItem('__browserSmokeStudentSeeded', 'true');
    }
  });
  await expiredStudent.route('**/api/user/profile', route => route.fulfill({
    status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Session expired' })
  }));
  await expiredStudent.goto(`${baseURL}/dashboard.html`, { waitUntil: 'load' });
  await expiredStudent.waitForURL(url => url.pathname === '/login', { timeout: 5000 });
  const studentTokenAfterExpiry = await expiredStudent.evaluate(() => localStorage.getItem('tsz_auth_token'));
  if (studentTokenAfterExpiry !== null) failures.push('dashboard.html: expired student token was not cleared');
  await expiredStudent.close();

  // Administrator guard and dashboard must verify role and render live dashboard data.
  const adminDashboard = await browser.newPage();
  await adminDashboard.addInitScript(() => localStorage.setItem('tsz_admin_auth_token', 'browser-smoke-admin-token'));
  await adminDashboard.route('**/api/admin/me', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ user: { id: 1, name: 'Smoke Administrator', role: 'SUPER_ADMIN' } })
  }));
  await adminDashboard.route('**/api/admin/dashboard', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({
      counts: { users: 12, active_users: 10, pending_users: 2, institutes: 3, active_examinations: 41, published_passages: 20, passages: 24, results: 8 },
      recentResults: [], activity: []
    })
  }));
  await adminDashboard.route('**/api/admin/exams', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ exams: [{ id: 41, code: 'SMOKE', name: 'Browser Smoke Examination', language: 'English', keyboard: 'QWERTY', duration_minutes: 10 }] })
  }));
  await adminDashboard.route('**/api/admin/passages/next-number?examId=41', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ nextNumber: 1 })
  }));
  await adminDashboard.route('**/api/admin/passages?limit=500&status=all', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ passages: [] })
  }));
  await adminDashboard.route('**/api/admin/passages/groups', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ groups: [] })
  }));
  const adminErrors = [];
  adminDashboard.on('pageerror', error => adminErrors.push(error.message));
  await adminDashboard.goto(`${baseURL}/admin.html`, { waitUntil: 'load' });
  await adminDashboard.waitForFunction(() => document.body.dataset.adminVerified === 'true', null, { timeout: 5000 });
  await adminDashboard.waitForFunction(() => document.querySelector('#admin-count-exams')?.textContent === '41', null, { timeout: 5000 });
  const adminState = await adminDashboard.evaluate(() => ({
    verified: document.body.dataset.adminVerified,
    name: document.querySelector('#admin-name')?.textContent,
    passages: document.querySelector('#admin-count-passages')?.textContent,
    exams: document.querySelector('#admin-count-exams')?.textContent
  }));
  if (adminState.name !== 'Smoke Administrator') failures.push(`admin.html: verified administrator identity not rendered (${adminState.name})`);
  if (adminState.passages !== '20' || adminState.exams !== '41') failures.push('admin.html: dashboard counts did not render mocked values');
  if (adminErrors.length) failures.push(`admin.html: authenticated workflow JavaScript errors: ${adminErrors.join(' | ')}`);
  await adminDashboard.locator('.admin-dashboard-links a[href="/admin/passages"]').click();
  await adminDashboard.waitForURL(url => url.pathname === '/admin/passages', { timeout: 5000 });
  await adminDashboard.waitForFunction(() => document.body.dataset.adminVerified === 'true' && document.querySelector('#passage-count')?.textContent === '0 of 0 passages', null, { timeout: 5000 });
  const studioState = await adminDashboard.evaluate(() => ({
    title: document.title,
    verified: document.body.dataset.adminVerified,
    exam: document.querySelector('#passage-exam')?.value,
    count: document.querySelector('#passage-count')?.textContent,
    empty: document.querySelector('#passage-table .empty-row')?.textContent,
    activeNavigation: document.querySelector('.admin-sidebar-nav .nav-link[aria-current="page"]')?.getAttribute('href')
  }));
  if (!studioState.title.includes('Passage Studio')) failures.push('admin/passages: Passage Studio document title did not load');
  if (studioState.verified !== 'true') failures.push('admin/passages: administrator verification did not persist across navigation');
  if (studioState.exam !== '41') failures.push('admin/passages: examination selector did not load authenticated exam data');
  if (studioState.count !== '0 of 0 passages' || !studioState.empty?.includes('No passages')) failures.push('admin/passages: passage library did not render the empty-state fixture');
  if (studioState.activeNavigation !== '/admin/passages') failures.push('admin/passages: Passage Studio navigation item is not active');
  if (adminErrors.length) failures.push(`admin/passages: authenticated workflow JavaScript errors: ${adminErrors.join(' | ')}`);
  await adminDashboard.close();

  // A privileged account must not remain in the student workspace.
  const privilegedStudent = await browser.newPage();
  await privilegedStudent.addInitScript(() => {
    if (!sessionStorage.getItem('__browserSmokePrivilegedStudentSeeded')) {
      localStorage.setItem('tsz_auth_token', 'browser-smoke-privileged-student-token');
      sessionStorage.setItem('__browserSmokePrivilegedStudentSeeded', 'true');
    }
  });
  await privilegedStudent.route('**/api/user/profile', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ user: { id: 3, name: 'Smoke Admin User', role: 'ADMIN' } })
  }));
  await privilegedStudent.goto(`${baseURL}/dashboard.html`, { waitUntil: 'load' });
  await privilegedStudent.waitForTimeout(750);
  const privilegedStudentUrl = new URL(privilegedStudent.url());
  if (privilegedStudentUrl.pathname !== '/admin/login') failures.push('dashboard.html: privileged student was not redirected to administrator sign-in (' + privilegedStudentUrl.pathname + privilegedStudentUrl.search + ')');
  await privilegedStudent.close();

  // The full-screen test entry point must enforce the same student role boundary.
  const privilegedTest = await browser.newPage();
  await privilegedTest.addInitScript(() => localStorage.setItem('tsz_auth_token', 'browser-smoke-privileged-test-token'));
  await privilegedTest.route('**/api/user/profile', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ user: { id: 4, name: 'Smoke Test Admin', role: 'EXAM_MANAGER' } })
  }));
  await privilegedTest.goto(`${baseURL}/test.html`, { waitUntil: 'load' });
  await privilegedTest.waitForTimeout(750);
  const privilegedTestUrl = new URL(privilegedTest.url());
  if (privilegedTestUrl.pathname !== '/admin/login') failures.push('test.html: privileged account was not redirected away from the typing test (' + privilegedTestUrl.pathname + privilegedTestUrl.search + ')');
  await privilegedTest.close();

  // A signed-in user without an administrator role must be denied the admin workspace.
  const deniedAdmin = await browser.newPage();
  await deniedAdmin.addInitScript(() => {
    if (!sessionStorage.getItem('__browserSmokeDeniedAdminSeeded')) {
      localStorage.setItem('tsz_admin_auth_token', 'browser-smoke-non-admin-token');
      sessionStorage.setItem('__browserSmokeDeniedAdminSeeded', 'true');
    }
  });
  await deniedAdmin.route('**/api/admin/me', route => route.fulfill({
    status: 403, contentType: 'application/json',
    body: JSON.stringify({ error: 'Administrator access required' })
  }));
  await deniedAdmin.goto(`${baseURL}/admin.html`, { waitUntil: 'load' });
  await deniedAdmin.waitForTimeout(750);
  const deniedAdminUrl = new URL(deniedAdmin.url());
  if (deniedAdminUrl.pathname !== '/admin/login') failures.push('admin.html: non-admin role was not redirected to administrator sign-in (' + deniedAdminUrl.pathname + deniedAdminUrl.search + ')');
  await deniedAdmin.close();

  // Administrator session expiry must use the dedicated admin login route and clear only its token.
  const expiredAdmin = await browser.newPage();
  await expiredAdmin.addInitScript(() => {
    if (!sessionStorage.getItem('__browserSmokeAdminSeeded')) {
      localStorage.setItem('tsz_admin_auth_token', 'expired-admin-token');
      localStorage.setItem('tsz_auth_token', 'unrelated-student-token');
      sessionStorage.setItem('__browserSmokeAdminSeeded', 'true');
    }
  });
  await expiredAdmin.route('**/api/admin/me', route => route.fulfill({
    status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Session expired' })
  }));
  await expiredAdmin.goto(`${baseURL}/admin.html`, { waitUntil: 'load' });
  await expiredAdmin.waitForURL(url => url.pathname === '/admin/login', { timeout: 5000 });
  const adminSessionState = await expiredAdmin.evaluate(() => ({
    admin: localStorage.getItem('tsz_admin_auth_token'),
    student: localStorage.getItem('tsz_auth_token')
  }));
  if (adminSessionState.admin !== null) failures.push('admin.html: expired administrator token was not cleared (' + JSON.stringify(adminSessionState) + ')');
  await expiredAdmin.close();

  // Saved result history must remain available when the optional exam catalogue is unavailable.
  const resilientResults = await browser.newPage();
  await resilientResults.addInitScript(() => localStorage.setItem('tsz_auth_token', 'browser-smoke-student-token'));
  await resilientResults.route('**/api/user/profile', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ user: { id: 2, name: 'Smoke Student', role: 'STUDENT' } })
  }));
  await resilientResults.route('**/api/results?limit=250', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ results: [{ id: 501, created_at: '2026-12-25T10:00:00.000Z', exam_name: 'Saved Result Examination', examination_code: 'SAVED_SMOKE', passage_number: 2, typed_keystrokes: 1200, words_at_keystrokes: 240, tentative_wpm: 48, gross_wpm: 48, total_errors: 3, net_wpm: 45, accuracy: 97.5, marks_obtained: 18, maximum_marks: 20, time_taken: 300, qualification: 'qualified', source: 'exam', typed_text_available: true }] })
  }));
  await resilientResults.route('**/api/exams', route => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Catalogue temporarily unavailable' })
  }));
  const resultErrors = [];
  resilientResults.on('pageerror', error => resultErrors.push(error.message));
  await resilientResults.goto(`${baseURL}/results.html`, { waitUntil: 'load' });
  await resilientResults.waitForFunction(() => document.querySelector('#result-count')?.textContent === '1 of 1 saved attempts', null, { timeout: 5000 });
  const resultState = await resilientResults.evaluate(() => ({
    row: document.querySelector('#result-table')?.textContent,
    total: document.querySelector('#result-total')?.textContent,
    noticeHidden: document.querySelector('#student-notice')?.hidden
  }));
  if (!resultState.row?.includes('Saved Result Examination') || resultState.total !== '1' || !resultState.noticeHidden) failures.push('results.html: saved result history failed when the optional exam catalogue was unavailable (' + JSON.stringify(resultState) + ')');
  if (resultErrors.length) failures.push('results.html: catalogue outage caused authenticated workflow JavaScript errors: ' + resultErrors.join(' | '));
  await resilientResults.close();

  // Examination catalogue search, language filters, empty state and safe profile rendering.
  const catalogue = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await catalogue.route('**/api/exams', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ exams: [
      { id: 41, code: 'SSC_CGL_SMOKE', name: 'SSC CGL Browser Smoke', language: 'English' },
      { id: 42, code: 'RRB_NTPC_SMOKE', name: 'Railway NTPC Browser Smoke', language: 'Hindi' },
      { id: 43, code: 'SAFE_RENDER_SMOKE', name: '<img src=x onerror=alert(1)>', language: 'English' }
    ] })
  }));
  const catalogueErrors = [];
  catalogue.on('pageerror', error => catalogueErrors.push(error.message));
  await catalogue.goto(`${baseURL}/exams.html`, { waitUntil: 'load' });
  await catalogue.waitForFunction(() => document.querySelector('#exams-count')?.textContent === '3 active profiles', null, { timeout: 5000 });
  if (await catalogue.locator('#exam-grid .exam-tile').count() !== 3) failures.push('exams.html: active profile catalogue did not render all API profiles');
  await catalogue.locator('#exam-search').fill('Railway');
  if (await catalogue.locator('#exam-grid .exam-tile').count() !== 1
    || !(await catalogue.locator('#exams-count').textContent()).includes('1 of 3')) {
    failures.push('exams.html: search did not filter profile names and update the result count');
  }
  await catalogue.locator('#exam-search').fill('');
  await catalogue.locator('#language-filters [data-language="hindi"]').click();
  if (await catalogue.locator('#exam-grid .exam-tile').count() !== 1
    || await catalogue.locator('#language-filters [data-language="hindi"]').getAttribute('aria-pressed') !== 'true') {
    failures.push('exams.html: language filter did not restrict profiles and expose its selected state');
  }
  await catalogue.locator('#exam-search').fill('SSC');
  if (await catalogue.locator('#exam-grid .exam-tile').count() !== 0
    || await catalogue.locator('#exams-empty').isHidden()) {
    failures.push('exams.html: combined search and language filters did not expose the empty state');
  }
  await catalogue.locator('#reset-exam-filters').click();
  if (await catalogue.locator('#exam-grid .exam-tile').count() !== 3
    || await catalogue.locator('#exam-search').inputValue() !== ''
    || await catalogue.locator('#language-filters [data-language="all"]').getAttribute('aria-pressed') !== 'true') {
    failures.push('exams.html: clear-filters control did not restore the complete catalogue and selected state');
  }
  const unsafeProfile = catalogue.locator('#exam-grid .exam-tile').filter({ hasText: '<img src=x onerror=alert(1)>' });
  if (await unsafeProfile.count() !== 1 || await unsafeProfile.locator('img').count() !== 0) {
    failures.push('exams.html: profile names were not rendered as escaped text');
  }
  if (catalogueErrors.length) failures.push('exams.html: catalogue interaction JavaScript errors: ' + catalogueErrors.join(' | '));
  await catalogue.close();

  // Practice centre exposes existing profiles and the canonical exam catalogue entry point only.
  const practice = await browser.newPage();
  await practice.addInitScript(() => localStorage.setItem('tsz_auth_token', 'browser-smoke-student-token'));
  const practiceExam = {
    id: 42, code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI', name: 'AIIMS CRE Hindi', language: 'Hindi',
    duration_minutes: 15, keyboard: 'Mangal Inscript'
  };
  await practice.route('**/api/user/profile', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ user: { id: 2, name: 'Smoke Student', role: 'STUDENT' } })
  }));
  await practice.route('**/api/student/profiles', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ profiles: [] })
  }));
  await practice.route('**/api/exams', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ exams: [practiceExam] })
  }));
  let unexpectedProfileCreation = false;
  await practice.route('**/api/student/profiles/ensure', route => {
    unexpectedProfileCreation = true;
    return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Profile ensure should only run in the passage workflow.' }) });
  });
  const practiceErrors = [];
  practice.on('pageerror', error => practiceErrors.push(error.message));
  await practice.goto(`${baseURL}/practice.html`, { waitUntil: 'load' });
  await practice.locator('#practice-profiles').waitFor({ state: 'visible' });
  if (await practice.locator('#add-profile-panel, #add-profile-form, #profile-exam, #profile-keyboard, #profile-submit').count()) {
    failures.push('practice.html: obsolete manual profile creation controls remain visible in the DOM');
  }
  if (!(await practice.locator('#practice-profiles').textContent()).includes('Choose an examination to begin')
    || await practice.locator('#practice-profiles a[href="/exams"]').count() !== 1) {
    failures.push('practice.html: empty practice centre does not guide students to the examination catalogue');
  }
  if (unexpectedProfileCreation) failures.push('practice.html: practice centre unexpectedly called the profile ensure endpoint');
  if (practiceErrors.length) failures.push('practice.html: practice centre JavaScript errors: ' + practiceErrors.join(' | '));
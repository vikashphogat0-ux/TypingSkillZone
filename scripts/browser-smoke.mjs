import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';

const root = process.cwd();
const port = Number(process.env.BROWSER_SMOKE_PORT || 8787);
const baseURL = `http://127.0.0.1:${port}`;
const examProfilesFixture = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/exam-catalogue-profiles.json'), 'utf8')).exams;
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
    if (filename === 'index.html' || filename === 'exams.html') {
      await page.route('**/api/exams', route => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ exams: examProfilesFixture })
      }));
    }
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
      if (filename !== 'index.html') {
        const homeControl = page.locator('#tsz-return-home');
        await homeControl.waitFor({ state: 'attached', timeout: 5000 }).catch(() => {});
        const homeState = await page.evaluate(() => {
          const link = document.querySelector('#tsz-return-home');
          return {
            count: document.querySelectorAll('#tsz-return-home').length,
            href: link?.getAttribute('href') || null,
            label: link?.getAttribute('aria-label') || null,
            text: link?.textContent?.trim() || null
          };
        });
        if (homeState.count !== 1 || homeState.href !== '/' || homeState.label !== 'Return to TypingSkillZone home page' || homeState.text !== 'Home') {
          failures.push(filename + ': universal Home control is missing, duplicated or inaccessible (' + JSON.stringify(homeState) + ')');
        }
      } else if (await page.locator('#tsz-return-home').count()) {
        failures.push('index.html: the homepage should not render a redundant Return to Home control');
      }
      if (pageErrors.length) failures.push(`${filename}: JavaScript errors: ${pageErrors.join(' | ')}`);
      if (resourceErrors.length) failures.push(`${filename}: local asset errors: ${resourceErrors.join(' | ')}`);
      if (filename === 'index.html' || filename === 'exams.html') {
        await page.waitForFunction(() => document.querySelectorAll('.exam-category').length === 7, null, { timeout: 10000 });
        const catalogue = await page.evaluate(() => ({
          total: document.querySelectorAll('.exam-profile-card').length,
          categories: [...document.querySelectorAll('.exam-category')].map(section => ({
            key: section.id.replace('category-', ''),
            count: section.querySelectorAll('.exam-profile-card').length
          })),
          cardStyle: getComputedStyle(document.querySelector('.exam-profile-card')).display,
          cardRadius: getComputedStyle(document.querySelector('.exam-profile-card')).borderRadius
        }));
        const expected = { ssc: 5, capf: 14, railway: 4, 'delhi-police': 2, 'up-police': 7, court: 6, aiims: 3 };
        if (catalogue.total !== 41) failures.push(filename + ': expected all 41 active exam profiles, rendered ' + catalogue.total);
        if (JSON.stringify(Object.fromEntries(catalogue.categories.map(item => [item.key, item.count]))) !== JSON.stringify(expected)) {
          failures.push(filename + ': category profile counts differ from the active profile registry: ' + JSON.stringify(catalogue.categories));
        }
        if (catalogue.cardStyle !== 'flex' || catalogue.cardRadius !== '14px') failures.push(filename + ': exam cards do not use the shared profile-card design system');
        if (await page.locator('.exam-category__toggle[aria-expanded=false]').count() !== 7 || await page.locator('.exam-profile-card:visible').count() !== 0) failures.push(filename + ': profiles must be hidden until a category is selected');
        for (const item of catalogue.categories) {
          await page.locator('#category-' + item.key + ' .exam-category__toggle').click();
          const openCount = await page.locator('.exam-category__toggle[aria-expanded=true]').count();
          const visibleCount = await page.locator('.exam-profile-card:visible').count();
          if (openCount !== 1 || visibleCount !== item.count) failures.push(filename + ': category ' + item.key + ' did not exclusively expand its own profiles');
        }
        await page.locator('.exam-profile-card img').evaluateAll(images => images.forEach(img => { img.loading = 'eager'; }));
        await page.waitForFunction(() => [...document.querySelectorAll('.exam-profile-card img')].every(img => img.complete), null, { timeout: 10000 });
        const brokenLogos = await page.locator('.exam-profile-card img').evaluateAll(images => images.filter(img => img.naturalWidth === 0).map(img => img.currentSrc));
        if (brokenLogos.length) failures.push(filename + ': original exam emblem assets failed to load: ' + [...new Set(brokenLogos)].join(', '));
        if (filename === 'exams.html') {
          await page.locator('.category-filter[data-category="capf"]').click();
          await page.waitForFunction(() => document.querySelectorAll('#exam-grid .exam-profile-card').length === 14, null, { timeout: 5000 });
          await page.locator('.category-filter[data-category="all"]').click();
          await page.locator('#exam-search').fill('AIIMS');
          await page.waitForFunction(() => document.querySelectorAll('#exam-grid .exam-profile-card').length === 3, null, { timeout: 5000 });
          await page.locator('#exam-search').fill('');
          await page.waitForFunction(() => document.querySelectorAll('#exam-grid .exam-profile-card').length === 41, null, { timeout: 5000 });
        }
      }


      // Reflow every root page at tablet and narrow-mobile widths. Internal table
      // wrappers may scroll, but the document itself must never overflow sideways.
      const responsiveWidths = [
        { label: 'large-tablet', width: 1024, height: 1366 },
        { label: 'tablet', width: 768, height: 1024 },
        { label: 'mobile', width: 390, height: 844 },
        { label: 'small-mobile', width: 320, height: 720 }
      ];
      const responsiveResults = {};
      for (const viewport of responsiveWidths) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.waitForTimeout(35);
        const layout = await page.evaluate(() => {
          const documentWidth = document.documentElement.scrollWidth;
          const bodyWidth = document.body.scrollWidth;
          const overflowingElements = documentWidth > window.innerWidth + 1 || bodyWidth > window.innerWidth + 1
            ? [...document.body.querySelectorAll('*')].map(element => {
                const rect = element.getBoundingClientRect();
                const style = getComputedStyle(element);
                return {
                  selector: element.tagName.toLowerCase()
                    + (element.id ? '#' + element.id : '')
                    + (typeof element.className === 'string' && element.className.trim()
                      ? '.' + element.className.trim().split(/\\s+/).join('.') : ''),
                  left: Math.round(rect.left),
                  right: Math.round(rect.right),
                  width: Math.round(rect.width),
                  scrollWidth: element.scrollWidth,
                  clientWidth: element.clientWidth,
                  position: style.position,
                  overflowX: style.overflowX
                };
              }).filter(element => element.width > 0 && (
                element.right > window.innerWidth + 1 ||
                element.left < -1 ||
                element.width > window.innerWidth + 1 ||
                element.scrollWidth > element.clientWidth + 1
              ))
                .sort((a, b) => b.right - a.right).slice(0, 10)
            : [];
          return {
            viewportWidth: window.innerWidth,
            documentWidth,
            bodyWidth,
            viewportMeta: document.querySelector('meta[name="viewport"]')?.content || '',
            overflowingElements
          };
        });
        responsiveResults[viewport.label] = layout;
        if (layout.documentWidth > viewport.width + 1 || layout.bodyWidth > viewport.width + 1) {
          failures.push(`${filename}: ${viewport.label} layout overflows horizontally (viewport=${viewport.width}, document=${layout.documentWidth}, body=${layout.bodyWidth}, elements=${JSON.stringify(layout.overflowingElements)})`);
        }
        if (!/width=device-width/i.test(layout.viewportMeta)) {
          failures.push(`${filename}: ${viewport.label} viewport meta is missing width=device-width`);
        }
      }
      results.push({ page: filename, status: response?.status() ?? null, title, responsive: responsiveResults });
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
  await studentDashboard.route('**/api/student/dashboard-summary', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ success: true, summary: { totalTests: 1, practiceSeconds: 120, averageNetWpm: 42, bestNetWpm: 42, averageAccuracy: 96 } })
  }));
  const studentResultRequests = [];
  studentDashboard.on('request', request => { if (new URL(request.url()).pathname === '/api/results') studentResultRequests.push(request.url()); });
  await studentDashboard.route(/\/api\/results(?:\?.*)?$/, route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ results: [{ id: 51, examination_profile_id: 31, examination_code: 'SMOKE', passage_number: 1, net_wpm: 42, accuracy: 96, time_taken: 120, full_mistakes: 2, half_mistakes: 1, wrong_words: 2, omitted_words: 1, historical_integrity: 'verified', created_at: new Date().toISOString() }], hasMore: false })
  }));
  await studentDashboard.route('**/api/exams', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ exams: [{ id: 41, code: 'SMOKE', name: 'Browser Smoke Examination', language: 'English' }] })
  }));
  const studentErrors = [];
  const studentApiResponses = [];
  const studentRequestFailures = [];
  const dashboardConsoleErrors = [];
  const dashboardScriptResponses = [];
  studentDashboard.on('pageerror', error => studentErrors.push(error.message));
  studentDashboard.on('console', message => { if (message.type() === 'error') dashboardConsoleErrors.push(message.text()); });
  studentDashboard.on('response', response => {
    const url = new URL(response.url());
    if (url.pathname.startsWith('/api/')) studentApiResponses.push({ path: url.pathname, status: response.status() });
    if (url.pathname === '/src/components/dashboard.js') dashboardScriptResponses.push(response.status());
  });
  studentDashboard.on('requestfailed', request => {
    studentRequestFailures.push({ url: request.url(), error: request.failure()?.errorText || 'request failed' });
  });
  await studentDashboard.goto(`${baseURL}/dashboard.html`, { waitUntil: 'load' });
  await studentDashboard.waitForFunction(() => {
    const count = document.querySelectorAll('#stats-grid .stat-card .stat-value').length;
    const notice = document.querySelector('#dashboard-data-notice');
    const settledNotice = notice && !notice.hidden && !/Loading your account/i.test(notice.textContent || '');
    return count === 6 || settledNotice || location.pathname.startsWith('/login');
  }, null, { timeout: 10000 }).catch(() => null);
  const dashboardDiagnostic = await studentDashboard.evaluate(() => ({
    url: location.pathname,
    readyState: document.readyState,
    statCount: document.querySelectorAll('#stats-grid .stat-card .stat-value').length,
    notice: document.querySelector('#dashboard-data-notice')?.textContent || '',
    noticeHidden: document.querySelector('#dashboard-data-notice')?.hidden ?? true,
    scriptPresent: [...document.scripts].some(script => script.src.includes('/src/components/dashboard.js')),
    scriptLoaded: [...performance.getEntriesByType('resource')].some(entry => entry.name.includes('/src/components/dashboard.js')),
    tokenPresent: Boolean(localStorage.getItem('tsz_auth_token'))
  }));
  const firstStat = await studentDashboard.locator('#stats-grid .stat-card .stat-value').first().textContent().catch(() => null);
  if (dashboardDiagnostic.statCount !== 6) {
    failures.push(`dashboard.html: dashboard did not render six stat cards; state=${JSON.stringify(dashboardDiagnostic)}; scriptResponses=${JSON.stringify(dashboardScriptResponses)}; api=${JSON.stringify(studentApiResponses)}; requestFailures=${JSON.stringify(studentRequestFailures)}; consoleErrors=${JSON.stringify(dashboardConsoleErrors)}; pageErrors=${JSON.stringify(studentErrors)}`);
  }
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
  const dashboardVisualState = await studentDashboard.evaluate(() => {
    const progressRing = document.querySelector('.profile-progress-circle');
    return {
      icons: document.querySelectorAll('#stats-grid .stat-icon svg').length,
      progressRing: progressRing ? getComputedStyle(progressRing).backgroundImage : '',
      profileProgressPresent: Boolean(progressRing),
      mistakeLegend: document.querySelector('#error-legend')?.textContent,
      activityDate: document.querySelector('.activity-time')?.textContent
    };
  });
  if (!dashboardVisualState.profileProgressPresent) failures.push('dashboard.html: examination profile card did not render its progress ring');
  if (dashboardVisualState.icons !== 6) failures.push('dashboard.html: stat cards are missing their SVG icons');
  if (!dashboardVisualState.progressRing.includes('conic-gradient')) failures.push('dashboard.html: examination progress ring is not rendered');
  if (!dashboardVisualState.mistakeLegend?.includes('Full mistakes')) failures.push('dashboard.html: available mistake categories did not render');
  if (dashboardVisualState.activityDate === 'Invalid Date') failures.push('dashboard.html: activity date rendered as Invalid Date');
  await studentDashboard.locator('#dashboard-search').fill('no matching dashboard item');
  await studentDashboard.waitForFunction(() => document.querySelector('#dashboard-search-status')?.textContent.includes('No matching'));
  if (await studentDashboard.locator('#profiles-grid .profile-card:visible').count()) failures.push('dashboard.html: dashboard search did not filter non-matching profiles');
  await studentDashboard.locator('#dashboard-search').fill('Browser Smoke Examination');
  if (await studentDashboard.locator('#profiles-grid .profile-card:visible').count() !== 1) failures.push('dashboard.html: dashboard search did not restore a matching profile');
  await studentDashboard.locator('#chart-period').selectOption('week');
  await studentDashboard.setViewportSize({ width: 390, height: 844 });
  await studentDashboard.locator('#dashboard-search-mobile').fill('no match');
  await studentDashboard.waitForFunction(() => document.querySelector('#dashboard-mobile-search-status')?.textContent.includes('No matching'));
  await studentDashboard.locator('#mobile-menu-btn').click();
  if (await studentDashboard.locator('#sidebar').getAttribute('aria-hidden') !== 'false') failures.push('dashboard.html: mobile navigation did not become accessible when opened');
  await studentDashboard.keyboard.press('Escape');
  if (await studentDashboard.locator('#sidebar').getAttribute('aria-hidden') !== 'true') failures.push('dashboard.html: mobile navigation did not close on Escape');
  await studentDashboard.setViewportSize({ width: 1280, height: 800 });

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
  await catalogueOutageDashboard.route('**/api/student/dashboard-summary', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ success: true, summary: { totalTests: 1, practiceSeconds: 120, averageNetWpm: 42, bestNetWpm: 42, averageAccuracy: 96 } })
  }));
  await catalogueOutageDashboard.route(/\/api\/results(?:\?.*)?$/, route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ results: [{ id: 51, examination_profile_id: 31, examination_code: 'SMOKE', exam_name: 'Stored Examination Name', passage_number: 1, net_wpm: 42, accuracy: 96, time_taken: 120, full_mistakes: 2, half_mistakes: 1, wrong_words: 2, omitted_words: 1, historical_integrity: 'verified', created_at: new Date().toISOString() }], hasMore: false })
  }));
  await catalogueOutageDashboard.route('**/api/exams*', route => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Catalogue temporarily unavailable' })
  }));
  const outageErrors = [];
  const outageApiResponses = [];
  const outageConsoleErrors = [];
  catalogueOutageDashboard.on('pageerror', error => outageErrors.push(error.message));
  catalogueOutageDashboard.on('console', message => { if (message.type() === 'error') outageConsoleErrors.push(message.text()); });
  catalogueOutageDashboard.on('response', response => {
    const url = new URL(response.url());
    if (url.pathname.startsWith('/api/')) outageApiResponses.push({ path: url.pathname, status: response.status() });
  });
  await catalogueOutageDashboard.goto(`${baseURL}/dashboard.html`, { waitUntil: 'load' });
  await catalogueOutageDashboard.waitForTimeout(2000);
  const outageDiagnostic = await catalogueOutageDashboard.evaluate(() => ({
    url: location.href,
    statCardCount: document.querySelectorAll('#stats-grid .stat-card').length,
    statValueCount: document.querySelectorAll('#stats-grid .stat-card .stat-value').length,
    statsHtml: document.querySelector('#stats-grid')?.innerHTML,
    notice: document.querySelector('#dashboard-data-notice')?.textContent,
    noticeHidden: document.querySelector('#dashboard-data-notice')?.hidden,
    profile: document.querySelector('#profiles-grid')?.textContent,
    activity: document.querySelector('#activity-list')?.textContent,
    scriptLoaded: [...performance.getEntriesByType('resource')].some(entry => entry.name.includes('/src/components/dashboard.js'))
  }));
  if (outageDiagnostic.statValueCount !== 6) {
    failures.push('Catalogue-outage dashboard did not render six stats: ' + JSON.stringify(outageDiagnostic) + '; api=' + JSON.stringify(outageApiResponses) + '; console=' + JSON.stringify(outageConsoleErrors) + '; pageErrors=' + JSON.stringify(outageErrors));
  }
const outageTotalTests = await catalogueOutageDashboard.evaluate(() => document.querySelector('#stats-grid .stat-card .stat-value')?.textContent || null);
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
  const categoryButtons = catalogue.locator('#exam-grid .exam-category__toggle');
  if (await categoryButtons.count() !== 3) failures.push('exams.html: active profile catalogue did not render all API categories');
  if (await catalogue.locator('#exam-grid .exam-profile-card:visible').count() !== 0
    || await catalogue.locator('#exam-grid .exam-category__toggle[aria-expanded="false"]').count() !== 3) {
    failures.push('exams.html: profile cards should remain collapsed until a category is clicked');
  }
  await catalogue.locator('#category-ssc .exam-category__toggle').click();
  if (await catalogue.locator('#category-ssc .exam-profile-card:visible').count() !== 1
    || await catalogue.locator('#category-ssc .exam-category__toggle').getAttribute('aria-expanded') !== 'true') {
    failures.push('exams.html: clicking a category did not expand only its own profile list');
  }
  await catalogue.locator('#exam-search').fill('Railway');
  if (await catalogue.locator('#exam-grid .exam-category').count() !== 1
    || !(await catalogue.locator('#exams-count').textContent()).includes('1 of 3')
    || await catalogue.locator('#exam-grid .exam-profile-card:visible').count() !== 0) {
    failures.push('exams.html: search did not filter categories while keeping profile lists collapsed');
  }
  await catalogue.locator('#category-railway .exam-category__toggle').click();
  if (await catalogue.locator('#category-railway .exam-profile-card:visible').count() !== 1) {
    failures.push('exams.html: searched category could not be expanded to reveal its matching profile');
  }
  await catalogue.locator('#exam-search').fill('');
  await catalogue.locator('#language-filters [data-language="hindi"]').click();
  if (await catalogue.locator('#exam-grid .exam-category').count() !== 1
    || await catalogue.locator('#language-filters [data-language="hindi"]').getAttribute('aria-pressed') !== 'true'
    || await catalogue.locator('#exam-grid .exam-profile-card:visible').count() !== 0) {
    failures.push('exams.html: language filter did not restrict categories while keeping profile lists collapsed');
  }
  await catalogue.locator('#exam-search').fill('SSC');
  if (await catalogue.locator('#exam-grid .exam-category').count() !== 0
    || await catalogue.locator('#exams-empty').isHidden()) {
    failures.push('exams.html: combined search and language filters did not expose the empty state');
  }
  await catalogue.locator('#reset-exam-filters').click();
  if (await catalogue.locator('#exam-grid .exam-category').count() !== 3
    || await catalogue.locator('#exam-search').inputValue() !== ''
    || await catalogue.locator('#language-filters [data-language="all"]').getAttribute('aria-pressed') !== 'true'
    || await catalogue.locator('#exam-grid .exam-profile-card:visible').count() !== 0) {
    failures.push('exams.html: clear-filters control did not restore the collapsed category overview');
  }
  await catalogue.locator('#category-other .exam-category__toggle').click();
  const unsafeProfile = catalogue.locator('#exam-grid .exam-profile-card').filter({ hasText: '<img src=x onerror=alert(1)>' });
  const unsafeName = await unsafeProfile.locator('.exam-tile__name').textContent();
  if (await unsafeProfile.count() !== 1 || unsafeName !== '<img src=x onerror=alert(1)>' || await unsafeProfile.locator('img[onerror], img[src="x"]').count() !== 0) {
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
  await practice.close();

  // Existing saved profiles remain visible and link directly to their own passage libraries.
  const savedPractice = await browser.newPage();
  await savedPractice.addInitScript(() => localStorage.setItem('tsz_auth_token', 'browser-smoke-student-token'));
  await savedPractice.route('**/api/user/profile', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ user: { id: 2, name: 'Smoke Student', role: 'STUDENT' } })
  }));
  await savedPractice.route('**/api/student/profiles', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ profiles: [{
      id: 420, exam_id: 42, exam_name: 'AIIMS CRE Hindi', exam_code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI',
      language: 'Hindi', keyboard: 'Mangal Inscript', duration_minutes: 15,
      passing_wpm: 30, passing_accuracy: 90, status: 'active', progress: 25
    }] })
  }));
  const savedPracticeErrors = [];
  savedPractice.on('pageerror', error => savedPracticeErrors.push(error.message));
  await savedPractice.goto(`${baseURL}/practice.html`, { waitUntil: 'load' });
  const savedCard = savedPractice.locator('#practice-profiles .student-card');
  await savedCard.waitFor({ state: 'visible' });
  const savedLink = await savedCard.locator('a').getAttribute('href');
  if (!(await savedCard.textContent()).includes('AIIMS CRE Hindi')
    || savedLink !== '/passages?examCode=AIIMS_CRE_LDC_UDC_JAA_SAA_HI') {
    failures.push('practice.html: existing saved profile was not retained with its canonical passage-library link');
  }
  if (savedPracticeErrors.length) failures.push('practice.html: saved-profile rendering JavaScript errors: ' + savedPracticeErrors.join(' | '));
  await savedPractice.close();

  // Published passage cards must expose the configured timed-test route.
  const passageLibrary = await browser.newPage();
  await passageLibrary.addInitScript(() => localStorage.setItem('tsz_auth_token', 'browser-smoke-student-token'));
  const passageExam = { ...practiceExam, aiims_cre_config: {
    duration_seconds: 900, minimum_keystrokes: 2250, minimum_net_wpm: 30
  } };
  await passageLibrary.route('**/api/user/profile', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ user: { id: 2, name: 'Smoke Student', role: 'STUDENT' } })
  }));
  await passageLibrary.route('**/api/exams/AIIMS_CRE_LDC_UDC_JAA_SAA_HI', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ exam: passageExam })
  }));
  await passageLibrary.route('**/api/student/profiles/ensure', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ profile: {
      id: 420, exam_id: 42, language: 'Hindi', keyboard: 'Kruti Dev 010', duration_minutes: 15
    } })
  }));
  await passageLibrary.route('**/api/practice/passages?profileId=420', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ passages: [{
      id: 421, passage_number: 1, language: 'Hindi', format: 'paragraph', difficulty: 'Medium',
      word_count: 300, keystroke_count: 2250, passage_word_count: 300
    }], availability: { publishedPassages: 1 } })
  }));
  const passageErrors = [];
  passageLibrary.on('pageerror', error => passageErrors.push(error.message));
  await passageLibrary.goto(`${baseURL}/passages.html?examCode=AIIMS_CRE_LDC_UDC_JAA_SAA_HI`, { waitUntil: 'load' });
  const timedTest = passageLibrary.locator('#student-passages a', { hasText: 'Start timed test' });
  await timedTest.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  const timedHref = await timedTest.getAttribute('href').catch(() => null);
  if (!timedHref || !timedHref.startsWith('/test/420/421?mode=exam&displayMode=')) {
    failures.push('passages.html: published passage did not link to its profile-specific timed test (' + timedHref + ')');
  }
  if (passageErrors.length) failures.push('passages.html: published passage workflow JavaScript errors: ' + passageErrors.join(' | '));
  await passageLibrary.close();

  // Exercise representative non-destructive controls.
  const home = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await home.goto(baseURL, { waitUntil: 'domcontentloaded' });
  const menu = home.locator('.home-menu-toggle');
  if (await menu.count()) {
    await menu.click({ timeout: 5000 });
    const expanded = await menu.getAttribute('aria-expanded');
    if (expanded !== 'true') failures.push('index.html: mobile navigation toggle did not set aria-expanded=true');
  }
  await home.close();

  const login = await browser.newPage();
  login.on('pageerror', error => failures.push(`login.html: JavaScript error during control test: ${error.message}`));
  await login.goto(`${baseURL}/login.html`, { waitUntil: 'load' });
  const passwordToggle = login.locator('.password-toggle');
  if (await passwordToggle.count()) {
    await passwordToggle.evaluate(button => button.click());
    await login.waitForTimeout(100);
    const state = await login.locator('#password').evaluate(input => ({ type: input.type, label: input.closest('.input-wrapper')?.querySelector('.password-toggle')?.getAttribute('aria-label') }));
    if (state.type !== 'text') failures.push(`login.html: password visibility control did not reveal password (type=${state.type}, label=${state.label})`);
  }
  await login.locator('#login-submit').click();
  const loginValidation = await login.evaluate(() => ({
    email: document.querySelector('#email-error')?.textContent,
    password: document.querySelector('#password-error')?.textContent,
    emailInvalid: document.querySelector('#email')?.getAttribute('aria-invalid'),
    passwordInvalid: document.querySelector('#password')?.getAttribute('aria-invalid')
  }));
  if (loginValidation.email !== 'Email is required' || loginValidation.password !== 'Password is required') {
    failures.push('login.html: empty submission did not show required-field validation (' + JSON.stringify(loginValidation) + ')');
  }
  if (loginValidation.emailInvalid !== 'true' || loginValidation.passwordInvalid !== 'true') {
    failures.push('login.html: invalid fields are missing aria-invalid accessibility state');
  }
  await login.locator('#email').fill('not-an-email');
  await login.locator('#email').blur();
  if (await login.locator('#email-error').textContent() !== 'Enter a valid email address') {
    failures.push('login.html: malformed email did not show inline validation');
  }
  await login.locator('#password-toggle').count().catch(() => 0);
  if (await passwordToggle.count()) {
    await passwordToggle.first().click();
    const hiddenState = await login.locator('#password').evaluate(input => ({
      type: input.type,
      label: input.closest('.input-wrapper')?.querySelector('.password-toggle')?.getAttribute('aria-label')
    }));
    if (hiddenState.type !== 'password' || hiddenState.label !== 'Show password') {
      failures.push('login.html: password visibility control did not restore hidden state (' + JSON.stringify(hiddenState) + ')');
    }
  }
  await login.close();

  // Registration validation must reject incomplete input before any API request.
  const registration = await browser.newPage();
  registration.clock.install();
  const registrationRequests = [];
  registration.on('pageerror', error => failures.push('register.html: JavaScript error during validation test: ' + error.message));
  registration.on('request', request => {
    if (request.url().includes('/api/auth/register')) registrationRequests.push(request.url());
  });
  await registration.goto(`${baseURL}/register.html`, { waitUntil: 'load' });
  await registration.locator('#register-submit').click();
  const registrationValidation = await registration.evaluate(() => ({
    name: document.querySelector('#fullName-error')?.textContent,
    email: document.querySelector('#email-error')?.textContent,
    mobile: document.querySelector('#mobile-error')?.textContent,
    password: document.querySelector('#password-error')?.textContent,
    confirm: document.querySelector('#confirmPassword-error')?.textContent,
    terms: document.querySelector('#terms-error')?.textContent,
    termsInvalid: document.querySelector('#terms')?.getAttribute('aria-invalid')
  }));
  if (registrationValidation.name !== 'Full name is required'
    || registrationValidation.email !== 'Email is required'
    || registrationValidation.mobile !== 'Mobile number is required'
    || registrationValidation.password !== 'Password is required'
    || registrationValidation.confirm !== 'Please confirm your password'
    || registrationValidation.terms !== 'This field is required'
    || registrationValidation.termsInvalid !== 'true') {
    failures.push('register.html: incomplete submission did not show all required-field errors (' + JSON.stringify(registrationValidation) + ')');
  }
  if (registrationRequests.length) failures.push('register.html: invalid form submitted a registration API request');
  await registration.locator('#fullName').fill('A');
  await registration.locator('#fullName').blur();
  if (await registration.locator('#fullName-error').textContent() !== 'Name must be at least 2 characters') {
    failures.push('register.html: short name did not show inline validation');
  }
  await registration.locator('#password').fill('weak');
  await registration.locator('#password').blur();
  if (await registration.locator('#password-error').textContent() !== 'Password must be at least 8 characters') {
    failures.push('register.html: weak password did not show inline validation');
  }
  await registration.locator('#email').fill('invalid-address');
  await registration.locator('#email').blur();
  if (await registration.locator('#email-error').textContent() !== 'Enter a valid email address') {
    failures.push('register.html: malformed email did not show inline validation');
  }
  await registration.locator('#mobile').fill('12345');
  await registration.locator('#mobile').blur();
  if (await registration.locator('#mobile-error').textContent() !== 'Enter a valid 10-digit mobile number') {
    failures.push('register.html: short mobile number did not show inline validation');
  }
  await registration.locator('#password').fill('StrongPass1!');
  await registration.locator('#confirmPassword').fill('DifferentPass1!');
  await registration.locator('#confirmPassword').blur();
  if (await registration.locator('#confirmPassword-error').textContent() !== 'Passwords do not match') {
    failures.push('register.html: mismatched password confirmation did not show inline validation');
  }
  if (registrationRequests.length) failures.push('register.html: invalid field values submitted a registration API request');
  // Registration form password visibility controls must target their own inputs.
  const registrationPasswordToggle = registration.locator('.password-toggle').first();
  await registrationPasswordToggle.click();
  if (await registration.locator('#password').getAttribute('type') !== 'text') {
    failures.push('register.html: password visibility control did not reveal the registration password');
  }
  await registrationPasswordToggle.click();
  if (await registration.locator('#password').getAttribute('type') !== 'password') {
    failures.push('register.html: password visibility control did not hide the registration password again');
  }
  let registrationAccepted = false;
  await registration.route('**/api/auth/register', route => {
    registrationAccepted = route.request().method() === 'POST';
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
  });
  await registration.locator('#fullName').fill('Smoke User');
  await registration.locator('#email').fill('smoke@example.com');
  await registration.locator('#mobile').fill('9876543210');
  await registration.locator('#password').fill('StrongPass1!');
  await registration.locator('#confirmPassword').fill('StrongPass1!');
  await registration.locator('#terms').check();
  await registration.locator('#register-submit').click();
  await registration.locator('#verify-step').waitFor({ state: 'visible', timeout: 5000 });
  if (!registrationAccepted || await registration.locator('#verify-email').textContent() !== 'smoke@example.com') {
    failures.push('register.html: valid registration did not advance to email verification');
  }

  // Verification must reject an invalid code without creating an authenticated session.
  await registration.route('**/api/auth/verify-email', route => route.fulfill({
    status: 400, contentType: 'application/json',
    body: JSON.stringify({ error: 'Invalid or expired verification code', attemptsRemaining: 4 })
  }));
  for (const [index, digit] of '123456'.split('').entries()) {
    await registration.locator('.otp-input').nth(index).fill(digit);
  }
  await registration.locator('#verify-submit').click();
  await registration.locator('#otp-error').waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  const rejectedOTP = await registration.evaluate(() => ({
    error: document.querySelector('#otp-error')?.textContent,
    token: localStorage.getItem('tsz_auth_token'),
    authenticated: localStorage.getItem('tsz_authenticated'),
    otpValues: Array.from(document.querySelectorAll('.otp-input')).map(input => input.value)
  }));
  if (!rejectedOTP.error.includes('Invalid or expired verification code')
    || rejectedOTP.token !== null || rejectedOTP.authenticated !== null
    || rejectedOTP.otpValues.some(Boolean)) {
    failures.push('register.html: rejected OTP did not preserve an unauthenticated state and clear the code (' + JSON.stringify(rejectedOTP) + ')');
  }
  // Resend must recover from API failures and enforce a fresh 60-second cooldown.
  await registration.clock.runFor(60000);
  const resendButton = registration.locator('#resend-code');
  if (await resendButton.isHidden()) failures.push('register.html: resend control did not become available after its initial cooldown');
  let resendFailureIntercepted = false;
  await registration.route('**/api/auth/resend-verification', route => {
    resendFailureIntercepted = true;
    return route.fulfill({ status: 429, contentType: 'application/json',
      body: JSON.stringify({ error: 'Please wait before requesting another code' }) });
  });
  await resendButton.click();
  await registration.waitForFunction(() => {
    const error = document.querySelector('#otp-error')?.textContent || '';
    const button = document.querySelector('#resend-code');
    return error.includes('Please wait before requesting another code')
      && button && !button.disabled && getComputedStyle(button).display !== 'none';
  }, { timeout: 5000 }).catch(() => {});
  if (await resendButton.isDisabled() || await resendButton.isHidden()
    || !(await registration.locator('#otp-error').textContent()).includes('Please wait before requesting another code')) {
    const resendFailureState = await registration.evaluate(() => ({
      error: document.querySelector('#otp-error')?.textContent,
      buttonDisabled: document.querySelector('#resend-code')?.disabled,
      buttonDisplay: getComputedStyle(document.querySelector('#resend-code')).display,
      buttonText: document.querySelector('#resend-code')?.textContent,
      timerDisplay: getComputedStyle(document.querySelector('#resend-timer')).display,
      timerCount: document.querySelector('#timer-count')?.textContent
    }));
    failures.push('register.html: failed resend did not restore the resend control and display the API error ('
      + JSON.stringify({ intercepted: resendFailureIntercepted, state: resendFailureState }) + ')');
  }
  await registration.unroute('**/api/auth/resend-verification');
  let resendSuccessIntercepted = false;
  await registration.route('**/api/auth/resend-verification', route => {
    resendSuccessIntercepted = true;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
  });
  await resendButton.click();
  await registration.waitForFunction(() => {
    const button = document.querySelector('#resend-code');
    const timer = document.querySelector('#resend-timer');
    return button && getComputedStyle(button).display === 'none'
      && timer && getComputedStyle(timer).display !== 'none'
      && document.querySelector('#timer-count')?.textContent === '60';
  }, { timeout: 5000 }).catch(() => {});
  if (await resendButton.isVisible() || await registration.locator('#resend-timer').isHidden()
    || await registration.locator('#timer-count').textContent() !== '60') {
    const resendSuccessState = await registration.evaluate(() => ({
      buttonDisabled: document.querySelector('#resend-code')?.disabled,
      buttonDisplay: getComputedStyle(document.querySelector('#resend-code')).display,
      buttonText: document.querySelector('#resend-code')?.textContent,
      timerDisplay: getComputedStyle(document.querySelector('#resend-timer')).display,
      timerCount: document.querySelector('#timer-count')?.textContent
    }));
    failures.push('register.html: successful resend did not start a fresh 60-second cooldown ('
      + JSON.stringify({ intercepted: resendSuccessIntercepted, state: resendSuccessState }) + ')');
  }
  await registration.clock.runFor(60000);
  if (await resendButton.isHidden() || await registration.locator('#resend-timer').isVisible()) {
    failures.push('register.html: resend control did not return after the cooldown elapsed');
  }
  await registration.unroute('**/api/auth/resend-verification');

  await registration.unroute('**/api/auth/verify-email');
  await registration.route('**/api/auth/verify-email', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({
      success: true,
      token: 'browser-smoke-verified-token',
      user: { id: 77, name: 'Smoke User', email: 'smoke@example.com' }
    })
  }));
  for (const [index, digit] of '654321'.split('').entries()) {
    await registration.locator('.otp-input').nth(index).fill(digit);
  }
  await registration.locator('#verify-submit').click();
  await registration.locator('#success-step').waitFor({ state: 'visible', timeout: 5000 });
  const verifiedSession = await registration.evaluate(() => ({
    token: localStorage.getItem('tsz_auth_token'),
    authenticated: localStorage.getItem('tsz_authenticated'),
    name: localStorage.getItem('tsz_user_name'),
    email: localStorage.getItem('tsz_user_email'),
    successVisible: getComputedStyle(document.querySelector('#success-step')).display !== 'none',
    examHref: document.querySelector('#success-step a[href="/exams"]')?.getAttribute('href') || null,
    profileStepCount: document.querySelectorAll('#profile-step, #profile-form, #skip-profile').length
  }));
  if (verifiedSession.token !== 'browser-smoke-verified-token'
    || verifiedSession.authenticated !== 'true'
    || verifiedSession.name !== 'Smoke User'
    || verifiedSession.email !== 'smoke@example.com'
    || !verifiedSession.successVisible
    || verifiedSession.examHref !== '/exams'
    || verifiedSession.profileStepCount !== 0) {
    failures.push('register.html: successful OTP did not persist the verified session and route directly to examination selection (' + JSON.stringify(verifiedSession) + ')');
  }

  await registration.close();


  // Forgot-password validation must reject invalid addresses without network requests.
  const forgot = await browser.newPage();
  const forgotRequests = [];
  forgot.on('pageerror', error => failures.push('forgot-password.html: JavaScript error during validation test: ' + error.message));
  forgot.on('request', request => { if (request.url().includes('/api/auth/forgot-password')) forgotRequests.push(request.url()); });
  await forgot.goto(`${baseURL}/forgot-password.html`, { waitUntil: 'load' });
  await forgot.locator('#forgot-submit').click();
  if (await forgot.locator('#email-error').textContent() !== 'Email is required') failures.push('forgot-password.html: empty submission did not show required email validation');
  await forgot.locator('#email').fill('invalid-address');
  await forgot.locator('#email').blur();
  if (await forgot.locator('#email-error').textContent() !== 'Enter a valid email address') failures.push('forgot-password.html: malformed email did not show inline validation');
  if (forgotRequests.length) failures.push('forgot-password.html: invalid form submitted a password-reset API request');
  await forgot.close();

  // Reset-password validation and visibility controls must work without consuming a reset token.
  const reset = await browser.newPage();
  const resetRequests = [];
  reset.on('pageerror', error => failures.push('reset-password.html: JavaScript error during validation test: ' + error.message));
  reset.on('request', request => { if (request.url().includes('/api/auth/reset-password')) resetRequests.push(request.url()); });
  await reset.goto(`${baseURL}/reset-password.html?token=browser-smoke-token&email=smoke%40example.com`, { waitUntil: 'load' });
  await reset.locator('#reset-submit').click();
  const resetValidation = { password: await reset.locator('#password-error').textContent(), confirm: await reset.locator('#confirmPassword-error').textContent() };
  if (resetValidation.password !== 'Password is required' || resetValidation.confirm !== 'Please confirm your password') failures.push('reset-password.html: empty submission did not show required-field validation (' + JSON.stringify(resetValidation) + ')');
  await reset.locator('#password').fill('StrongPass1!');
  await reset.locator('#confirmPassword').fill('DifferentPass1!');
  await reset.locator('#confirmPassword').blur();
  if (await reset.locator('#confirmPassword-error').textContent() !== 'Passwords do not match') failures.push('reset-password.html: mismatched confirmation did not show inline validation');
  const resetPasswordToggle = reset.locator('.password-toggle').first();
  await resetPasswordToggle.click();
  if (await reset.locator('#password').getAttribute('type') !== 'text') failures.push('reset-password.html: password visibility control did not reveal the new password');
  await resetPasswordToggle.click();
  if (await reset.locator('#password').getAttribute('type') !== 'password') failures.push('reset-password.html: password visibility control did not hide the new password again');
  if (resetRequests.length) failures.push('reset-password.html: invalid form submitted a password-reset API request');
  await reset.close();

  // End-to-end Passage Studio browser workflow: select two profiles in one
  // category, upload one source once, verify independent fan-out and draft save.
  const passageStudio = await browser.newPage();
  const studioErrors = [];
  const groupedRequests = [];
  const publishRequests = [];
  passageStudio.on('pageerror', error => studioErrors.push(error.message));
  await passageStudio.addInitScript(() => localStorage.setItem('tsz_admin_auth_token', 'browser-smoke-admin-token'));
  await passageStudio.route('**/api/admin/me', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ success: true, user: { id: 1, name: 'Browser Smoke Admin', role: 'SUPER_ADMIN' } })
  }));
  const studioProfiles = [
    { id: 701, code: 'AIIMS_CRE_DEO_GRADE_A_EN', name: 'AIIMS CRE DEO Grade A', language: 'English', active: true, status: 'active', passage_format: 'paragraph', resolved_configuration: { aiims_cre_config: { passageFormats: ['paragraph', 'tabbed'] } } },
    { id: 702, code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_EN', name: 'AIIMS CRE LDC UDC JAA SAA', language: 'English', active: true, status: 'active', passage_format: 'paragraph', resolved_configuration: { aiims_cre_config: { passageFormats: ['paragraph', 'tabbed'] } } }
  ];
  await passageStudio.route('**/api/admin/exams', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ exams: studioProfiles })
  }));
  await passageStudio.route('**/api/admin/passages/next-number?*', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ nextNumber: 1 })
  }));
  await passageStudio.route('**/api/admin/passages?*', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ passages: [] })
  }));
  await passageStudio.route('**/api/admin/passages/groups', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ groups: [] })
  }));
  await passageStudio.route('**/api/admin/passages/import-batches/*', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ batch: { status: 'pending', expected_files: 0 }, files: [] })
  }));
  await passageStudio.route('**/api/admin/passages/import-batch-resumable', async route => {
    const payload = route.request().postDataJSON();
    groupedRequests.push(payload);
    return route.fulfill({
      status: 201, contentType: 'application/json',
      body: JSON.stringify({
        batchId: payload.batchId, batchStatus: 'completed',
        imported: (payload.groups || []).reduce((sum, group) => sum + (group.files || []).length, 0),
        skipped: 0, rejected: 0,
        groups: (payload.groups || []).map((group, index) => ({
          examId: group.examId,
          passages: (group.files || []).map((file, fileIndex) => ({
            id: 9000 + index * 100 + fileIndex, exam_id: group.examId,
            passage_number: fileIndex + 1, title: file.title || 'Browser smoke passage', status: 'draft'
          })),
          rejectedFiles: [], skippedFiles: []
        }))
      })
    });
  });
  await passageStudio.route('**/api/admin/passages/*/publish', route => {
    publishRequests.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
  });
  const selectBothStudioProfiles = async () => {
    await passageStudio.locator('#passage-profile-categories summary').filter({ hasText: 'AIIMS CRE' }).click();
    await passageStudio.locator('#passage-profile-categories input[value="701"]').check();
    await passageStudio.locator('#passage-profile-categories input[value="702"]').check();
  };
  await passageStudio.goto(`${baseURL}/admin-passages.html`, { waitUntil: 'load' });
  await passageStudio.locator('#passage-profile-categories summary').waitFor({ state: 'visible', timeout: 10000 });
  await selectBothStudioProfiles();

  const words = Array.from({ length: 720 }, (_, index) =>
    ['government', 'administration', 'education', 'technology', 'responsibility', 'development', 'citizenship', 'infrastructure', 'transparent', 'efficient'][index % 10]
  );
  const longPassage = Array.from({ length: 12 }, (_, paragraph) =>
    words.slice(paragraph * 60, (paragraph + 1) * 60).join(' ')
  ).join('\\n\\n');
  const sourceOne = { name: 'shared-aiims-passage.txt', mimeType: 'text/plain', buffer: Buffer.from(longPassage) };
  await passageStudio.locator('#passage-files').setInputFiles(sourceOne);
  await passageStudio.waitForFunction(() => document.querySelectorAll('#upload-queue .queue-file').length === 2, null, { timeout: 15000 });
  const assignedProfiles = await passageStudio.locator('.queue-profile-label').evaluateAll(nodes => nodes.map(node => node.textContent));
  if (assignedProfiles.length !== 2 || !assignedProfiles.some(value => value.includes('AIIMS CRE DEO Grade A')) || !assignedProfiles.some(value => value.includes('AIIMS CRE LDC UDC JAA SAA'))) {
    failures.push('admin-passages.html: one source upload did not create independent candidates for both selected destination profiles (' + JSON.stringify(assignedProfiles) + ')');
  }
  const firstQueueItem = passageStudio.locator('.queue-file').first();
  await firstQueueItem.locator('button', { hasText: 'Open' }).click();
  const firstProfileId = await passageStudio.locator('#passage-exam').inputValue();
  await passageStudio.locator('.queue-file').nth(1).locator('button', { hasText: 'Open' }).click();
  const secondProfileId = await passageStudio.locator('#passage-exam').inputValue();
  if (JSON.stringify([firstProfileId, secondProfileId].sort()) !== JSON.stringify(['701', '702'])) {
    failures.push('admin-passages.html: profile-specific queue previews did not retain both destination IDs');
  }
  await passageStudio.locator('#passage-save-draft').click();
  await passageStudio.waitForFunction(() => document.querySelector('#passage-message')?.textContent?.includes('saved as draft'), null, { timeout: 15000 }).catch(() => {});
  if (groupedRequests.length !== 1) {
    failures.push('admin-passages.html: one-source multi-profile upload did not submit exactly one grouped import request (' + groupedRequests.length + ')');
  } else {
    const groups = groupedRequests[0].groups || [];
    const submittedIds = groups.map(group => Number(group.examId)).sort((a, b) => a - b);
    if (JSON.stringify(submittedIds) !== JSON.stringify([701, 702])) failures.push('admin-passages.html: grouped import did not preserve both selected destination profile IDs (' + JSON.stringify(submittedIds) + ')');
    if (groups.some(group => (group.files || []).length !== 1)) failures.push('admin-passages.html: one source candidate was not independently fanned out once per profile');
    if (groups.some(group => group.language !== 'English' || !group.formatterConfig || group.format !== 'paragraph')) failures.push('admin-passages.html: grouped import omitted resolved profile-specific language, format or formatter configuration');
    if (groups.some(group => !(group.files?.[0]?.originalContent || '').includes('administration'))) failures.push('admin-passages.html: original extracted source content was not preserved in grouped payload');
  }
  if (publishRequests.length) failures.push('admin-passages.html: Save drafts unexpectedly invoked a publish endpoint');

  // ZIP upload expands multiple source files once, then fans every candidate
  // out to the already-selected profile set; archive folders do not assign profiles.
  await passageStudio.reload({ waitUntil: 'load' });
  await selectBothStudioProfiles();
  const crc32 = data => {
    let crc = 0xffffffff;
    for (const byte of data) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit += 1) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };
  const makeStoredZip = entries => {
    const locals = [], centrals = [];
    let offset = 0;
    for (const entry of entries) {
      const name = Buffer.from(entry.path, 'utf8');
      const data = Buffer.from(entry.body, 'utf8');
      const checksum = crc32(data);
      const local = Buffer.alloc(30 + name.length + data.length);
      local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4);
      local.writeUInt32LE(checksum, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
      local.writeUInt16LE(name.length, 26); name.copy(local, 30); data.copy(local, 30 + name.length);
      locals.push(local);
      const central = Buffer.alloc(46 + name.length);
      central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
      central.writeUInt32LE(checksum, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24);
      central.writeUInt16LE(name.length, 28); central.writeUInt32LE(offset, 42); name.copy(central, 46);
      centrals.push(central);
      offset += local.length;
    }
    const centralBytes = Buffer.concat(centrals);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(centralBytes.length, 12); end.writeUInt32LE(offset, 16);
    return Buffer.concat([...locals, centralBytes, end]);
  };
  const zipBytes = makeStoredZip([
    { path: 'source-a/first.txt', body: longPassage },
    { path: 'source-b/second.txt', body: longPassage.replace(/government/g, 'public-service') }
  ]);
  const beforeZipRequests = groupedRequests.length;
  await passageStudio.locator('#passage-files').setInputFiles({
    name: 'multi-source.zip', mimeType: 'application/zip', buffer: zipBytes
  });
  await passageStudio.waitForFunction(() => document.querySelectorAll('#upload-queue .queue-file').length === 4, null, { timeout: 15000 });
  await passageStudio.locator('#passage-save-draft').click();
  await passageStudio.waitForFunction(() => document.querySelector('#passage-message')?.textContent?.includes('saved as draft'), null, { timeout: 15000 }).catch(() => {});
  if (groupedRequests.length !== beforeZipRequests + 1) {
    failures.push('admin-passages.html: ZIP fan-out did not submit exactly one additional grouped import request');
  } else {
    const zipGroups = groupedRequests[groupedRequests.length - 1].groups || [];
    if (JSON.stringify(zipGroups.map(group => Number(group.examId)).sort((a, b) => a - b)) !== JSON.stringify([701, 702])) {
      failures.push('admin-passages.html: ZIP grouped import did not preserve both selected destination profile IDs');
    }
    if (zipGroups.some(group => (group.files || []).length !== 2)) {
      failures.push('admin-passages.html: each ZIP source was not fanned out to both selected profiles');
    }
  }
  if (studioErrors.length) failures.push('admin-passages.html: browser workflow JavaScript errors: ' + studioErrors.join(' | '));
  await passageStudio.close();

  console.log(JSON.stringify({
    pageCount: pages.length,
    pagesChecked: results.length,
    failures,
    missingTitles,
    results
  }, null, 2));
  if (failures.length) process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}

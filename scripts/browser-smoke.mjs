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
  await login.close();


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

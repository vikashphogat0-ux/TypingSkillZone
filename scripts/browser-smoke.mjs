import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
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

const server = spawn('npx', ['wrangler', 'dev', '--local', '--port', String(port), '--ip', '127.0.0.1'], {
  cwd: root,
  env: { ...process.env, NO_COLOR: '1' },
  stdio: ['ignore', 'pipe', 'pipe']
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
server.stderr.on('data', chunk => { serverOutput += chunk.toString(); });

let browser;
const failures = [];
const results = [];

try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) {
      throw new Error(`Wrangler dev exited before becoming ready.\n${serverOutput}`);
    }
    try {
      const response = await fetch(baseURL);
      if (response.ok) { ready = true; break; }
    } catch {}
    await delay(1000);
  }
  if (!ready) throw new Error(`Wrangler dev did not become ready.\n${serverOutput}`);

  browser = await chromium.launch({ headless: true });
  for (const filename of pages) {
    const page = await browser.newPage();
    const pageErrors = [];
    const resourceErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('response', response => {
      const request = response.request();
      const type = request.resourceType();
      if (['script', 'stylesheet', 'image', 'font'].includes(type) && response.status() >= 400) {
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
      const response = await page.goto(`${baseURL}/${filename}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
      if (!response || response.status() >= 400) {
        failures.push(`${filename}: navigation returned ${response?.status() ?? 'no response'}`);
      }
      await page.waitForTimeout(250);\n      const title = await page.title();
      if (!title.trim()) failures.push(`${filename}: missing document title`);
      if (pageErrors.length) failures.push(`${filename}: JavaScript errors: ${pageErrors.join(' | ')}`);
      if (resourceErrors.length) failures.push(`${filename}: local asset errors: ${resourceErrors.join(' | ')}`);
      results.push({ page: filename, status: response?.status() ?? null, title });
    } catch (error) {
      failures.push(`${filename}: ${error.message}`);
    } finally {
      await page.close();
    }
  }

  // Exercise two low-risk, representative controls without submitting data.
  const home = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await home.goto(baseURL, { waitUntil: 'domcontentloaded' });
  const menu = home.locator('.home-menu-toggle');
  if (await menu.count()) {
    await menu.click();
    const expanded = await menu.getAttribute('aria-expanded');
    if (expanded !== 'true') failures.push('index.html: mobile navigation toggle did not set aria-expanded=true');
  }
  await home.close();

  const login = await browser.newPage();
  await login.goto(`${baseURL}/login.html`, { waitUntil: 'domcontentloaded' });
  const passwordToggle = login.locator('.password-toggle');
  if (await passwordToggle.count()) {
    await passwordToggle.click();
    const type = await login.locator('#password').getAttribute('type');
    if (type !== 'text') failures.push('login.html: password visibility control did not reveal password');
  }
  await login.close();

  console.log(JSON.stringify({
    pageCount: pages.length,
    pagesChecked: results.length,
    failures,
    results
  }, null, 2));
  if (failures.length) process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  await Promise.race([
    new Promise(resolve => server.once('exit', resolve)),
    delay(5000)
  ]);
  if (server.exitCode === null) server.kill('SIGKILL');
}

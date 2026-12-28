import test from 'node:test';
import assert from 'node:assert/strict';
import { injectReturnHomeControl } from '../src/index.js';

test('adds one accessible return-home loader to every non-home HTML page', () => {
  const html = '<!doctype html><html><body><main>Page</main></body></html>';
  const result = injectReturnHomeControl(html, '/results');
  assert.match(result, /src="\/src\/components\/return-home\.js"/);
  assert.ok(result.indexOf('return-home.js') < result.indexOf('</body>'));
  assert.equal((injectReturnHomeControl(result, '/results').match(/return-home\.js/g) || []).length, 1);
});

test('does not add a redundant return-home control to the home page', () => {
  const html = '<html><body>Home</body></html>';
  assert.equal(injectReturnHomeControl(html, '/'), html);
  assert.equal(injectReturnHomeControl(html, '/index.html'), html);
});

test('supports HTML documents without a closing body tag', () => {
  assert.match(injectReturnHomeControl('<main>Page</main>', '/profile'), /return-home\.js/);
});

import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

test('result history loading row spans the complete thirteen-column table', async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const page = await readFile(resolve(root, 'results.html'), 'utf8');
  const headers = (page.match(/<th>/g) || []).length;
  assert.equal(headers, 13);
  assert.match(page, /id="result-table"[\s\S]*?colspan="13"/);
});

test('CSV download keeps its attached anchor and object URL alive for mobile download handlers', async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const source = await readFile(resolve(root, 'src/components/results.js'), 'utf8');
  assert.match(source, /document\.body\.append\(anchor\)/);
  assert.match(source, /window\.setTimeout\(\(\) => \{ anchor\.remove\(\); URL\.revokeObjectURL\(url\); \}, 1000\)/);
  assert.doesNotMatch(source, /anchor\.click\(\);\s*URL\.revokeObjectURL\(url\)/);
});

test('typing workspace home navigation confirms and abandons an active attempt before leaving', async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const [home, engine] = await Promise.all([
    readFile(resolve(root, 'src/components/return-home.js'), 'utf8'),
    readFile(resolve(root, 'src/components/typing-test-engine.js'), 'utf8')
  ]);
  assert.match(home, /testHeader\.insertBefore\(link, testHeader\.firstChild\)/);
  assert.match(home, /window\.dispatchEvent\(new CustomEvent\('tsz:return-home'\)\)/);
  assert.ok(home.includes("document.querySelector('.student-layout, .dashboard-layout, .admin-layout')"));
  assert.ok(home.includes('tsz-workspace-home'));
  assert.ok(home.includes('#tsz-return-home.tsz-workspace-home'));
  assert.ok(home.includes("link.setAttribute('aria-label', 'Return to TypingSkillZone home page')"));
  assert.ok(home.includes("link.title = 'Return to Home'"));
  assert.ok(home.includes('#tsz-return-home:focus-visible { outline: 3px solid #1769FF;'));
  assert.ok(engine.includes("window.addEventListener('tsz:return-home'"));
  assert.ok(engine.includes('await abandonSession();'));
  assert.ok(engine.includes("location.assign('/');"));
});

test('every root HTML page except the homepage loads the shared Home control directly', async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const pages = (await readdir(root)).filter(name => name.toLowerCase().endsWith('.html') && name !== 'index.html');
  assert.equal(pages.length, 32);
  for (const page of pages) {
    const source = await readFile(resolve(root, page), 'utf8');
    assert.match(source, /src="\/src\/components\/return-home\.js" defer/, page + ' is missing the shared Home control loader');
  }
});


test('student workspace logout cannot hang indefinitely when the logout endpoint is unreachable', async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const source = await readFile(resolve(root, 'src/components/student-shell.js'), 'utf8');
  assert.match(source, /Promise\.race\(\[api\('\/api\/auth\/logout',\{method:'POST',keepalive:true\}\),new Promise\(resolve=>window\.setTimeout\(resolve,1200\)\)\]\)/);
  assert.ok(source.indexOf("location.assign('/login')") > source.indexOf("['tsz_authenticated','tsz_auth_token'"));
});

test('result history script receives a fresh cache-busting version when its implementation changes', async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const page = await readFile(resolve(root, 'results.html'), 'utf8');
  assert.match(page, /src="\/src\/components\/results\.js\?v=tsz-results-20261228-insufficient-attempt-r16"/);
});

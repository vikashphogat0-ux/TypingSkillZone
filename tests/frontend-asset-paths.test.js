import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('every HTML stylesheet URL resolves to a deployed source asset', () => {
  const pages = readdirSync(root).filter((name) => name.endsWith('.html'));
  assert.ok(pages.length > 0, 'expected root HTML pages to be present');

  const stylesheetUrls = [];
  for (const page of pages) {
    const html = readFileSync(path.join(root, page), 'utf8');
    const links = html.match(/<link\b[^>]*>/gi) || [];

    for (const link of links) {
      if (!/\brel=["'][^"']*stylesheet[^"']*["']/i.test(link)) continue;
      const href = link.match(/\bhref=["']([^"']+)["']/i)?.[1];
      if (!href || /^(?:https?:)?\/\//i.test(href) || href.startsWith('data:')) continue;

      assert.ok(
        href.startsWith('/src/styles/'),
        `${page} references a stylesheet outside the deployed /src/styles/ asset path: ${href}`
      );

      const diskPath = path.join(root, href.replace(/^\//, '').split(/[?#]/, 1)[0]);
      assert.ok(existsSync(diskPath), `${page} references a missing stylesheet: ${href}`);
      stylesheetUrls.push(href);
    }
  }

  assert.ok(stylesheetUrls.length > 0, 'expected local stylesheets to be referenced');
});

test('Wrangler serves repository-root static assets through ASSETS', () => {
  const config = readFileSync(path.join(root, 'wrangler.toml'), 'utf8');
  assert.match(config, /^\[assets\]$/m);
  assert.match(config, /^directory = "\."$/m);
  assert.match(config, /^binding = "ASSETS"$/m);
  assert.ok(config.includes('run_worker_first = ['));
  for (const route of ['"/api/*"', '"/"', '"/admin/*"', '"/exams/*"', '"/results/*"', '"/test/*"']) {
    assert.ok(config.includes(route), `Worker-first route pattern is missing: ${route}`);
  }
});

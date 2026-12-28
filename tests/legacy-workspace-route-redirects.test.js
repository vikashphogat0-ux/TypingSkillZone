import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('retired dashboard and duplicate admin aliases redirect to the canonical replacement workspace', async () => {
  const source = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  const routes = [
    ['/dashboard/practice', '/practice'],
    ['/dashboard/mock-exams', '/exams'],
    ['/dashboard/passages', '/passages'],
    ['/dashboard/results', '/results'],
    ['/dashboard/analytics', '/analytics'],
    ['/dashboard/profile', '/profile'],
    ['/dashboard/subscription', '/dashboard'],
    ['/library', '/passages'],
    ['/mock-exams', '/exams'],
    ['/subscription', '/dashboard'],
    ['/pricing', '/register'],
    ['/admin/exams', '/admin/profiles'],
    ['/admin/exam-profiles', '/admin/profiles'],
    ['/admin/audit-logs', '/admin/audit']
  ];
  const blockStart = source.indexOf('const legacyWorkspaceRedirects = {');
  const blockEnd = source.indexOf('const pageAliases = {', blockStart);
  assert.ok(blockStart >= 0 && blockEnd > blockStart, 'legacy redirects must be registered before legacy page aliases');
  const block = source.slice(blockStart, blockEnd);
  for (const [legacy, canonical] of routes) {
    assert.ok(block.includes("'" + legacy + "': '" + canonical + "'"), legacy + ' must point to ' + canonical);
  }
  assert.match(block, /c\.redirect\(canonicalPath \+ url\.search, 302\)/);
});

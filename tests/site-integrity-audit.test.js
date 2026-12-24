import test from 'node:test';
import assert from 'node:assert/strict';
import { auditSite } from '../scripts/audit-site-integrity.mjs';

test('all root website pages have valid local script, stylesheet, image and document references', () => {
  const report = auditSite();
  assert.ok(report.pageCount >= 30, 'the audit should include the complete website page set');
  const missing = report.pages.flatMap(page => page.missingResources.map(resource => ({
    page: page.page,
    ...resource
  })));
  assert.deepEqual(missing, [], 'broken local references must be fixed before changes merge');
});

test('every audited page has a document title', () => {
  const report = auditSite();
  const missingTitles = report.pages.filter(page => !page.title).map(page => page.page);
  assert.deepEqual(missingTitles, [], 'every page must have a meaningful browser title');
});

test('all page meta descriptions use valid quoted HTML attributes', () => {
  const report = auditSite();
  const malformed = report.pages.flatMap(page => page.malformedMetaDescriptions.map(tag => ({
    page: page.page,
    tag
  })));
  assert.deepEqual(malformed, [], 'malformed meta descriptions can swallow subsequent head elements such as the document title');
});

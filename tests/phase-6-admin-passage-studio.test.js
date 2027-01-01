import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('Passage Studio readability overrides target the actual rendered workspace and raise dense copy sizes', async () => {
  const html = await read('admin-passages.html');
  const css = await read('src/styles/passage-studio.css');
  assert.match(html, /class="passage-studio"/);
  assert.doesNotMatch(html, /id="passage-studio"/);
  assert.match(css, /\.passage-studio \.studio-kicker \{ font-size: 11px; \}/);
  assert.match(css, /\.passage-studio \.studio-table th \{ font-size: 11px; \}/);
  assert.match(css, /\.passage-studio \.studio-table td \{ font-size: 12px; \}/);
  assert.match(css, /\.passage-studio \.content-panel textarea \{ font-size: 13px; \}/);
  assert.doesNotMatch(css, /#passage-studio/);
});

test('Passage library table remains horizontally scrollable and keyboard reachable', async () => {
  const html = await read('admin-passages.html');
  const css = await read('src/styles/passage-studio.css');
  assert.match(html, /class="table-wrapper" role="region" aria-label="Passage library records" tabindex="0"/);
  assert.match(css, /\.passage-studio \.library-panel \.table-wrapper \{[\s\S]*?overflow-x: auto/);
  assert.match(css, /\.passage-studio \.library-panel \.table-wrapper:focus-visible/);
});

test('Passage Studio uses stacked workspace panels and readable two-column controls on compact screens', async () => {
  const css = await read('src/styles/passage-studio.css');
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?\.passage-studio \.studio-ingest-grid,[\s\S]*?grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /@media \(max-width: 420px\)[\s\S]*?\.passage-studio \.studio-form-grid \{ grid-template-columns: minmax\(0, 1fr\); \}/);
});

test('Admin dashboard improves metric labels and recent activity hierarchy without changing data sources', async () => {
  const html = await read('admin.html');
  const controller = await read('src/components/admin-dashboard.js');
  assert.match(html, /admin-dashboard-stats \.admin-mini-stat > span \{ color:#66758B; font-size:12px/);
  assert.match(html, /admin-activity-item strong \{ font-size:13px/);
  assert.match(html, /@media\(max-width:560px\)/);
  assert.match(controller, /api\('\/api\/admin\/dashboard'\)/);
  assert.match(controller, /counts\.published_passages/);
  const cleanAdmin = await read('frontend/app/admin.js');
  assert.match(cleanAdmin, /api\('\/api\/admin\/passages\?limit=2000'/);
  assert.match(cleanAdmin, /Up to 500 latest records/);
  assert.doesNotMatch(controller, /INSERT INTO|UPDATE |DELETE FROM/);
});

test('Passage Studio upload summary includes ZIP alongside the accepted source formats', async () => {
  const html = await read('admin-passages.html');
  assert.match(html, /TXT · DOCX · DOC · PDF · HTML · RTF · MD · CSV · ZIP/);
  assert.match(html, /accept="[^"]*\.zip/);
});

test('Passage Studio library requests the full supported passage page size', async () => {
  const controller = await readFile(new URL('../frontend/app/admin.js', import.meta.url), 'utf8');
  assert.match(controller, /api\("\/api\/admin\/passages\?limit=2000",\{admin:true\}\)/);
});

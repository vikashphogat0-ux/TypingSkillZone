import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('admin dashboard and student-profile dates parse D1 UTC timestamps consistently', async () => {
  const dashboard = await readFile(new URL('../src/components/admin-dashboard.js', import.meta.url), 'utf8');
  const profiles = await readFile(new URL('../src/components/admin-exam-profiles.js', import.meta.url), 'utf8');
  assert.match(dashboard, /raw\.replace\(' ','T'\)\+'Z'/);
  assert.match(profiles, /raw\.replace\(' ','T'\)\+'Z'/);
});

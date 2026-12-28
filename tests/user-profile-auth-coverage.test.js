import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('student account-profile endpoints are protected by current database-backed student authentication', async () => {
  const source = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  const middleware = "app.use('/api/user/*', authMiddleware, studentMiddleware);";
  const getRoute = "app.get('/api/user/profile', async (c) => {";
  const putRoute = "app.put('/api/user/profile', zValidator('json', profileUpdateSchema), async (c) => {";
  const middlewareIndex = source.indexOf(middleware);
  const getIndex = source.indexOf(getRoute);
  const putIndex = source.indexOf(putRoute);

  assert.ok(middlewareIndex >= 0, 'account profile routes must use authMiddleware and studentMiddleware');
  assert.ok(getIndex > middlewareIndex, 'GET profile route must be registered after its auth middleware');
  assert.ok(putIndex > middlewareIndex, 'PUT profile route must be registered after its auth middleware');
  assert.match(source.slice(getIndex, putIndex), /c\.get\('user'\)\.userId/);
  assert.match(source.slice(putIndex, source.indexOf("app.get('/api/admin/students'", putIndex)), /c\.get\('user'\)\.userId/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('password reset atomically invalidates every outstanding link for the account', async () => {
  const source = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  const routeStart = source.indexOf("app.post('/api/auth/reset-password'");
  const routeEnd = source.indexOf("\n});", routeStart);
  assert.notEqual(routeStart, -1, 'password reset route must exist');
  assert.notEqual(routeEnd, -1, 'password reset route must close');
  const route = source.slice(routeStart, routeEnd);

  assert.ok(route.includes("UPDATE password_resets SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL AND EXISTS"));
  assert.ok(route.includes('requested.id = ? AND requested.user_id = ? AND requested.token_hash = ?'));
  assert.ok(route.includes('requested.expires_at > datetime(\'now\')'));
  assert.ok(route.includes('.bind(reset.user_id, reset.reset_id, reset.user_id, tokenHash)'));
  assert.ok(route.includes('Number(claimed.meta?.changes || 0) < 1'));
  assert.ok(route.indexOf('const passwordHash = await hashPassword(password)') < route.indexOf('const claimed = await db.prepare('));
  assert.ok(route.indexOf('const claimed = await db.prepare(') < route.indexOf('UPDATE users SET password = ?'));
  assert.ok(!route.includes('WHERE id = ? AND used_at IS NULL AND expires_at > datetime'));
});

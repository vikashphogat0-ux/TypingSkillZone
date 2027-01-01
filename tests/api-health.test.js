import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/index.js';

function createDb(schemaReady) {
  return {
    prepare(query) {
      assert.match(query, /sqlite_master/);
      return {
        first: async () => ({ db_ok: 1, schema_ok: Number(schemaReady) })
      };
    }
  };
}

test('health reports ready only when D1 and the application schema are available', async () => {
  const response = await app.fetch(
    new Request('https://example.test/api/health'),
    { DB: createDb(true), FRONTEND_URL: 'https://example.test' }
  );

  assert.equal(response.status, 200);
  const health = await response.json();
  assert.equal(health.status, 'ok');
  assert.equal(health.database, 'cloudflare-d1');
  assert.ok(Number.isFinite(Date.parse(health.timestamp)));
});

test('health reports degraded when D1 is reachable but migrations are missing', async () => {
  const response = await app.fetch(
    new Request('https://example.test/api/health'),
    { DB: createDb(false), FRONTEND_URL: 'https://example.test' }
  );

  assert.equal(response.status, 503);
  assert.equal((await response.json()).status, 'degraded');
});

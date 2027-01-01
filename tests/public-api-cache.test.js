import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/index.js';

test('public exam catalogue is cached at the edge for its advertised short TTL', async () => {
  const originalCaches = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  const entries = new Map();
  const pendingWrites = [];
  let databaseReads = 0;
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: {
      default: {
        match: async request => entries.get(request.url)?.clone() ?? null,
        put: async (request, response) => entries.set(request.url, response)
      }
    }
  });

  try {
    const env = {
      FRONTEND_URL: 'https://example.test',
      DB: {
        prepare: () => ({
          all: async () => {
            databaseReads += 1;
            return {
              results: [{
                id: 1,
                code: 'SSC_CHSL_2026_LDC_JSA_EN',
                name: 'SSC CHSL English',
                language: 'English',
                status: 'active',
                duration_minutes: 10,
                passing_wpm: 35
              }]
            };
          }
        })
      }
    };
    const executionContext = { waitUntil: promise => pendingWrites.push(promise) };
    const request = () => new Request('https://example.test/api/exams');

    const first = await app.fetch(request(), env, executionContext);
    assert.equal(first.status, 200);
    assert.match(first.headers.get('Cache-Control'), /s-maxage=60/);
    await first.json();
    await Promise.all(pendingWrites);

    const second = await app.fetch(request(), env, executionContext);
    assert.equal(second.status, 200);
    assert.equal((await second.json()).exams.length, 1);
    assert.equal(databaseReads, 1);
  } finally {
    if (originalCaches) Object.defineProperty(globalThis, 'caches', originalCaches);
    else delete globalThis.caches;
  }
});

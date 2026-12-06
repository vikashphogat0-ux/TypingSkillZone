import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { signJWT, verifyJWT } from '../src/middleware/auth.js';

const secret = 'test-secret-that-is-long-enough-for-hmac-256';

test('JWT signature and required expiry are validated', async () => {
  const token = await signJWT({ userId: 42 }, secret, 60);
  const payload = await verifyJWT(token, secret);
  assert.equal(payload.userId, 42);
  assert.ok(payload.exp > Math.floor(Date.now() / 1000));
});

function createExpiredToken(secret) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({
    userId: 42,
    iat: Math.floor(Date.now() / 1000) - 120,
    exp: Math.floor(Date.now() / 1000) - 60
  });
  const signature = createHmac('sha256', secret)
    .update(header + '.' + payload)
    .digest('base64url');
  return header + '.' + payload + '.' + signature;
}

test('expired JWT is rejected', async () => {
  assert.equal(await verifyJWT(createExpiredToken(secret), secret), null);
});

test('JWT signed with another secret is rejected', async () => {
  const token = await signJWT({ userId: 42 }, secret, 60);
  assert.equal(await verifyJWT(token, secret + '-wrong'), null);
});

test('malformed token is rejected', async () => {
  assert.equal(await verifyJWT('not.a.jwt', secret), null);
  assert.equal(await verifyJWT('a.b.c.d', secret), null);
});

import { createMiddleware } from 'hono/factory';

const encoder = new TextEncoder();

function encodeBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function decodeBase64Url(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error('Invalid base64url value');
  }
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function encodeJson(value) {
  return encodeBase64Url(encoder.encode(JSON.stringify(value)));
}

function decodeJson(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}

export async function signJWT(payload, secret, expiresInSeconds = 86400) {
  if (typeof secret !== 'string' || secret.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters.');
  }
  if (!Number.isSafeInteger(expiresInSeconds) || expiresInSeconds <= 0) {
    throw new Error('JWT lifetime must be a positive integer.');
  }

  const now = Math.floor(Date.now() / 1000);
  const headerPart = encodeJson({ alg: 'HS256', typ: 'JWT' });
  const payloadPart = encodeJson({
    ...payload,
    iat: now,
    exp: now + expiresInSeconds
  });
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(headerPart + '.' + payloadPart)
  );
  return headerPart + '.' + payloadPart + '.' + encodeBase64Url(new Uint8Array(signature));
}

export async function verifyJWT(token, secret) {
  try {
    if (typeof secret !== 'string' || secret.length < 32) return null;
    if (typeof token !== 'string' || token.length > 8192) return null;

    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [headerPart, payloadPart, signaturePart] = parts;
    const header = decodeJson(headerPart);
    if (!header || header.alg !== 'HS256' || header.typ !== 'JWT') return null;

    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      decodeBase64Url(signaturePart),
      encoder.encode(headerPart + '.' + payloadPart)
    );
    if (!valid) return null;

    const payload = decodeJson(payloadPart);
    const now = Math.floor(Date.now() / 1000);
    if (!payload || typeof payload !== 'object') return null;
    if (!Number.isSafeInteger(payload.userId) || payload.userId <= 0) return null;
    if (!Number.isSafeInteger(payload.exp) || payload.exp <= now) return null;
    if (payload.nbf !== undefined &&
        (!Number.isSafeInteger(payload.nbf) || payload.nbf > now)) return null;

    return payload;
  } catch {
    return null;
  }
}

export const authMiddleware = createMiddleware(async (c, next) => {
  const authorization = c.req.header('Authorization') || '';
  const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);
  if (!match) {
    return c.json({ error: 'Access denied. A bearer token is required.' }, 401);
  }

  if (!c.env.DB || !c.env.JWT_SECRET || c.env.JWT_SECRET.length < 32) {
    return c.json({ error: 'Authentication service is not configured.' }, 503);
  }

  const payload = await verifyJWT(match[1], c.env.JWT_SECRET);
  if (!payload) {
    return c.json({ error: 'Token expired or invalid.' }, 401);
  }

  const user = await c.env.DB
    .prepare('SELECT id, role, status FROM users WHERE id = ?')
    .bind(payload.userId)
    .first();

  if (!user || String(user.status || '').toLowerCase() !== 'active') {
    return c.json({ error: 'Account is not active.' }, 403);
  }

  // Use current database role, not a possibly stale role claim in the token.
  c.set('user', {
    userId: user.id,
    role: String(user.role || 'USER').toUpperCase()
  });
  await next();
});

export const adminMiddleware = createMiddleware(async (c, next) => {
  const user = c.get('user');
  if (!user || user.role !== 'ADMIN') {
    return c.json({ error: 'Insufficient permissions.' }, 403);
  }
  await next();
});

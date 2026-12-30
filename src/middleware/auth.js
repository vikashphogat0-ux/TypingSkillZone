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

async function hashSessionToken(token) {
  const digest = new Uint8Array(await crypto.subtle.digest(
    'SHA-256',
    encoder.encode(token)
  ));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const authMiddleware = createMiddleware(async (c, next) => {
  const authorization = c.req.header('Authorization') || '';
  const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);
  if (!match) {
    return c.json({ error: 'Access denied. A bearer token is required.' }, 401);
  }

  const db = c.get('db');
  if (!db || !c.env.JWT_SECRET || c.env.JWT_SECRET.length < 32) {
    return c.json({ error: 'Authentication service is not configured.' }, 503);
  }

  const payload = await verifyJWT(match[1], c.env.JWT_SECRET);
  if (!payload || typeof payload.jti !== 'string' || payload.jti.length < 40) {
    return c.json({ error: 'Token expired, invalid or no longer supported. Please sign in again.' }, 401);
  }

  const tokenHash = await hashSessionToken(match[1]);
  const session = await db.prepare(
    "SELECT id FROM user_sessions WHERE token_id = ? AND user_id = ? AND token_hash = ? AND revoked_at IS NULL AND expires_at > datetime('now')"
  ).bind(payload.jti, payload.userId, tokenHash).first();
  if (!session) {
    return c.json({ error: 'Session expired or revoked. Please sign in again.' }, 401);
  }

  const user = await db
    .prepare('SELECT id, role, status FROM users WHERE id = ?')
    .bind(payload.userId)
    .first();

  if (!user || String(user.status || '').toLowerCase() !== 'active') {
    return c.json({ error: 'Account is not active.' }, 403);
  }

  // Use current database role, not a possibly stale role claim in the token.
  c.set('user', {
    userId: Number(user.id),
    role: String(user.role || 'USER').toUpperCase()
  });
  c.set('authSessionId', payload.jti);
  await db.prepare("UPDATE user_sessions SET last_seen_at = datetime('now') WHERE token_id = ? AND (last_seen_at IS NULL OR last_seen_at <= datetime('now', '-5 minutes'))")
    .bind(payload.jti).run();
  await next();
});

export const studentMiddleware = createMiddleware(async (c, next) => {
  const user = c.get('user');
  if (!user || user.role !== 'USER') {
    return c.json({ error: 'Student access required.' }, 403);
  }
  await next();
});

export function requiredPermission(method, path) {
  const verb = String(method || 'GET').toUpperCase();
  if (path === '/api/admin/me') return 'exams.read';
  if (path.startsWith('/api/admin/dashboard')) return 'exams.read';
  if (path.startsWith('/api/admin/users')) {
    return path.endsWith('/role') ? 'roles.write' : 'students.read';
  }
  if (path.startsWith('/api/admin/students')) {
    if (verb === 'GET') return 'students.read';
    if (verb === 'PATCH') return 'students.suspend';
    return 'students.write';
  }
  if (path.startsWith('/api/admin/exam-profiles')) return verb === 'GET' ? 'exams.read' : 'exams.write';
  if (path.startsWith('/api/admin/exams')) return verb === 'GET' ? 'exams.read' : 'exams.write';
  if (path.startsWith('/api/admin/passages')) {
    if (verb === 'GET') return 'passages.read';
    if (path.includes('/assignments') || path.includes('/bulk-assign') || path.includes('/groups') || path.includes('/memberships')) return 'passages.assign';
    if (path.includes('/publish') || path.includes('/unpublish') ||
        path.endsWith('/bulk-status') || path.endsWith('/schedule')) return 'passages.publish';
    return 'passages.write';
  }
  if (path.startsWith('/api/institutes')) return verb === 'GET' ? 'institutes.read' : 'institutes.write';
  if (path.startsWith('/api/admin/roles')) return verb === 'GET' ? 'roles.read' : 'roles.write';
  if (path.startsWith('/api/admin/audit-logs') || path.startsWith('/api/admin/diagnostics')) return 'audit.read';
  if (path.startsWith('/api/admin/results')) return verb === 'GET' ? 'results.read' : 'results.manage';
  if (path.startsWith('/api/admin/subscriptions')) return verb === 'GET' ? 'subscriptions.read' : 'subscriptions.write';
  if (path.startsWith('/api/admin/payments')) return 'payments.read';
  if (path.startsWith('/api/admin/notifications')) return 'notifications.write';
  if (path.startsWith('/api/admin/content')) return 'content.write';
  if (path.startsWith('/api/admin/settings')) return 'settings.write';
  return null;
}

export const adminMiddleware = createMiddleware(async (c, next) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Insufficient permissions.' }, 403);

  if (user.role !== 'SUPER_ADMIN') {
    const permission = requiredPermission(c.req.method, c.req.path);
    if (!permission) return c.json({ error: 'No permission is defined for this admin action.' }, 403);

    const allowed = await c.get('db').prepare(
      'SELECT p.code FROM roles r JOIN role_permissions rp ON rp.role_id = r.id JOIN permissions p ON p.id = rp.permission_id WHERE r.code = ? AND p.code = ? LIMIT 1'
    ).bind(user.role, permission).first();
    if (!allowed) return c.json({ error: 'Insufficient permissions: ' + permission }, 403);
  }

  await next();

  const method = c.req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || c.res.status < 200 || c.res.status >= 400) return;
  // AR source-profile review writes their own before/after audit record in the route.

  try {
    const segments = c.req.path.split('/').filter(Boolean);
    const resourceType = segments[1] === 'admin' ? (segments[2] || 'admin') : (segments[1] || 'admin');
    const resourceId = segments.find((segment, index) => index >= 3 && segment.length > 0 && [...segment].every((character) => character >= '0' && character <= '9')) || null;
    const summary = JSON.stringify({
      method,
      path: c.req.path,
      status: c.res.status
    });
    await c.get('db').prepare(
      'INSERT INTO admin_audit_logs (actor_user_id, action, resource_type, resource_id, after_data, ip_address, user_agent, correlation_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(
      user.userId,
      method + ' ' + c.req.path,
      resourceType,
      resourceId,
      summary,
      c.req.header('CF-Connecting-IP') || null,
      (c.req.header('User-Agent') || '').slice(0, 500) || null,
      c.req.header('X-Request-ID') || null
    ).run();
  } catch (error) {
    console.error('Admin audit record could not be stored:', error?.message || 'unknown error');
  }
});

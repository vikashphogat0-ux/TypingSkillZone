const encoder = new TextEncoder();
const WINDOW_MINUTES = 15;
const MAX_FAILED_ATTEMPTS = 20;

const CREATE_RATE_LIMIT_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS auth_login_rate_limits (
    ip_hash TEXT PRIMARY KEY,
    window_started_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    blocked_until TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`;

const CREATE_RATE_LIMIT_INDEX_SQL = `
  CREATE INDEX IF NOT EXISTS idx_auth_login_rate_limits_updated
    ON auth_login_rate_limits (updated_at)
`;

function isMissingRateLimitTableError(err) {
  return /no such table:\s*auth_login_rate_limits/i.test(String(err?.message || err));
}

async function ensureRateLimitTable(db) {
  await db.prepare(CREATE_RATE_LIMIT_TABLE_SQL).run();
  await db.prepare(CREATE_RATE_LIMIT_INDEX_SQL).run();
}

export async function getLoginRateLimitKey(ipAddress, secret) {
  const ip = String(ipAddress || '').trim();
  if (!ip || ip.length > 64 || typeof secret !== 'string' || secret.length < 32) return null;

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const digest = new Uint8Array(await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode('typing-skill-zone:login-rate-limit:' + ip)
  ));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function isLoginRateLimited(db, key) {
  if (!key) return false;
  const query = () => db.prepare(
    "SELECT 1 AS blocked FROM auth_login_rate_limits WHERE ip_hash = ? AND blocked_until > datetime('now') LIMIT 1"
  ).bind(key).first();

  try {
    return Boolean(await query());
  } catch (err) {
    if (!isMissingRateLimitTableError(err)) throw err;
    try {
      await ensureRateLimitTable(db);
      return Boolean(await query());
    } catch (retryErr) {
      if (isMissingRateLimitTableError(retryErr)) {
        console.warn('auth_login_rate_limits table missing; failing open on login rate limit check');
        return false;
      }
      throw retryErr;
    }
  }
}

export async function recordFailedLogin(db, key) {
  if (!key) return false;
  const query = () => db.prepare(
    `INSERT INTO auth_login_rate_limits (ip_hash, window_started_at, attempts, blocked_until, updated_at)
     VALUES (?, datetime('now'), 1, NULL, datetime('now'))
     ON CONFLICT(ip_hash) DO UPDATE SET
       attempts = CASE
         WHEN window_started_at <= datetime('now', '-${WINDOW_MINUTES} minutes') THEN 1
         ELSE attempts + 1
       END,
       window_started_at = CASE
         WHEN window_started_at <= datetime('now', '-${WINDOW_MINUTES} minutes') THEN datetime('now')
         ELSE window_started_at
       END,
       blocked_until = CASE
         WHEN window_started_at <= datetime('now', '-${WINDOW_MINUTES} minutes') THEN NULL
         WHEN attempts + 1 >= ${MAX_FAILED_ATTEMPTS} THEN datetime('now', '+${WINDOW_MINUTES} minutes')
         ELSE blocked_until
       END,
       updated_at = datetime('now')
     RETURNING attempts, blocked_until`
  ).bind(key).first();

  try {
    const state = await query();
    return Number(state?.attempts || 0) >= MAX_FAILED_ATTEMPTS || Boolean(state?.blocked_until);
  } catch (err) {
    if (!isMissingRateLimitTableError(err)) throw err;
    try {
      await ensureRateLimitTable(db);
      const state = await query();
      return Number(state?.attempts || 0) >= MAX_FAILED_ATTEMPTS || Boolean(state?.blocked_until);
    } catch (retryErr) {
      if (isMissingRateLimitTableError(retryErr)) {
        console.warn('auth_login_rate_limits table missing; failing open on failed login recording');
        return false;
      }
      throw retryErr;
    }
  }
}

export const LOGIN_RATE_LIMIT_POLICY = Object.freeze({
  windowMinutes: WINDOW_MINUTES,
  maxFailedAttempts: MAX_FAILED_ATTEMPTS,
  blockMinutes: WINDOW_MINUTES
});

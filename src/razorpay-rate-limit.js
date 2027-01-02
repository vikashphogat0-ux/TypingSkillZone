const encoder = new TextEncoder();

export const ORDER_RATE_LIMIT_WINDOW_MINUTES = 10;
export const MAX_ORDERS_PER_WINDOW = 10;
export const ORDER_RATE_LIMIT_RETRY_AFTER_SECONDS = 600;

const CREATE_ORDER_RATE_LIMIT_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS razorpay_order_rate_limits (
    bucket_key TEXT PRIMARY KEY,
    window_started_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`;

function isMissingRateLimitTableError(err) {
  return /no such table:\s*razorpay_order_rate_limits/i.test(String(err?.message || err));
}

async function ensureOrderRateLimitTable(db) {
  await db.prepare(CREATE_ORDER_RATE_LIMIT_TABLE_SQL).run();
}

export async function getOrderRateLimitKey(userId, ipAddress) {
  if (userId != null) {
    return 'user:' + userId;
  }

  const ip = String(ipAddress || '').trim();
  if (!ip) return null;

  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', encoder.encode('ip:' + ip))
  );
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function checkAndRecordOrderRateLimit(db, bucketKey) {
  if (!db || !bucketKey) {
    return {
      limited: false,
      attempts: 0,
      retryAfterSeconds: ORDER_RATE_LIMIT_RETRY_AFTER_SECONDS,
    };
  }

  const query = () =>
    db
      .prepare(
        `INSERT INTO razorpay_order_rate_limits (bucket_key, window_started_at, attempts, updated_at)
         VALUES (?, datetime('now'), 1, datetime('now'))
         ON CONFLICT(bucket_key) DO UPDATE SET
           window_started_at = CASE
             WHEN datetime(window_started_at) <= datetime('now', '-${ORDER_RATE_LIMIT_WINDOW_MINUTES} minutes') THEN datetime('now')
             ELSE window_started_at
           END,
           attempts = CASE
             WHEN datetime(window_started_at) <= datetime('now', '-${ORDER_RATE_LIMIT_WINDOW_MINUTES} minutes') THEN 1
             ELSE attempts + 1
           END,
           updated_at = datetime('now')
         RETURNING attempts`
      )
      .bind(bucketKey)
      .first();

  try {
    const row = await query();
    const attempts = Number(row?.attempts || 0);
    return {
      limited: attempts > MAX_ORDERS_PER_WINDOW,
      attempts,
      retryAfterSeconds: ORDER_RATE_LIMIT_RETRY_AFTER_SECONDS,
    };
  } catch (err) {
    if (!isMissingRateLimitTableError(err)) {
      console.warn('razorpay order rate limit check failed; failing open', err?.message || err);
      return {
        limited: false,
        attempts: 0,
        retryAfterSeconds: ORDER_RATE_LIMIT_RETRY_AFTER_SECONDS,
      };
    }
    try {
      await ensureOrderRateLimitTable(db);
      const row = await query();
      const attempts = Number(row?.attempts || 0);
      return {
        limited: attempts > MAX_ORDERS_PER_WINDOW,
        attempts,
        retryAfterSeconds: ORDER_RATE_LIMIT_RETRY_AFTER_SECONDS,
      };
    } catch (retryErr) {
      console.warn(
        'razorpay_order_rate_limits table unavailable; failing open on order rate limit check',
        retryErr?.message || retryErr
      );
      return {
        limited: false,
        attempts: 0,
        retryAfterSeconds: ORDER_RATE_LIMIT_RETRY_AFTER_SECONDS,
      };
    }
  }
}

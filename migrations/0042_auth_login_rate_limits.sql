-- Additive login-abuse protection. IP addresses are stored only as keyed HMAC digests.
-- Existing users, sessions, profiles, passages and results are not modified.
CREATE TABLE IF NOT EXISTS auth_login_rate_limits (
  ip_hash TEXT PRIMARY KEY,
  window_started_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  blocked_until TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_auth_login_rate_limits_updated
  ON auth_login_rate_limits (updated_at);

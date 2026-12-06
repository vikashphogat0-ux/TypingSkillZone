-- Additive student personal-profile fields. Preserves all existing user accounts.
ALTER TABLE users ADD COLUMN mobile TEXT;
ALTER TABLE users ADD COLUMN date_of_birth TEXT;
ALTER TABLE users ADD COLUMN gender TEXT;
ALTER TABLE users ADD COLUMN state TEXT;
ALTER TABLE users ADD COLUMN district TEXT;
ALTER TABLE users ADD COLUMN address TEXT;
CREATE INDEX IF NOT EXISTS idx_users_mobile ON users(mobile);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_mobile_unique ON users(mobile) WHERE mobile IS NOT NULL AND mobile <> '';

ALTER TABLE users ADD COLUMN terms_accepted_at TEXT;
ALTER TABLE users ADD COLUMN referral_code TEXT;
ALTER TABLE users ADD COLUMN marketing_opt_in INTEGER NOT NULL DEFAULT 0;

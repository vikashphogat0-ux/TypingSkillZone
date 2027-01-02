export const TRIAL_DAYS = 7;
export const FREE_DAILY_PASSAGE_LIMIT = 1;

const DAY_MS = 24 * 60 * 60 * 1000;

export const PLANS = {
  monthly: {
    code: 'monthly',
    name: 'Starter Pass',
    durationDays: 30,
    amountPaise: 9900,
    originalAmountPaise: 19900,
    priceLabel: '₹99',
    originalPriceLabel: '₹199',
    perMonthLabel: '₹99/mo',
    badge: 'Launch Offer',
    saveLabel: 'Save 50%',
    tagline: 'Full access for 1 month of focused practice',
    popular: false,
    features: [
      'Unlimited daily typing passages',
      'All exam profiles & rules',
      'Detailed error & accuracy analysis',
      'Full attempt history & progress tracking',
    ],
  },
  quarterly: {
    code: 'quarterly',
    name: 'Pro Exam Pass',
    durationDays: 90,
    amountPaise: 24900,
    originalAmountPaise: 59700,
    priceLabel: '₹249',
    originalPriceLabel: '₹597',
    perMonthLabel: '₹83/mo',
    badge: 'Most Popular',
    saveLabel: 'Save 58%',
    tagline: 'Best for one full SSC, RRB, CAPF, UP Police, AIIMS or AHC cycle',
    popular: true,
    features: [
      'Everything in Starter Pass',
      '90 days of uninterrupted exam prep',
      'All SSC, RRB, CAPF, UP Police, AIIMS & AHC sets',
      'Priority support & exam rule updates',
    ],
  },
  annual: {
    code: 'annual',
    name: 'Annual Selection Pass',
    durationDays: 365,
    amountPaise: 59900,
    originalAmountPaise: 238800,
    priceLabel: '₹599',
    originalPriceLabel: '₹2,388',
    perMonthLabel: '₹50/mo',
    badge: 'Best Value',
    saveLabel: 'Save 75%',
    tagline: 'All exams, all daily sets & future profiles for 12 months',
    popular: false,
    features: [
      'Everything in Pro Exam Pass',
      'Full 12 months of unlimited practice',
      'Access to all future exam profiles',
      'Lowest monthly effective price (₹50/mo)',
    ],
  },
};

export function listPublicPlans() {
  return [PLANS.monthly, PLANS.quarterly, PLANS.annual];
}

export function getPlanByCode(code) {
  if (!code || typeof code !== 'string') return null;
  const key = code.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(PLANS, key) ? PLANS[key] : null;
}

export async function ensureSubscriptionTables(db) {
  if (!db) return;
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS payment_orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        plan_code TEXT,
        razorpay_order_id TEXT NOT NULL UNIQUE,
        razorpay_payment_id TEXT,
        amount_paise INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'INR',
        status TEXT NOT NULL DEFAULT 'created',
        receipt TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        paid_at TEXT
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS user_subscriptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL UNIQUE,
        plan_code TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        starts_at TEXT NOT NULL,
        ends_at TEXT NOT NULL,
        razorpay_payment_id TEXT,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_payment_orders_user_id ON payment_orders (user_id)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_user_subscriptions_ends_at ON user_subscriptions (ends_at)'),
  ]);
}

function parseTimestampMs(value) {
  if (!value) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const str = String(value).trim();
  if (!str) return null;
  const normalized = str.includes('T') ? str : str.replace(' ', 'T') + (str.endsWith('Z') ? '' : 'Z');
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : null;
}

function computeDaysLeft(endsMs, nowMs) {
  if (endsMs == null || endsMs <= nowMs) return 0;
  return Math.max(1, Math.ceil((endsMs - nowMs) / DAY_MS));
}

export async function getUserEntitlement(db, user, nowMs = Date.now()) {
  const base = {
    tier: 'free',
    planCode: null,
    planName: null,
    isPremium: false,
    isTrial: false,
    isExpiredTrial: false,
    trialEndsAt: null,
    trialDaysLeft: 0,
    endsAt: null,
    daysLeft: 0,
    freeDailyPassageLimit: FREE_DAILY_PASSAGE_LIMIT,
  };

  if (!user || user.id == null) {
    return base;
  }

  let sub = null;
  if (db) {
    await ensureSubscriptionTables(db);
    sub = await db
      .prepare('SELECT user_id, plan_code, status, starts_at, ends_at, razorpay_payment_id FROM user_subscriptions WHERE user_id = ? LIMIT 1')
      .bind(user.id)
      .first();
  }

  const createdMs = parseTimestampMs(user.created_at ?? user.createdAt);
  const trialEndsMs = createdMs != null ? createdMs + TRIAL_DAYS * DAY_MS : null;
  const trialEndsAt = trialEndsMs != null ? new Date(trialEndsMs).toISOString() : null;
  const trialActive = trialEndsMs != null && trialEndsMs > nowMs;
  const trialDaysLeft = trialActive ? computeDaysLeft(trialEndsMs, nowMs) : 0;

  if (sub && sub.status === 'active') {
    const endsMs = parseTimestampMs(sub.ends_at);
    if (endsMs != null && endsMs > nowMs) {
      const plan = getPlanByCode(sub.plan_code);
      const daysLeft = computeDaysLeft(endsMs, nowMs);
      return {
        tier: 'paid',
        planCode: sub.plan_code,
        planName: plan ? plan.name : sub.plan_code,
        isPremium: true,
        isTrial: false,
        isExpiredTrial: false,
        trialEndsAt,
        trialDaysLeft,
        endsAt: new Date(endsMs).toISOString(),
        daysLeft,
        freeDailyPassageLimit: FREE_DAILY_PASSAGE_LIMIT,
      };
    }
  }

  if (trialActive) {
    return {
      tier: 'trial',
      planCode: 'trial',
      planName: '7-Day Free Trial',
      isPremium: true,
      isTrial: true,
      isExpiredTrial: false,
      trialEndsAt,
      trialDaysLeft,
      endsAt: trialEndsAt,
      daysLeft: trialDaysLeft,
      freeDailyPassageLimit: FREE_DAILY_PASSAGE_LIMIT,
    };
  }

  return {
    ...base,
    isExpiredTrial: trialEndsMs != null && trialEndsMs <= nowMs,
    trialEndsAt,
    trialDaysLeft: 0,
  };
}

export async function activateSubscription(db, { userId, planCode, razorpayPaymentId = null, nowMs = Date.now() }) {
  const plan = getPlanByCode(planCode);
  if (!plan) {
    throw new Error(`Unknown plan code: ${planCode}`);
  }
  if (userId == null) {
    throw new Error('userId is required to activate a subscription');
  }

  await ensureSubscriptionTables(db);

  const existing = await db
    .prepare('SELECT starts_at, ends_at, status FROM user_subscriptions WHERE user_id = ? LIMIT 1')
    .bind(userId)
    .first();

  const existingEndsMs = existing && existing.status === 'active' ? parseTimestampMs(existing.ends_at) : null;
  const hasFutureEnd = existingEndsMs != null && existingEndsMs > nowMs;

  const baseMs = hasFutureEnd ? existingEndsMs : nowMs;
  const startsAt = hasFutureEnd && existing.starts_at
    ? existing.starts_at
    : new Date(nowMs).toISOString();
  const endsAt = new Date(baseMs + plan.durationDays * DAY_MS).toISOString();
  const updatedAt = new Date(nowMs).toISOString();

  await db
    .prepare(`
      INSERT INTO user_subscriptions (user_id, plan_code, status, starts_at, ends_at, razorpay_payment_id, updated_at)
      VALUES (?, ?, 'active', ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        plan_code = excluded.plan_code,
        status = 'active',
        starts_at = excluded.starts_at,
        ends_at = excluded.ends_at,
        razorpay_payment_id = COALESCE(excluded.razorpay_payment_id, user_subscriptions.razorpay_payment_id),
        updated_at = excluded.updated_at
    `)
    .bind(userId, plan.code, startsAt, endsAt, razorpayPaymentId, updatedAt)
    .run();

  return {
    userId,
    planCode: plan.code,
    planName: plan.name,
    status: 'active',
    startsAt,
    endsAt,
    razorpayPaymentId,
    updatedAt,
  };
}

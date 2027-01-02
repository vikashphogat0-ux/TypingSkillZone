import { api, readStudentToken } from './api.js';
import { openRazorpayCheckout } from './razorpay.js';

const currentPath = typeof location !== 'undefined' ? location.pathname : '/';
const ROOT = currentPath.startsWith('/rebuild') ? '/rebuild' : '';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );

const FALLBACK_PLANS = [
  {
    code: 'starter_monthly',
    name: 'Starter Pass',
    durationDays: 30,
    periodLabel: '/mo',
    priceInr: 99,
    originalPriceInr: 199,
    savingsLabel: 'Save 50%',
    perMonthText: '₹99/month',
    dailyCostText: '~₹3.30/day',
    badge: '',
    popular: false,
    description: 'Ideal for quick exam warm-ups and focused 30-day sprint preparation.',
    features: [
      'Unlimited full-length exam passages',
      'All SSC, CHSL, CGL & Court exam presets',
      'Exact error highlighting & backspace analytics',
      'Detailed WPM, accuracy & consistency history',
      'Instant activation after payment',
    ],
  },
  {
    code: 'pro_quarterly',
    name: 'Pro Exam Pass',
    durationDays: 90,
    periodLabel: '/3 mo',
    priceInr: 249,
    originalPriceInr: 597,
    savingsLabel: 'Save 58%',
    perMonthText: '₹83/month',
    dailyCostText: '~₹2.77/day',
    badge: 'MOST POPULAR',
    popular: true,
    description: 'Built for serious candidates preparing across full exam cycles.',
    features: [
      'Everything in Starter Pass',
      '3 full months of uninterrupted exam mocks',
      'Real-time exam simulator with strict timer rules',
      'Priority passage drops & weak-key diagnostics',
      'Downloadable performance summaries',
      'Stackable validity — extends current plan',
    ],
  },
  {
    code: 'annual_selection',
    name: 'Annual Selection Pass',
    durationDays: 365,
    periodLabel: '/yr',
    priceInr: 599,
    originalPriceInr: 2388,
    savingsLabel: 'Save 75%',
    perMonthText: '₹50/month',
    dailyCostText: '~₹1.64/day',
    badge: 'BEST VALUE',
    popular: false,
    description: 'Our lowest daily cost — complete access for a full year of government typing exams.',
    features: [
      'Everything in Pro Exam Pass',
      'Full 365 days of unlimited passages & exams',
      'Lowest effective cost (~₹1.64/day)',
      'Every new exam format included automatically',
      'Year-long streak tracking & leaderboard access',
      'Stackable validity — never lose unused days',
    ],
  },
];

function normalizePlan(raw, index) {
  const fallback = FALLBACK_PLANS[index] || FALLBACK_PLANS[0];
  const code = String(raw?.code || raw?.plan_code || raw?.id || fallback.code);
  const priceInr = Number(raw?.price_inr ?? raw?.priceInr ?? raw?.price ?? fallback.priceInr);
  const originalPriceInr = Number(
    raw?.original_price_inr ?? raw?.originalPriceInr ?? raw?.mrp_inr ?? fallback.originalPriceInr
  );
  const durationDays = Number(raw?.duration_days ?? raw?.durationDays ?? fallback.durationDays);
  const months = Math.max(1, Math.round(durationDays / 30));
  const perMonth = raw?.perMonthText || `₹${Math.round(priceInr / months)}/month`;
  const dailyCost = raw?.dailyCostText || `~₹${(priceInr / Math.max(1, durationDays)).toFixed(2)}/day`;
  const savePct =
    originalPriceInr > priceInr
      ? Math.round(((originalPriceInr - priceInr) / originalPriceInr) * 100)
      : 0;

  return {
    code,
    name: String(raw?.name || raw?.title || fallback.name),
    durationDays,
    periodLabel: String(raw?.period_label || raw?.periodLabel || fallback.periodLabel),
    priceInr,
    originalPriceInr,
    savingsLabel: raw?.savings_label || raw?.savingsLabel || (savePct > 0 ? `Save ${savePct}%` : fallback.savingsLabel),
    perMonthText: perMonth,
    dailyCostText: dailyCost,
    badge: String(raw?.badge || (code.includes('pro') || index === 1 ? 'MOST POPULAR' : code.includes('annual') || index === 2 ? 'BEST VALUE' : '')),
    popular: Boolean(raw?.popular ?? raw?.is_popular ?? (code.includes('pro') || index === 1)),
    description: String(raw?.description || fallback.description),
    features: Array.isArray(raw?.features) && raw.features.length ? raw.features.map(String) : fallback.features,
  };
}

function getStudentProfile() {
  try {
    return {
      name: localStorage.getItem('tsz_user_name') || '',
      email: localStorage.getItem('tsz_user_email') || '',
    };
  } catch {
    return { name: '', email: '' };
  }
}

function formatSubscriptionBadge(sub) {
  if (!sub || typeof sub !== 'object') return null;
  const status = String(sub.status || sub.state || '').toLowerCase();
  const planName = sub.plan_name || sub.planName || sub.plan_code || sub.planCode || '';
  const daysLeft = Number(sub.days_left ?? sub.daysLeft ?? sub.remaining_days ?? NaN);

  if (status === 'trial' || status === 'demo' || sub.is_trial) {
    const daysText = Number.isFinite(daysLeft)
      ? ` · ${Math.max(0, Math.ceil(daysLeft))} day${Math.ceil(daysLeft) === 1 ? '' : 's'} left`
      : '';
    return {
      kind: 'trial',
      text: `🎉 7-Day Free Demo Active${daysText}`,
    };
  }
  if (status === 'active' || status === 'paid' || sub.active) {
    const daysText = Number.isFinite(daysLeft)
      ? ` · ${Math.max(0, Math.ceil(daysLeft))} day${Math.ceil(daysLeft) === 1 ? '' : 's'} left`
      : '';
    return {
      kind: 'active',
      text: `Active: ${planName || 'Pro Plan'}${daysText}`,
    };
  }
  if (status === 'expired') {
    return {
      kind: 'expired',
      text: 'Demo expired · Upgrade to unlock all passages & exam mocks',
    };
  }
  return null;
}

function setPricingFeedback(message, kind = 'info') {
  const el = document.getElementById('pricing-feedback');
  if (!el) return;
  el.hidden = !message;
  el.dataset.kind = kind;
  el.textContent = message || '';
}

function renderPlanCard(plan, highlighted = false) {
  const cardClass = [
    'pricing-card',
    plan.popular ? 'is-popular' : '',
    highlighted ? 'is-highlighted' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return `
    <article class="${cardClass}" data-plan-card="${esc(plan.code)}">
      ${plan.badge ? `<span class="pricing-ribbon">${esc(plan.badge)}</span>` : ''}
      <header class="pricing-card-head">
        <h3>${esc(plan.name)}</h3>
        <p class="pricing-card-desc">${esc(plan.description)}</p>
      </header>
      <div class="pricing-price-row">
        <span class="pricing-amount">₹${esc(plan.priceInr)}</span>
        <span class="pricing-period">${esc(plan.periodLabel)}</span>
        ${plan.originalPriceInr > plan.priceInr ? `<span class="pricing-strike">₹${esc(plan.originalPriceInr)}</span>` : ''}
        ${plan.savingsLabel ? `<span class="pricing-save-pill">${esc(plan.savingsLabel)}</span>` : ''}
      </div>
      <p class="pricing-rate-meta">${esc(plan.perMonthText)} · <strong>${esc(plan.dailyCostText)}</strong></p>
      <ul class="pricing-features">
        ${plan.features.map((f) => `<li>${esc(f)}</li>`).join('')}
      </ul>
      <button
        type="button"
        class="button ${plan.popular ? 'button-primary' : 'button-secondary'} pricing-buy-btn"
        data-buy-plan="${esc(plan.code)}"
      >
        Buy / Upgrade Now →
      </button>
    </article>
  `;
}

function renderDemoBreakdownCard() {
  return `
    <section class="pricing-demo-card" id="pricing-demo-panel" hidden>
      <div class="pricing-demo-copy">
        <span class="pricing-badge">NO CARD REQUIRED</span>
        <h3>7-Day Free Full Access Demo</h3>
        <p>Start practicing immediately with zero upfront cost. Experience full exam simulation, exact error reports, and unlimited passages for 7 days.</p>
        <ul class="pricing-features">
          <li>All government &amp; court typing exam presets unlocked</li>
          <li>Unlimited passages &amp; full-length timed mock tests</li>
          <li>Detailed WPM, accuracy &amp; keystroke error breakdown</li>
          <li>After 7 days, keep <strong>1 daily free passage + basic WPM/accuracy</strong> forever</li>
        </ul>
      </div>
      <div class="pricing-demo-cta">
        <a class="button button-primary" href="${ROOT}/register">Start 7-Day Free Demo →</a>
        <p class="pricing-demo-note">Zero auto-charge. Upgrade only when you are ready.</p>
      </div>
    </section>
  `;
}

function renderCompareTable() {
  return `
    <section class="pricing-section" aria-labelledby="compare-heading">
      <div class="pricing-section-head">
        <p class="section-kicker">CLEAR COMPARISON</p>
        <h2 id="compare-heading">Free vs 7-Day Demo vs Paid Plans</h2>
        <p>Even after your 7-day free demo expires, core practice stays open forever.</p>
      </div>
      <div class="pricing-table-wrap">
        <table class="pricing-compare-table">
          <thead>
            <tr>
              <th>Feature</th>
              <th>Free Forever<br><small>After Demo</small></th>
              <th>7-Day Free Demo<br><small>No Card Required</small></th>
              <th class="is-accent">Paid Pass<br><small>Starter / Pro / Annual</small></th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Daily typing passages</td>
              <td>1 free passage / day</td>
              <td>Unlimited for 7 days</td>
              <td class="is-accent">Unlimited every day</td>
            </tr>
            <tr>
              <td>Basic WPM &amp; accuracy</td>
              <td>✓ Included forever</td>
              <td>✓ Included</td>
              <td class="is-accent">✓ Included</td>
            </tr>
            <tr>
              <td>Passages #2+ &amp; full exam library</td>
              <td>Locked after demo</td>
              <td>✓ Unlocked</td>
              <td class="is-accent">✓ Unlocked</td>
            </tr>
            <tr>
              <td>SSC / CHSL / CGL / Court exam presets</td>
              <td>Limited preview</td>
              <td>✓ Full access</td>
              <td class="is-accent">✓ Full access + new drops</td>
            </tr>
            <tr>
              <td>Error highlighting &amp; backspace analytics</td>
              <td>Basic summary</td>
              <td>✓ Full breakdown</td>
              <td class="is-accent">✓ Full history &amp; trends</td>
            </tr>
            <tr>
              <td>Validity stacking on renewal</td>
              <td>—</td>
              <td>Upgrades cleanly</td>
              <td class="is-accent">✓ Adds days to current end date</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderFaq() {
  const items = [
    {
      q: 'Is payment secure on TypingSkillZone?',
      a: 'Yes. All payments are processed securely through Razorpay with server-side signature verification before activating your subscription.',
    },
    {
      q: 'Which payment methods are supported?',
      a: 'You can pay using UPI (Google Pay, PhonePe, Paytm, BHIM), Debit/Credit Cards (Visa, Mastercard, RuPay), and Netbanking via Razorpay Checkout.',
    },
    {
      q: 'How quickly does my plan activate after payment?',
      a: 'Activation is instant. As soon as Razorpay confirms your payment, your account is upgraded and all passages and exam mocks unlock immediately.',
    },
    {
      q: 'What happens after the 7-day free demo expires?',
      a: 'You are never locked out completely or auto-charged. After 7 days, you still keep 1 daily free passage with basic WPM and accuracy forever. Passages #2+ and advanced exam analytics show a simple lock badge until you upgrade.',
    },
    {
      q: 'What if I buy another plan while my current pass is still active?',
      a: 'Validity stacks automatically! Your new plan days are added onto your existing expiry date so you never lose unused days.',
    },
  ];

  return `
    <section class="pricing-section" aria-labelledby="faq-heading">
      <div class="pricing-section-head">
        <p class="section-kicker">FREQUENTLY ASKED QUESTIONS</p>
        <h2 id="faq-heading">Everything you need to know</h2>
      </div>
      <div class="pricing-faq">
        ${items
          .map(
            (item) => `
          <details class="pricing-faq-item">
            <summary>${esc(item.q)}</summary>
            <p>${esc(item.a)}</p>
          </details>
        `
          )
          .join('')}
      </div>
    </section>
  `;
}

export async function renderPricingPage(options = {}) {
  const app = options.container || document.getElementById('app');
  if (!app) return null;

  const token = options.authToken || readStudentToken();
  const isSignedIn = Boolean(token);
  const profile = getStudentProfile();

  const heroCtaHref = isSignedIn ? `${ROOT}/dashboard` : `${ROOT}/register`;
  const heroCtaLabel = isSignedIn ? 'Go to Dashboard →' : 'Start 7-Day Free Demo →';

  let plans = FALLBACK_PLANS;
  let subscription = null;

  app.innerHTML = `
    <main class="container section pricing-page">
      <section class="pricing-hero">
        <span class="pricing-badge">LAUNCH OFFER · LIMITED TIME</span>
        <h1>Unlock Your Selection Speed</h1>
        <p class="pricing-hero-sub">
          Start with a <strong>7-Day Free Full Access Demo (No Card Required)</strong>.
          When your demo ends, you still keep 1 daily free passage and basic WPM/accuracy forever — upgrade anytime to unlock unlimited exam mocks.
        </p>
        <div class="pricing-hero-actions">
          <a class="button button-primary" href="${heroCtaHref}">${heroCtaLabel}</a>
          <a class="button button-secondary" href="#pricing-plans">Compare Plans</a>
        </div>
        <div id="pricing-status-badge" class="trial-banner" hidden></div>
      </section>

      <div id="pricing-feedback" class="notice" role="status" hidden></div>

      <section id="pricing-plans" class="pricing-section" aria-label="Pricing plans">
        <div class="offer-tabs" role="tablist" aria-label="Filter launch offers">
          <button type="button" class="offer-tab is-active" role="tab" aria-selected="true" data-offer-tab="all">All Plans</button>
          <button type="button" class="offer-tab" role="tab" aria-selected="false" data-offer-tab="demo">7-Day Free Demo</button>
          <button type="button" class="offer-tab" role="tab" aria-selected="false" data-offer-tab="pro">Pro · Save 58%</button>
          <button type="button" class="offer-tab" role="tab" aria-selected="false" data-offer-tab="annual">Annual · Save 75%</button>
        </div>

        ${renderDemoBreakdownCard()}

        <div class="pricing-grid" id="pricing-grid">
          ${plans.map((p) => renderPlanCard(p, false)).join('')}
        </div>
      </section>

      ${renderCompareTable()}
      ${renderFaq()}
    </main>
  `;

  // Wire interactive offer tabs
  const tabs = Array.from(app.querySelectorAll('[data-offer-tab]'));
  const grid = app.querySelector('#pricing-grid');
  const demoPanel = app.querySelector('#pricing-demo-panel');

  function applyOfferTab(tabKey) {
    tabs.forEach((btn) => {
      const active = btn.dataset.offerTab === tabKey;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    if (demoPanel) demoPanel.hidden = tabKey !== 'demo';
    if (grid) {
      grid.hidden = tabKey === 'demo';
      if (tabKey !== 'demo') {
        grid.innerHTML = plans
          .map((p) => {
            const matchPro = tabKey === 'pro' && (p.code.includes('pro') || p.popular);
            const matchAnnual = tabKey === 'annual' && p.code.includes('annual');
            return renderPlanCard(p, matchPro || matchAnnual);
          })
          .join('');
      }
    }
  }

  tabs.forEach((btn) => {
    btn.addEventListener('click', () => applyOfferTab(btn.dataset.offerTab || 'all'));
  });

  // Wire Buy / Upgrade buttons with delegation so tab re-renders keep working
  app.addEventListener('click', async (event) => {
    const buyBtn = event.target.closest('[data-buy-plan]');
    if (!buyBtn) return;

    const currentToken = options.authToken || readStudentToken();
    if (!currentToken) {
      location.href = `${ROOT}/login?redirect=${encodeURIComponent('/pricing')}`;
      return;
    }

    const planCode = buyBtn.dataset.buyPlan;
    const plan = plans.find((p) => p.code === planCode);
    if (!plan) return;

    const originalLabel = buyBtn.textContent;
    buyBtn.disabled = true;
    buyBtn.textContent = 'Opening Checkout...';
    setPricingFeedback('');

    await openRazorpayCheckout({
      amount: plan.priceInr,
      currency: 'INR',
      planCode: plan.code,
      authToken: currentToken,
      receipt: `tsz_${plan.code}_${Date.now()}`,
      name: 'TypingSkillZone',
      description: `${plan.name} (${plan.durationDays} days)`,
      prefill: {
        name: profile.name || undefined,
        email: profile.email || undefined,
      },
      onSuccess: () => {
        buyBtn.disabled = false;
        buyBtn.textContent = originalLabel;
        setPricingFeedback(`Payment verified! Your ${plan.name} is now active.`, 'success');
        const badgeEl = document.getElementById('pricing-status-badge');
        if (badgeEl) {
          badgeEl.hidden = false;
          badgeEl.dataset.kind = 'active';
          badgeEl.textContent = `Active: ${plan.name}`;
        }
      },
      onError: (err) => {
        buyBtn.disabled = false;
        buyBtn.textContent = originalLabel;
        setPricingFeedback(err?.message || 'Unable to complete payment. Please try again.', 'error');
      },
      onDismiss: () => {
        buyBtn.disabled = false;
        buyBtn.textContent = originalLabel;
      },
    });
  });

  // Fetch live plans from GET /api/plans (fallback remains active on error)
  try {
    const plansRes = await api('/api/plans', { token: '' });
    const rawList = Array.isArray(plansRes) ? plansRes : plansRes?.plans || [];
    if (rawList.length) {
      plans = rawList.map((item, idx) => normalizePlan(item, idx));
      const activeTab = app.querySelector('.offer-tab.is-active')?.dataset.offerTab || 'all';
      applyOfferTab(activeTab);
    }
  } catch {
    // Keep built-in fallback plans silently
  }

  // If signed in, fetch live subscription/trial status
  if (isSignedIn) {
    try {
      subscription = await api('/api/student/subscription', { token });
      const info = formatSubscriptionBadge(subscription?.subscription || subscription);
      const badgeEl = document.getElementById('pricing-status-badge');
      if (badgeEl && info) {
        badgeEl.hidden = false;
        badgeEl.dataset.kind = info.kind;
        badgeEl.textContent = info.text;
      }
    } catch {
      // Non-blocking status check
    }
  }

  return { plans, subscription };
}

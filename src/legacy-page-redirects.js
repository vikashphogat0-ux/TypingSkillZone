const STATIC_REDIRECTS = Object.freeze({
  '/index.html': '/',
  '/about.html': '/about',
  '/contact.html': '/contact',
  '/privacy.html': '/privacy',
  '/terms.html': '/terms',
  '/resources.html': '/resources',
  '/login.html': '/login',
  '/register.html': '/register',
  '/forgot-password.html': '/forgot-password',
  '/reset-password.html': '/reset-password',
  '/dashboard.html': '/dashboard',
  '/practice.html': '/practice',
  '/passages.html': '/passages',
  '/exams.html': '/exams',
  '/results.html': '/results',
  '/analytics.html': '/analytics',
  '/profile.html': '/profile',
  '/mock-exams.html': '/exams',
  '/pricing.html': '/register',
  '/subscription.html': '/dashboard',
  '/admin.html': '/admin',
  '/admin-students.html': '/admin/students',
  '/admin-institutes.html': '/admin/institutes',
  '/admin-exams.html': '/admin/profiles',
  '/admin-exam-profiles.html': '/admin/profiles',
  '/admin-passages.html': '/admin/passages',
  '/admin-roles.html': '/admin/roles',
  '/admin-content.html': '/admin/passages',
  '/admin-audit-logs.html': '/admin/audit',
  '/admin-diagnostics.html': '/admin/diagnostics'
});

const CANONICAL_REDIRECTS = Object.freeze({
  '/dashboard/practice': '/practice',
  '/dashboard/mock-exams': '/exams',
  '/dashboard/passages': '/passages',
  '/dashboard/results': '/results',
  '/dashboard/analytics': '/analytics',
  '/dashboard/profile': '/profile',
  '/dashboard/subscription': '/dashboard',
  '/library': '/passages',
  '/mock-exams': '/exams',
  '/pricing': '/register',
  '/subscription': '/dashboard',
  '/admin/exams': '/admin/profiles',
  '/admin/exam-profiles': '/admin/profiles',
  '/admin/audit-logs': '/admin/audit',
  '/admin/content': '/admin/passages'
});

const positiveId = value => {
  const raw = String(value ?? '');
  if (!/^\d+$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? String(id) : null;
};

export function registerLegacyPageRedirects(app) {
  for (const [path, target] of Object.entries(STATIC_REDIRECTS)) {
    app.get(path, c => {
      const url = new URL(c.req.url);
      return c.redirect(target + (target === '/' ? '' : url.search), 308);
    });
  }

  for (const [path, target] of Object.entries(CANONICAL_REDIRECTS)) {
    app.get(path, c => {
      const url = new URL(c.req.url);
      return c.redirect(target + (target === '/' ? '' : url.search), 308);
    });
  }

  app.get('/test.html', c => {
    const url = new URL(c.req.url);
    const profileId = positiveId(url.searchParams.get('profileId') || url.searchParams.get('examProfileId'));
    const passageId = positiveId(url.searchParams.get('passageId'));
    if (!profileId || !passageId) return c.redirect('/exams', 308);
    const query = new URLSearchParams();
    const displayMode = url.searchParams.get('displayMode');
    if (displayMode) query.set('displayMode', displayMode);
    return c.redirect('/test/' + profileId + '/' + passageId + (query.size ? '?' + query.toString() : ''), 308);
  });

  app.get('/exam-detail.html', c => {
    const url = new URL(c.req.url);
    const code = String(url.searchParams.get('code') || url.searchParams.get('examCode') || '').trim();
    return c.redirect(code ? '/exams/' + encodeURIComponent(code) : '/exams', 308);
  });

  app.get('/result-detail.html', c => {
    const url = new URL(c.req.url);
    const resultId = positiveId(url.searchParams.get('resultId') || url.searchParams.get('id'));
    return c.redirect(resultId ? '/results/' + resultId : '/results', 308);
  });

  app.get('/test/:profileId/next', c => {
    const profileId = positiveId(c.req.param('profileId'));
    return c.redirect(profileId ? '/passages?profileId=' + profileId : '/passages', 308);
  });

  app.get('/admin/content/:section', c => c.redirect('/admin/passages', 308));
  app.get('/guidelines', c => c.redirect('/resources#guidelines', 308));
  app.get('/keyboard-layouts', c => c.redirect('/resources#keyboard-layouts', 308));
  app.get('/help', c => c.redirect('/resources#faq', 308));
}

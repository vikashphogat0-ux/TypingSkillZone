(() => {
  'use strict';
  const mount = document.getElementById('header-container');
  if (!mount || mount.dataset.ready === 'true') return;
  mount.dataset.ready = 'true';

  mount.innerHTML =
    '<header class="site-header" role="banner">' +
      '<div class="container site-header__inner">' +
        '<a class="site-brand" href="/" aria-label="TypingSkillZone home">' +
          '<span class="site-brand__mark" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none"><rect width="40" height="40" rx="11" fill="currentColor"/><path d="M10 14h20M10 20h15M10 26h10" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg></span>' +
          '<span class="site-brand__name">TypingSkill<span>Zone</span></span>' +
        '</a>' +
        '<button class="site-nav-toggle" type="button" aria-label="Open navigation" aria-expanded="false" aria-controls="site-navigation"><span></span><span></span><span></span></button>' +
        '<nav class="site-navigation" id="site-navigation" aria-label="Main navigation">' +
          '<a href="/">Home</a><a href="/exams">Exams</a><a href="/practice">Practice</a><a href="/passages">Passage library</a><a href="/pricing">Pricing</a><a href="/about">About</a><a href="/contact">Contact</a>' +
          '<div class="site-navigation__mobile-actions">' +
            '<a class="site-nav-login" href="/login" data-guest>Sign in</a>' +
            '<a class="site-button site-button--primary" href="/register" data-guest>Create account</a>' +
            '<a class="site-nav-login" href="/dashboard" data-member hidden>My dashboard</a>' +
            '<a class="site-button site-button--admin" href="/admin" data-admin hidden>Admin</a>' +
          '</div>' +
        '</nav>' +
        '<div class="site-header__actions">' +
          '<a class="site-nav-login" href="/login" data-guest>Sign in</a>' +
          '<a class="site-button site-button--primary" href="/register" data-guest>Create account</a>' +
          '<a class="site-button site-button--primary" href="/dashboard" data-member hidden>My dashboard</a>' +
          '<a class="site-button site-button--admin" href="/admin" data-admin hidden>Admin</a>' +
        '</div>' +
      '</div>' +
    '</header>';

  const toggle = mount.querySelector('.site-nav-toggle');
  const nav = mount.querySelector('.site-navigation');
  const navFocusable = 'a[href],button:not([disabled])';
  const isMenuOpen = () => Boolean(nav?.classList.contains('is-open'));
  const closeMenu = (restoreFocus = true) => {
    const wasOpen = isMenuOpen();
    nav?.classList.remove('is-open');
    toggle?.setAttribute('aria-expanded', 'false');
    toggle?.setAttribute('aria-label', 'Open navigation');
    if (wasOpen && restoreFocus) toggle?.focus();
  };
  const openMenu = () => {
    if (!toggle || !nav) return;
    nav.classList.add('is-open');
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', 'Close navigation');
    [...nav.querySelectorAll(navFocusable)].find(node => node.getClientRects().length)?.focus();
  };
  toggle?.addEventListener('click', () => isMenuOpen() ? closeMenu() : openMenu());
  nav?.querySelectorAll('a').forEach(link => link.addEventListener('click', () => closeMenu(false)));
  document.addEventListener('click', event => {
    if (!isMenuOpen() || nav?.contains(event.target) || toggle?.contains(event.target)) return;
    closeMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && isMenuOpen()) {
      event.preventDefault();
      closeMenu();
      return;
    }
    if (event.key !== 'Tab' || !isMenuOpen() || !nav) return;
    const focusable = [...nav.querySelectorAll(navFocusable)].filter(node => node.getClientRects().length);
    if (!focusable.length) { event.preventDefault(); return; }
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });

  const clearSession = () => {
    ['tsz_authenticated', 'tsz_auth_token', 'tsz_user_name', 'tsz_user_email'].forEach(key => {
      try { localStorage.removeItem(key); } catch {}
    });
  };
  const token = (() => {
    try { return localStorage.getItem('tsz_auth_token'); } catch { return null; }
  })();
  const setVisibility = (selector, visible) => {
    mount.querySelectorAll(selector).forEach(node => { node.hidden = !visible; });
  };
  const applyGuestState = () => {
    setVisibility('[data-guest]', true);
    setVisibility('[data-member]', false);
    setVisibility('[data-admin]', false);
  };
  const notifyAccountState = (authenticated) => {
    mount.dataset.accountAuthenticated = String(Boolean(authenticated));
    document.dispatchEvent(new CustomEvent('tsz-account-state', {
      detail: { authenticated: Boolean(authenticated) }
    }));
  };

  if (!token) {
    applyGuestState();
    notifyAccountState(false);
  } else {
    setVisibility('[data-guest]', false);
    setVisibility('[data-member]', true);
    setVisibility('[data-admin]', false);
    fetch('/api/user/profile', {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      credentials: 'same-origin'
    })
      .then(async response => {
        if (response.status === 401 || response.status === 403) {
          clearSession();
          applyGuestState();
          notifyAccountState(false);
          return null;
        }
        if (!response.ok) return null;
        return response.json();
      })
      .then(data => {
        if (!data) return;
        const adminRoles = ['SUPER_ADMIN', 'ADMIN', 'EXAM_MANAGER', 'PASSAGE_MANAGER', 'RESULT_MANAGER', 'STUDENT_SUPPORT', 'INSTITUTE_MANAGER'];
        if (adminRoles.includes(String(data.user?.role || '').toUpperCase())) setVisibility('[data-admin]', true);
        notifyAccountState(true);
      })
      .catch(() => {
        // A transient network failure must not sign the user out or hide valid session links.
      });
  }
})();

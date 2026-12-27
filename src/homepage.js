(() => {
  'use strict';

  const menuButton = document.querySelector('.home-menu-toggle');
  const navigation = document.getElementById('home-navigation');
  const focusableSelector = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  const isMenuOpen = () => Boolean(navigation?.classList.contains('is-open'));

  const closeMenu = (restoreFocus = true) => {
    const wasOpen = isMenuOpen();
    if (!menuButton || !navigation) return;
    navigation.classList.remove('is-open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Open navigation');
    if (wasOpen && restoreFocus) menuButton.focus();
  };

  const openMenu = () => {
    if (!menuButton || !navigation) return;
    navigation.classList.add('is-open');
    menuButton.setAttribute('aria-expanded', 'true');
    menuButton.setAttribute('aria-label', 'Close navigation');
    [...navigation.querySelectorAll(focusableSelector)].find(node => node.getClientRects().length)?.focus();
  };

  menuButton?.addEventListener('click', () => isMenuOpen() ? closeMenu() : openMenu());
  navigation?.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => closeMenu(false));
  });

  document.addEventListener('click', (event) => {
    if (!isMenuOpen()) return;
    if (navigation.contains(event.target) || menuButton?.contains(event.target)) return;
    closeMenu(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isMenuOpen()) {
      event.preventDefault();
      closeMenu();
      return;
    }
    if (event.key !== 'Tab' || !isMenuOpen() || !navigation) return;
    const focusable = [...navigation.querySelectorAll(focusableSelector)].filter(node => node.getClientRects().length);
    if (!focusable.length) { event.preventDefault(); return; }
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });

  const setAccountNavigation = (authenticated) => {
    document.querySelectorAll('[data-guest]').forEach((element) => {
      element.hidden = authenticated;
    });
    document.querySelectorAll('[data-member]').forEach((element) => {
      element.hidden = !authenticated;
    });

    const primaryCta = document.querySelector('[data-home-primary-cta]');
    if (primaryCta) {
      const arrow = primaryCta.querySelector('svg');
      primaryCta.href = authenticated ? '/exams' : '/register';
      primaryCta.replaceChildren(
        document.createTextNode(authenticated ? 'Choose your examination ' : 'Start timed practice '),
        ...(arrow ? [arrow] : [])
      );
    }
  };

  const clearExpiredSession = () => {
    ['tsz_authenticated', 'tsz_auth_token', 'tsz_user_name', 'tsz_user_email'].forEach((key) => {
      try { localStorage.removeItem(key); } catch {}
    });
  };

  const authToken = (() => {
    try { return localStorage.getItem('tsz_auth_token'); } catch { return null; }
  })();

  setAccountNavigation(Boolean(authToken));

  if (authToken) {
    fetch('/api/user/profile', {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Authorization: 'Bearer ' + authToken, Accept: 'application/json' }
    }).then(async (response) => {
      if (response.status === 401 || response.status === 403) {
        clearExpiredSession();
        setAccountNavigation(false);
        return;
      }
      if (response.ok) {
        await response.json().catch(() => ({}));
        setAccountNavigation(true);
      }
      // Preserve token-based member navigation during transient server failures.
    }).catch(() => {
      // Network failures must not sign a user out; protected destinations revalidate.
    });
  }

  const year = document.getElementById('home-year');
  if (year) year.textContent = String(new Date().getFullYear());
})();

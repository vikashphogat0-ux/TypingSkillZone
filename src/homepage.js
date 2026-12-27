(() => {
  'use strict';

  const menuButton = document.querySelector('.home-menu-toggle');
  const navigation = document.getElementById('home-navigation');

  const closeMenu = () => {
    if (!menuButton || !navigation) return;
    navigation.classList.remove('is-open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Open navigation');
  };

  const toggleMenu = () => {
    if (!menuButton || !navigation) return;
    const isOpen = navigation.classList.toggle('is-open');
    menuButton.setAttribute('aria-expanded', String(isOpen));
    menuButton.setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation');
  };

  menuButton?.addEventListener('click', toggleMenu);
  navigation?.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', closeMenu);
  });

  document.addEventListener('click', (event) => {
    if (!navigation?.classList.contains('is-open')) return;
    if (navigation.contains(event.target) || menuButton?.contains(event.target)) return;
    closeMenu();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenu();
  });

  const setAccountNavigation = ({ authenticated, admin = false }) => {
    document.querySelectorAll('[data-guest]').forEach((element) => {
      element.hidden = authenticated;
    });
    document.querySelectorAll('[data-member]').forEach((element) => {
      element.hidden = !authenticated;
    });
    document.querySelectorAll('[data-admin]').forEach((element) => {
      element.hidden = !authenticated || !admin;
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

  setAccountNavigation({ authenticated: Boolean(authToken) });

  if (authToken) {
    fetch('/api/user/profile', {
      headers: { Authorization: 'Bearer ' + authToken, Accept: 'application/json' },
      credentials: 'same-origin'
    })
      .then(async (response) => {
        if (response.status === 401 || response.status === 403) {
          clearExpiredSession();
          setAccountNavigation({ authenticated: false });
          return null;
        }
        if (!response.ok) return null;
        const payload = await response.json().catch(() => ({}));
        const role = String(payload.user?.role || '').toUpperCase();
        const adminRoles = [
          'SUPER_ADMIN', 'ADMIN', 'EXAM_MANAGER', 'PASSAGE_MANAGER',
          'RESULT_MANAGER', 'STUDENT_SUPPORT', 'INSTITUTE_MANAGER'
        ];
        setAccountNavigation({ authenticated: true, admin: adminRoles.includes(role) });
        return payload;
      })
      .catch(() => {
        // Keep the token-based member navigation during transient network failures.
        // The protected destination will perform its own authoritative session check.
      });
  }

  const year = document.getElementById('home-year');
  if (year) year.textContent = String(new Date().getFullYear());
})();

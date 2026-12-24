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

  const session = (() => {
    try {
      if (localStorage.getItem('tsz_authenticated') !== 'true') return null;
      const token = localStorage.getItem('tsz_auth_token');
      return token ? { token } : null;
    } catch {
      return null;
    }
  })();

  const setVisibility = (selector, visible) => {
    document.querySelectorAll(selector).forEach((element) => {
      element.hidden = !visible;
    });
  };

  setVisibility('[data-guest]', !session);
  setVisibility('[data-member]', Boolean(session));
  setVisibility('[data-admin]', false);

  // A locally stored role is never trusted. The server validates the live
  // session and current database role before the admin entry point is shown.
  if (session) {
    fetch('/api/admin/me', {
      headers: { Authorization: 'Bearer ' + session.token, Accept: 'application/json' },
      cache: 'no-store'
    }).then(async (response) => {
      if (!response.ok) return null;
      const data = await response.json();
      return data?.success && data?.user ? data.user : null;
    }).then((user) => {
      if (!user) return;
      setVisibility('[data-admin]', true);
      setVisibility('[data-member]', false);
      document.querySelectorAll('[data-admin-name]').forEach((element) => {
        element.textContent = user.name || 'Administrator';
      });
    }).catch(() => {
      // Keep ordinary member navigation available; admin APIs remain protected.
    });
  }

  const year = document.getElementById('home-year');
  if (year) year.textContent = String(new Date().getFullYear());
})();

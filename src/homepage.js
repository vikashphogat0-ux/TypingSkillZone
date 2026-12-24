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

  const isUserAuthenticated = (() => {
    try {
      return localStorage.getItem('tsz_authenticated') === 'true' &&
        Boolean(localStorage.getItem('tsz_auth_token'));
    } catch {
      return false;
    }
  })();

  document.querySelectorAll('[data-guest]').forEach((element) => {
    element.hidden = isUserAuthenticated;
  });
  document.querySelectorAll('[data-member]').forEach((element) => {
    element.hidden = !isUserAuthenticated;
  });

  const year = document.getElementById('home-year');
  if (year) year.textContent = String(new Date().getFullYear());
})();

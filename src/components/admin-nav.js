(() => {
  'use strict';
  const path = window.location.pathname.replace(/\/$/, '') || '/admin';
  const links = document.querySelectorAll('.admin-sidebar-nav .nav-link');
  links.forEach(link => {
    const href = link.getAttribute('href');
    const active = Boolean(href) && (href === path || (href !== '/admin' && path.startsWith(href + '/')));
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  const sidebar = document.getElementById('admin-sidebar');
  const overlay = document.getElementById('admin-sidebar-overlay');
  const openButton = document.getElementById('admin-mobile-menu-btn');
  const focusableSelector = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  const isSidebarOpen = () => Boolean(sidebar?.classList.contains('open'));
  const syncSidebarAccessibility = () => {
    if (!sidebar) return;
    if (window.matchMedia?.('(max-width:850px)').matches) {
      const hidden = !isSidebarOpen();
      sidebar.inert = hidden;
      sidebar.setAttribute('aria-hidden', String(hidden));
    } else {
      sidebar.inert = false;
      sidebar.setAttribute('aria-hidden', 'false');
    }
  };
  const closeSidebar = (restoreFocus = true) => {
    const wasOpen = isSidebarOpen();
    sidebar?.classList.remove('open');
    overlay?.classList.remove('open');
    openButton?.setAttribute('aria-expanded', 'false');
    openButton?.setAttribute('aria-label', 'Open menu');
    document.body.style.overflow = '';
    syncSidebarAccessibility();
    if (wasOpen && restoreFocus) openButton?.focus();
  };
  const openSidebar = () => {
    if (!sidebar) return;
    sidebar.classList.add('open');
    overlay?.classList.add('open');
    syncSidebarAccessibility();
    openButton?.setAttribute('aria-expanded', 'true');
    openButton?.setAttribute('aria-label', 'Close menu');
    document.body.style.overflow = 'hidden';
    sidebar.querySelector(focusableSelector)?.focus();
  };
  openButton?.setAttribute('aria-controls', 'admin-sidebar');
  syncSidebarAccessibility();
  const handleSidebarResize = () => {
    if (!window.matchMedia?.('(max-width:850px)').matches && isSidebarOpen()) closeSidebar(false);
    else syncSidebarAccessibility();
  };
  window.addEventListener('resize', handleSidebarResize, { passive: true });
  openButton?.addEventListener('click', () => isSidebarOpen() ? closeSidebar() : openSidebar());
  overlay?.addEventListener('click', () => closeSidebar());
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && isSidebarOpen()) {
      event.preventDefault();
      closeSidebar();
      return;
    }
    if (event.key !== 'Tab' || !isSidebarOpen() || !sidebar) return;
    const focusable = [...sidebar.querySelectorAll(focusableSelector)].filter(node => node.getClientRects().length);
    if (!focusable.length) { event.preventDefault(); return; }
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  sidebar?.querySelectorAll('.admin-sidebar-nav a').forEach(link => {
    link.addEventListener('click', () => closeSidebar(false));
  });

  const sidebarToggle = document.getElementById('admin-sidebar-toggle');
  sidebarToggle?.setAttribute('aria-expanded', 'true');
  sidebarToggle?.addEventListener('click', () => {
    const collapsed = sidebar?.classList.toggle('collapsed');
    sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
    sidebarToggle.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
  });
  document.getElementById('admin-logout')?.addEventListener('click', async () => {
    const token = (() => { try { return localStorage.getItem('tsz_admin_auth_token'); } catch { return null; } })();
    try {
      if (token) await fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } });
    } catch {}
    ['tsz_admin_authenticated', 'tsz_admin_auth_token', 'tsz_admin_user_name', 'tsz_admin_user_email'].forEach(key => {
      try { localStorage.removeItem(key); } catch {}
    });
    window.location.assign('/admin/login');
  });
})();

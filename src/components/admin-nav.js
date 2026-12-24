(() => {
  'use strict';
  const path = window.location.pathname.replace(/\/$/, '') || '/admin';
  const links = document.querySelectorAll('.admin-sidebar-nav .nav-link');
  links.forEach(link => {
    const href = link.getAttribute('href');
    const active = href === path || (href !== '/admin' && path.startsWith(href + '/'));
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  const sidebar = document.getElementById('admin-sidebar');
  const overlay = document.getElementById('admin-sidebar-overlay');
  const openButton = document.getElementById('admin-mobile-menu-btn');
  const closeSidebar = () => {
    sidebar?.classList.remove('open');
    overlay?.classList.remove('open');
    openButton?.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  };
  openButton?.addEventListener('click', () => {
    sidebar?.classList.add('open');
    overlay?.classList.add('open');
    openButton.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  });
  overlay?.addEventListener('click', closeSidebar);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeSidebar();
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

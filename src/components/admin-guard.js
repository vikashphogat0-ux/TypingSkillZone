(() => {
  'use strict';
  const token = (() => {
    try { return localStorage.getItem('tsz_auth_token'); } catch { return null; }
  })();
  const loginUrl = '/login?redirect=' + encodeURIComponent(location.pathname + location.search);
  const clearSession = () => {
    ['tsz_authenticated', 'tsz_auth_token', 'tsz_user_name', 'tsz_user_email'].forEach(key => {
      try { localStorage.removeItem(key); } catch {}
    });
  };
  if (!token) {
    location.replace(loginUrl);
    return;
  }
  fetch('/api/admin/me', { headers: { Authorization: 'Bearer ' + token } })
    .then(response => {
      if (!response.ok) throw new Error('Administrator access required');
      return response.json();
    })
    .then(({ user }) => {
      if (!user || user.role !== 'ADMIN') throw new Error('Administrator access required');
      document.body.dataset.adminVerified = 'true';
      const name = document.getElementById('admin-name');
      const avatar = document.getElementById('admin-avatar');
      if (name) name.textContent = user.name || 'Administrator';
      if (avatar) avatar.textContent = (user.name || 'A').charAt(0).toUpperCase();
    })
    .catch(() => {
      clearSession();
      location.replace('/login?redirect=' + encodeURIComponent('/admin'));
    });
})();

(() => {
  'use strict';
  const token = (() => {
    try { return localStorage.getItem('tsz_admin_auth_token'); } catch { return null; }
  })();
  const requestedPath = location.pathname + location.search;
  const loginUrl = '/admin/login?redirect=' + encodeURIComponent(requestedPath);
  const clearSession = () => {
    ['tsz_admin_authenticated', 'tsz_admin_auth_token', 'tsz_admin_user_name', 'tsz_admin_user_email'].forEach(key => {
      try { localStorage.removeItem(key); } catch {}
    });
  };
  if (!token) {
    location.replace(loginUrl);
    return;
  }
  fetch('/api/admin/me', {
    cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }
  }).then(async response => {
    if (response.status === 401) {
      clearSession();
      throw new Error('Your session has expired. Please sign in again.');
    }
    if (response.status === 403) {
      clearSession();
      throw new Error('This account no longer has administrator access.');
    }
    if (!response.ok) throw new Error('Unable to verify administrator access.');
    return response.json();
  }).then(({ user }) => {
    const allowedRoles = ['SUPER_ADMIN', 'ADMIN', 'EXAM_MANAGER', 'PASSAGE_MANAGER', 'RESULT_MANAGER', 'STUDENT_SUPPORT', 'INSTITUTE_MANAGER'];
    if (!user || !allowedRoles.includes(user.role)) {
      clearSession();
      throw new Error('Administrator access required.');
    }
    document.body.dataset.adminVerified = 'true';
    const name = document.getElementById('admin-name');
    const avatar = document.getElementById('admin-avatar');
    if (name) name.textContent = user.name || 'Administrator';
    if (avatar) avatar.textContent = (user.name || 'A').charAt(0).toUpperCase();
  }).catch(() => {
    clearSession();
    location.replace(loginUrl);
  });
})();

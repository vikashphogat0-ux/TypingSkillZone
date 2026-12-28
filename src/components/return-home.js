(() => {
  'use strict';
  if (document.getElementById('tsz-return-home')) return;
  const style = document.createElement('style');
  style.textContent = `
    #tsz-return-home {
      position: fixed; left: max(16px, env(safe-area-inset-left));
      bottom: max(16px, env(safe-area-inset-bottom)); z-index: 80;
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      min-height: 42px; padding: 0 15px; border: 1px solid #31558A;
      border-radius: 999px; background: #101C35; color: #FFFFFF;
      box-shadow: 0 5px 18px rgba(16,28,53,.24);
      font: 600 13px/1 "IBM Plex Sans", Arial, sans-serif;
      text-decoration: none; transition: background .15s ease, transform .15s ease;
    }
    #tsz-return-home:hover { background: #1C3765; color: #FFFFFF; text-decoration: none; transform: translateY(-1px); }
    #tsz-return-home:focus-visible { outline: 3px solid #1769FF; outline-offset: 3px; }
    #tsz-return-home svg { width: 17px; height: 17px; flex: 0 0 auto; }
    @media (max-width: 480px) { #tsz-return-home { min-height: 40px; padding: 0 12px; font-size: 12px; } }
    #tsz-return-home.tsz-test-home { position: static; min-height: 36px; padding: 0 11px; box-shadow: none; flex: 0 0 auto; }
    #tsz-return-home.tsz-workspace-home { left: auto; right: max(16px, env(safe-area-inset-right)); }
    @media (prefers-reduced-motion: reduce) { #tsz-return-home { transition: none; } }
  `;
  const link = document.createElement('a');
  link.id = 'tsz-return-home';
  link.href = '/';
  link.setAttribute('aria-label', 'Return to TypingSkillZone home page');
  link.title = 'Return to Home';
  link.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7"/><path d="M5 9v11h14V9"/><path d="M9 20v-6h6v6"/></svg><span>Home</span>';
  document.head.append(style);
  if (document.querySelector('.student-layout, .dashboard-layout, .admin-layout')) link.classList.add('tsz-workspace-home');
  const testHeader = document.querySelector('.test-header-left');
  if (testHeader) {
    link.classList.add('tsz-test-home');
    testHeader.insertBefore(link, testHeader.firstChild);
    link.addEventListener('click', event => {
      event.preventDefault();
      window.dispatchEvent(new CustomEvent('tsz:return-home'));
    });
  } else {
    document.body.append(link);
  }
})();
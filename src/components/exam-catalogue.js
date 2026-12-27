(() => {
  'use strict';

  const grid = document.getElementById('exam-grid');
  const search = document.getElementById('exam-search');
  const languageFilters = document.getElementById('language-filters');
  const count = document.getElementById('exams-count');
  const empty = document.getElementById('exams-empty');
  const emptyTitle = document.getElementById('exams-empty-title');
  const emptyMessage = document.getElementById('exams-empty-message');
  const resetButton = document.getElementById('reset-exam-filters');

  if (!grid || !search || !languageFilters || !count || !empty) return;

  let profiles = [];
  let activeLanguage = 'all';
  let searchTerm = '';

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);

  const normalize = (value) => String(value ?? '').trim().toLocaleLowerCase();

  const languageLabel = (value) => {
    const cleaned = String(value ?? '').trim();
    if (!cleaned) return '';
    return cleaned.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  };

  function createLanguageFilters() {
    const languages = [...new Set(
      profiles.map((profile) => languageLabel(profile.language)).filter(Boolean)
    )].sort((a, b) => a.localeCompare(b));

    languageFilters.innerHTML = '';
    const options = [{ value: 'all', label: 'All' }, ...languages.map((language) => ({
      value: normalize(language),
      label: language
    }))];

    options.forEach((option) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'language-filter' + (option.value === 'all' ? ' is-active' : '');
      button.dataset.language = option.value;
      button.setAttribute('aria-pressed', option.value === 'all' ? 'true' : 'false');
      button.textContent = option.label;
      button.addEventListener('click', () => {
        activeLanguage = option.value;
        languageFilters.querySelectorAll('.language-filter').forEach((item) => {
          const selected = item.dataset.language === activeLanguage;
          item.classList.toggle('is-active', selected);
          item.setAttribute('aria-pressed', selected ? 'true' : 'false');
        });
        renderProfiles();
      });
      languageFilters.appendChild(button);
    });
  }

  function renderProfile(profile) {
    const code = String(profile.code);
    const name = String(profile.name || code);
    const language = languageLabel(profile.language);
    const href = '/exams/' + encodeURIComponent(code);

    return '<a class="exam-tile" role="listitem" href="' + href + '" aria-label="Open ' + escapeHtml(name) + ' profile">' +
      '<span class="exam-tile__icon" aria-hidden="true">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
          '<rect x="3" y="4" width="18" height="16" rx="3"/>' +
          '<path d="M7 8h2m3 0h2m3 0h.01M7 12h2m3 0h2m3 0h.01M8 16h8"/>' +
        '</svg>' +
      '</span>' +
      '<span class="exam-tile__name">' + escapeHtml(name) + '</span>' +
      (language ? '<span class="exam-tile__language">' + escapeHtml(language) + '</span>' : '') +
    '</a>';
  }

  function renderProfiles() {
    const term = normalize(searchTerm);
    const visible = profiles.filter((profile) => {
      const code = normalize(profile.code);
      const name = normalize(profile.name || profile.code);
      const language = normalize(profile.language);
      const matchesSearch = !term || name.includes(term) || code.includes(term) || language.includes(term);
      const matchesLanguage = activeLanguage === 'all' || language === activeLanguage;
      return matchesSearch && matchesLanguage;
    });

    count.textContent = visible.length === profiles.length
      ? profiles.length + (profiles.length === 1 ? ' active profile' : ' active profiles')
      : visible.length + ' of ' + profiles.length + ' profiles';

    if (visible.length) {
      grid.innerHTML = visible.map(renderProfile).join('');
      grid.hidden = false;
      empty.hidden = true;
      return;
    }

    grid.innerHTML = '';
    grid.hidden = true;
    empty.hidden = false;
    emptyTitle.textContent = profiles.length ? 'No matching examinations' : 'No active examinations';
    emptyMessage.textContent = profiles.length
      ? 'Try another search or select a different language.'
      : 'No examination profiles are currently active in the database.';
    resetButton.hidden = profiles.length === 0;
  }

  search.addEventListener('input', () => {
    searchTerm = search.value;
    renderProfiles();
  });

  resetButton.addEventListener('click', () => {
    search.value = '';
    searchTerm = '';
    activeLanguage = 'all';
    const allButton = languageFilters.querySelector('[data-language="all"]');
    languageFilters.querySelectorAll('.language-filter').forEach((item) => {
      const selected = item === allButton;
      item.classList.toggle('is-active', selected);
      item.setAttribute('aria-pressed', selected ? 'true' : 'false');
    });
    renderProfiles();
    search.focus();
  });

  async function loadProfiles() {
    try {
      const response = await fetch('/api/exams', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'same-origin'
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Examination profiles could not be loaded.');

      profiles = (Array.isArray(payload.exams) ? payload.exams : [])
        .filter((profile) => profile && profile.code)
        .map((profile) => ({
          code: String(profile.code),
          name: String(profile.name || profile.code),
          language: String(profile.language || '')
        }));

      // Keep the database/API display_order; do not introduce a second client-side ordering.
      createLanguageFilters();
      grid.setAttribute('aria-busy', 'false');
      grid.innerHTML = '';
      renderProfiles();
    } catch (error) {
      console.error('Examination catalogue request failed:', error);
      count.textContent = 'Profiles unavailable';
      grid.setAttribute('aria-busy', 'false');
      grid.innerHTML = '';
      grid.hidden = true;
      empty.hidden = false;
      emptyTitle.textContent = 'Examinations unavailable';
      emptyMessage.textContent = 'We could not load the active examination profiles. Please refresh the page and try again.';
      resetButton.hidden = true;
    }
  }

  loadProfiles();
})();

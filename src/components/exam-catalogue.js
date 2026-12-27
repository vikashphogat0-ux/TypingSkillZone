(() => {
  'use strict';
  const order = ['ssc', 'capf', 'railway', 'delhi-police', 'up-police', 'court', 'aiims', 'other'];
  const cats = {
    ssc: ['SSC', 'Staff Selection Commission', 'ssc.webp', 'CHSL and CGL typing and data-entry profiles.'],
    capf: ['CAPF', 'Central Armed Police Forces', 'bsf.svg', 'Force-wise HCM profiles and the joint CAPF HCM profile.'],
    railway: ['Railway', 'Railway Recruitment Board', 'railways.png', 'Graduate and undergraduate RRB NTPC CBTST profiles.'],
    'delhi-police': ['Delhi Police', 'Delhi Police', 'delhi-police.png', 'Head Constable (Ministerial) English and Hindi profiles.'],
    'up-police': ['UP Police', 'Uttar Pradesh Police', 'up-police.png', 'Computer Operator, SI Confidential, ASI Clerk and ASI Accountant profiles.'],
    court: ['High Court', 'Allahabad High Court', 'allahabad-high-court.jpg', 'RO/ARO, Computer Assistant, Group C and Stenographer profiles.'],
    aiims: ['AIIMS CRE', 'All India Institute of Medical Sciences', 'aiims-new-delhi.png', 'LDC, UDC, JAA, SAA and DEO typing profiles.'],
    other: ['Other', 'Other Active Examinations', 'typingskillzone.webp', 'Additional active profiles awaiting a dedicated exam-family identity.']
  };
  const base = '/icons/exam-logos/';
  const asset = file => base + String(file).replace(/\.(svg|png|jpe?g)$/i, '.webp');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const category = p => {
    const c = String(p.code || '').toUpperCase();
    if (c.startsWith('SSC_')) return 'ssc';
    if (c.startsWith('CAPF_')) return 'capf';
    if (c.startsWith('RRB_')) return 'railway';
    if (c.startsWith('DELHI_POLICE_')) return 'delhi-police';
    if (c.startsWith('UP_POLICE_')) return 'up-police';
    if (c.startsWith('AHC_')) return 'court';
    if (c.startsWith('AIIMS_')) return 'aiims';
    return 'other';
  };
  const forceLogo = c => c.includes('_BSF_') ? 'bsf.svg' : c.includes('_CRPF_') ? 'crpf.svg' : c.includes('_ITBP_') ? 'itbp.svg' : c.includes('_CISF_') ? 'cisf.svg' : c.includes('_SSB_') ? 'ssb.svg' : c.includes('_AR_') ? 'assam-rifles.svg' : 'bsf.svg';
  const multi = (files, cls, label = '') => '<span class="' + cls + '"' + (label ? ' role="img" aria-label="' + esc(label) + '"' : '') + '>' + files.map(f => '<img src="' + asset(f) + '" alt="" loading="lazy" decoding="async">').join('') + '</span>';
  const categoryLogo = k => k === 'capf'
    ? multi(['bsf.svg','crpf.svg','cisf.svg','itbp.svg','ssb.svg','assam-rifles.svg'], 'exam-category__logo exam-category__logo--multi')
    : '<span class="exam-category__logo"><img src="' + asset(cats[k][2]) + '" alt="" loading="lazy" decoding="async"></span>';
  const profileLogo = (p, k) => {
    const c = String(p.code || '').toUpperCase();
    if (k === 'capf' && c.startsWith('CAPF_JOINT_')) return multi(['bsf.svg','crpf.svg','cisf.svg','itbp.svg','ssb.svg','assam-rifles.svg'], 'exam-tile__icon exam-tile__icon--multi', 'Combined CAPF force emblems');
    const file = k === 'capf' ? forceLogo(c) : cats[k][2];
    const identity = k === 'capf' ? (c.includes('_BSF_') ? 'Border Security Force' : c.includes('_CRPF_') ? 'Central Reserve Police Force' : c.includes('_ITBP_') ? 'Indo-Tibetan Border Police' : c.includes('_CISF_') ? 'Central Industrial Security Force' : c.includes('_SSB_') ? 'Sashastra Seema Bal' : 'Assam Rifles') : k === 'other' ? 'TypingSkillZone' : cats[k][1];
    return '<span class="exam-tile__icon"><img src="' + asset(file) + '" alt="' + esc(identity + ' emblem') + '" loading="lazy" decoding="async"></span>';
  };
  const profileCard = (p, k) => {
    const code = String(p.code), name = String(p.name || code), lang = String(p.language || '');
    const d = Number(p.duration_minutes), w = Number(p.passing_wpm), facts = [];
    if (d > 0 && Number.isFinite(d)) facts.push(d + ' min');
    if (w > 0 && Number.isFinite(w)) facts.push(w + ' WPM target');
    return '<a class="exam-tile exam-profile-card" role="listitem" href="/exams/' + encodeURIComponent(code) + '" aria-label="Open ' + esc(name) + ' profile">' +
      profileLogo(p, k) + '<span class="exam-profile-card__content"><span class="exam-profile-card__issuer">' + esc(cats[k][0]) + ' EXAM PROFILE</span>' +
      '<strong class="exam-tile__name">' + esc(name) + '</strong>' + (lang ? '<span class="exam-tile__language">' + esc(lang) + '</span>' : '') +
      (facts.length ? '<span class="exam-profile-card__facts">' + facts.map(x => '<span>' + x + '</span>').join('') + '</span>' : '') +
      '</span><span class="exam-profile-card__arrow" aria-hidden="true">&rarr;</span></a>';
  };
  const grid = document.getElementById('exam-grid'), home = document.getElementById('home-exam-categories'), target = grid || home;
  if (!target) return;
  const search = document.getElementById('exam-search'), langs = document.getElementById('language-filters');
  const filters = document.getElementById('category-filters'), count = document.getElementById('exams-count');
  const empty = document.getElementById('exams-empty'), emptyTitle = document.getElementById('exams-empty-title');
  const emptyMessage = document.getElementById('exams-empty-message'), reset = document.getElementById('reset-exam-filters');
  let profiles = [], language = 'all', selected = new URLSearchParams(location.search).get('category') || 'all', term = '';
  const expanded = new Set();
  const norm = v => String(v ?? '').trim().toLowerCase();
  const setActive = (selector, key, value) => document.querySelectorAll(selector).forEach(b => {
    const active = b.dataset[key] === value;
    b.classList.toggle('is-active', active); b.setAttribute('aria-pressed', String(active));
  });
  function render() {
    expanded.clear();
    const q = norm(term), shown = profiles.filter(p => {
      const k = category(p), n = norm(p.name || p.code), c = norm(p.code), l = norm(p.language), cl = norm(cats[k]?.[0]);
      return (!q || n.includes(q) || c.includes(q) || l.includes(q) || cl.includes(q)) &&
        (language === 'all' || l === language) && (selected === 'all' || k === selected);
    });
    const groups = new Map(order.map(k => [k, []]));
    shown.forEach(p => groups.get(category(p))?.push(p));
    target.innerHTML = order.filter(k => groups.get(k).length).map(k =>
      '<section class="exam-category' + (expanded.has(k) ? ' is-expanded' : '') + '" role="listitem" data-category="' + k + '" id="category-' + k + '">' +
      '<button class="exam-category__toggle" type="button" aria-expanded="' + String(expanded.has(k)) + '" aria-controls="profiles-' + k + '" aria-label="' + esc(cats[k][0]) + ', ' + groups.get(k).length + ' exam profiles, ' + (expanded.has(k) ? 'collapse' : 'expand') + '">' +
      '<span class="exam-category__identity">' + categoryLogo(k) + '<span class="exam-category__name"><strong>' + esc(cats[k][0]) + '</strong></span></span>' +
      '<span class="exam-category__trailing"><span class="exam-category__count">' + groups.get(k).length + ' exams</span><span class="exam-category__chevron" aria-hidden="true"></span></span></button>' +
      '<div class="exam-category__profiles" id="profiles-' + k + '" role="list" ' + (expanded.has(k) ? '' : 'hidden') + '>' + groups.get(k).map(p => profileCard(p, k)).join('') + '</div></section>'
    ).join('');
    target.hidden = !shown.length;
    if (count) count.textContent = shown.length === profiles.length ? profiles.length + ' active profiles' : shown.length + ' of ' + profiles.length + ' profiles';
    if (empty) {
      empty.hidden = !!shown.length;
      if (!shown.length) {
        emptyTitle.textContent = profiles.length ? 'No matching examinations' : 'No active examinations';
        emptyMessage.textContent = profiles.length ? 'Try another search or select a different category or language.' : 'No examination profiles are currently active in the database.';
        if (reset) reset.hidden = !profiles.length;
      }
    }
    if (grid) grid.setAttribute('aria-busy', 'false');
  }
  target.addEventListener('click', event => {
    const button = event.target.closest('.exam-category__toggle');
    if (!button || !target.contains(button)) return;
    const section = button.closest('.exam-category');
    const key = section?.dataset.category;
    if (!key) return;
    const panel = section.querySelector('.exam-category__profiles');
    const opening = button.getAttribute('aria-expanded') !== 'true';
    expanded.clear();
    if (opening) expanded.add(key);
    target.querySelectorAll('.exam-category').forEach(item => {
      const itemKey = item.dataset.category;
      const isOpen = opening && itemKey === key;
      const toggle = item.querySelector('.exam-category__toggle');
      const content = item.querySelector('.exam-category__profiles');
      toggle.setAttribute('aria-expanded', String(isOpen));
      toggle.setAttribute('aria-label', cats[itemKey][0] + ', ' + content.querySelectorAll('.exam-profile-card').length + ' exam profiles, ' + (isOpen ? 'collapse' : 'expand'));
      content.hidden = !isOpen;
      item.classList.toggle('is-expanded', isOpen);
    });
  });
  function makeFilters() {
    if (langs) {
      const values = [...new Set(profiles.map(p => String(p.language || '').trim()).filter(Boolean))].sort();
      langs.replaceChildren();
      [{value:'all',label:'All languages'}, ...values.map(v => ({value:norm(v),label:v}))].forEach(o => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'language-filter';
        b.dataset.language = o.value; b.textContent = o.label;
        b.addEventListener('click', () => { language = o.value; setActive('.language-filter','language',language); render(); });
        langs.appendChild(b);
      });
      setActive('.language-filter','language',language);
    }
    if (filters) {
      const values = order.filter(k => profiles.some(p => category(p) === k));
      if (selected !== 'all' && !values.includes(selected)) selected = 'all';
      filters.replaceChildren();
      [{value:'all',label:'All categories'}, ...values.map(k => ({value:k,label:cats[k][0]}))].forEach(o => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'category-filter';
        b.dataset.category = o.value; b.textContent = o.label;
        b.addEventListener('click', () => { selected = o.value; setActive('.category-filter','category',selected); render(); });
        filters.appendChild(b);
      });
      setActive('.category-filter','category',selected);
    }
  }
  if (search) search.addEventListener('input', () => { term = search.value; render(); });
  if (reset) reset.addEventListener('click', () => {
    search.value = ''; term = ''; language = 'all'; selected = 'all';
    setActive('.language-filter','language',language); setActive('.category-filter','category',selected); render(); search.focus();
  });
  (async () => {
    try {
      const response = await fetch('/api/exams', {headers:{Accept:'application/json'},credentials:'same-origin'});
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw Error(payload.error || 'Profiles unavailable');
      profiles = (Array.isArray(payload.exams) ? payload.exams : []).filter(p => p && p.code && category(p))
        // Keep the database/API display_order; category grouping preserves that order within each section.
        .map((profile) => ({code:String(profile.code),name:String(profile.name || profile.code),language:String(profile.language || ''),duration_minutes:profile.duration_minutes,passing_wpm:profile.passing_wpm}));
      makeFilters(); render();
    } catch (error) {
      console.error('Exam catalogue load failed:', error);
      if (count) count.textContent = 'Profiles unavailable';
      if (grid) { grid.hidden = true; grid.setAttribute('aria-busy','false'); }
      if (empty) {
        empty.hidden = false; emptyTitle.textContent = 'Examinations unavailable';
        emptyMessage.textContent = 'We could not load active profiles. Refresh and try again.';
        if (reset) reset.hidden = true;
      }
    }
  })();
})();
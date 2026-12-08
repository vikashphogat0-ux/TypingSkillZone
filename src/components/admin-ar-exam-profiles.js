(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const token = (() => { try { return localStorage.getItem('tsz_auth_token'); } catch { return null; } })();
  let profiles = [], groups = [], templates = [], examinations = [], selected = null, nativeProfiles = [], selectedNative = null;
  const api = async (url, options = {}) => {
    const response = await fetch(url, { ...options, headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { const error = new Error(data.error || 'Request failed.'); error.blockers = data.blockers || []; throw error; }
    return data;
  };
  const setMessage = (value, success = false) => { $('#ar-admin-message').textContent = value; $('#ar-admin-message').classList.toggle('success', success); };
  const pretty = value => JSON.stringify(value || {}, null, 2);
  function renderList() {
    const query = String($('#ar-admin-search').value || '').toLowerCase().trim();
    const group = $('#ar-admin-group').value;
    const status = $('#ar-admin-status').value;
    const list = profiles.filter(profile => (group === 'all' || (profile.groups || []).some(item => item.slug === group)) && (status === 'all' || profile.verification_status === status) && (!query || [profile.title, profile.source_profile_slug, profile.language].some(value => String(value || '').toLowerCase().includes(query))));
    $('#ar-admin-count').textContent = list.length + ' of ' + profiles.length + ' examination profiles';
    const body = $('#ar-admin-table'); body.replaceChildren();
    if (!list.length) { const row = document.createElement('tr'), cell = document.createElement('td'); cell.colSpan = 5; cell.className = 'empty-row'; cell.textContent = 'No examination profiles match these filters.'; row.append(cell); body.append(row); return; }
    list.forEach(profile => {
      const row = document.createElement('tr');
      const name = document.createElement('td'), title = document.createElement('strong'), slug = document.createElement('small');
      title.textContent = profile.title; slug.textContent = profile.source_profile_slug; name.append(title, slug);
      const language = document.createElement('td'); language.textContent = profile.language || 'Not stated';
      const groupCell = document.createElement('td'); groupCell.textContent = (profile.groups || []).map(item => item.name).join(', ') || '—';
      const statusCell = document.createElement('td'); statusCell.textContent = profile.verification_status;
      const action = document.createElement('td'), button = document.createElement('button'); button.type = 'button'; button.className = 'btn btn-outline btn-sm'; button.textContent = 'Review'; button.addEventListener('click', () => selectProfile(profile.source_profile_slug)); action.append(button);
      row.append(name, language, groupCell, statusCell, action); body.append(row);
    });
  }
  function renderSummary(summary) {
    $('#ar-admin-groups-total').textContent = summary.groups;
    $('#ar-admin-profiles-total').textContent = summary.profiles;
    $('#ar-admin-review-total').textContent = summary.needsReview;
    $('#ar-admin-verified-total').textContent = summary.verified;
    $('#ar-admin-activatable-total').textContent = summary.activatable;
  }
  function renderEditor(profile) {
    selected = profile;
    $('#ar-admin-editor-title').textContent = profile.title;
    $('#ar-admin-editor-slug').textContent = profile.source_profile_slug;
    $('#ar-admin-status-select').value = profile.verification_status || 'needs_review';
    $('#ar-admin-template').replaceChildren(new Option('No canonical template linked', ''));
    templates.forEach(template => { const active = (template.is_active === true || template.is_active === 1 || String(template.is_active).toLowerCase() === 'true') && Boolean(template.legacy_exam_id) && String(template.examination_status || '').toLowerCase() === 'active'; const label = (template.examination_name || template.name) + ' · ' + (template.examination_code || template.slug) + (active ? '' : ' · inactive'); const option = new Option(label, template.id); option.disabled = !active; $('#ar-admin-template').add(option); });
    $('#ar-admin-template').value = profile.canonical_template_id || '';
    $('#ar-admin-config').value = pretty(profile.ar_practice_configuration);
    $('#ar-admin-official').value = pretty(profile.official_rules);
    $('#ar-admin-review-note').value = '';
    const evidenceLink = $('#ar-admin-source-link'); if (evidenceLink) evidenceLink.hidden = true;
    $('#ar-admin-blockers').replaceChildren();
    const blockers = [...(profile.practiceCompatibility?.blockers || []), ...(profile.practiceCompatibility?.activationBlockers || [])];
    if (blockers.length) blockers.forEach(message => { const li = document.createElement('li'); li.textContent = message; $('#ar-admin-blockers').append(li); });
    else { const li = document.createElement('li'); li.textContent = 'No compatibility blockers detected.'; $('#ar-admin-blockers').append(li); }
    const nativeAiims = profile.practiceCompatibility?.activationMode === 'native_aiims_profiles';
    const nativeCodes = (profile.practiceCompatibility?.timedPracticeProfiles || []).map(item => item.code);
    $('#ar-admin-activation-note').textContent = profile.practiceCompatibility?.canActivate
      ? (nativeAiims ? 'Active for timed practice through native AIIMS profiles: ' + nativeCodes.join(', ') + '. Passage uploads are not required for profile activation.' : 'Eligible for canonical template use.')
      : 'Not eligible for activation until the listed practice-configuration or native-profile blockers are resolved.';
    $('#ar-admin-editor').hidden = false;
  }
  function selectProfile(slug) {
    const profile = profiles.find(item => item.source_profile_slug === slug);
    if (profile) renderEditor(profile);
  }
  function renderTemplates() {
    const list = $('#ar-admin-template-list');
    const select = $('#ar-admin-create-exam');
    list.replaceChildren();
    select.replaceChildren(new Option('Select an active examination not yet represented', ''));
    const linked = new Set(templates.map(item => item.legacy_exam_id).filter(value => value !== null && value !== undefined).map(String));
    const available = examinations.filter(exam =>
      String(exam.status || '').toLowerCase() === 'active' && !linked.has(String(exam.id))
    );
    available.forEach(exam => select.add(new Option(exam.code + ' · ' + exam.name + ' · ' + exam.language, String(exam.id))));
    $('#ar-admin-template-count').textContent = templates.length + ' canonical template' + (templates.length === 1 ? '' : 's');
    if (!templates.length) {
      const empty = document.createElement('p');
      empty.textContent = 'No canonical templates are available yet.';
      list.append(empty);
      return;
    }
    templates.forEach(template => {
      const row = document.createElement('div');
      row.className = 'ar-admin-template-row';
      const name = document.createElement('strong');
      name.textContent = template.examination_name || template.name;
      const detail = document.createElement('span');
      detail.textContent = (template.examination_code || template.slug) + ' · ' + String(template.examination_language || template.language || '').toUpperCase() +
        ' · ' + ((template.is_active === true || template.is_active === 1 || String(template.is_active).toLowerCase() === 'true') &&
          Boolean(template.legacy_exam_id) && String(template.examination_status || '').toLowerCase() === 'active' ? 'Active' : 'Inactive');
      row.append(name, detail);
      list.append(row);
    });
    if (!available.length) {
      const note = document.createElement('p');
      note.textContent = 'All active English/Hindi examinations already have canonical template references.';
      list.append(note);
    }
  }
  function readNativeConfig(exam) {
    let stored = exam.profile_configuration || {};
    if (typeof stored === 'string') { try { stored = JSON.parse(stored); } catch { stored = {}; } }
    return stored.aiims_cre_config && typeof stored.aiims_cre_config === 'object' ? stored.aiims_cre_config : {};
  }
  function renderNativeProfiles() {
    const body = $('#aiims-native-table');
    body.replaceChildren();
    $('#aiims-native-count').textContent = nativeProfiles.length + ' AIIMS CRE profiles';
    if (!nativeProfiles.length) {
      const row = document.createElement('tr'), cell = document.createElement('td');
      cell.colSpan = 7; cell.className = 'empty-row'; cell.textContent = 'No AIIMS CRE profiles are registered in the examination catalogue.';
      row.append(cell); body.append(row); return;
    }
    nativeProfiles.forEach(exam => {
      const config = readNativeConfig(exam);
      const row = document.createElement('tr');
      const name = document.createElement('td'), title = document.createElement('strong'), code = document.createElement('small');
      title.textContent = exam.name; code.textContent = exam.code; name.append(title, code);
      const language = document.createElement('td');
      language.textContent = (config.language || exam.language || '—') + ' / ' + ((config.keyboardOptions || []).join(', ') || exam.keyboard || '—');
      const duration = document.createElement('td'); duration.textContent = Math.round(Number(config.durationSeconds || exam.duration_minutes * 60) / 60) + ' min';
      const keys = document.createElement('td'); keys.textContent = Number(config.minimumKeystrokes || 0).toLocaleString('en-IN');
      const speed = document.createElement('td'); speed.textContent = config.minimumNetWpm === null ? 'Not specified' : String(config.minimumNetWpm ?? exam.passing_wpm ?? '—') + ' WPM';
      const status = document.createElement('td'); status.textContent = exam.status || '—';
      const action = document.createElement('td'), button = document.createElement('button');
      button.type = 'button'; button.className = 'btn btn-outline btn-sm'; button.textContent = 'Edit configuration';
      button.addEventListener('click', () => editNativeProfile(exam));
      action.append(button); row.append(name, language, duration, keys, speed, status, action); body.append(row);
    });
  }
  function editNativeProfile(exam) {
    selectedNative = exam;
    $('#aiims-native-editor-title').textContent = exam.name;
    $('#aiims-native-editor-code').textContent = exam.code;
    $('#aiims-native-config').value = pretty(readNativeConfig(exam));
    $('#aiims-native-message').textContent = '';
    $('#aiims-native-editor').hidden = false;
    $('#aiims-native-editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function validateNativeConfig(config) {
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('Configuration must be a JSON object.');
    if (!Number.isInteger(Number(config.durationSeconds)) || Number(config.durationSeconds) < 60 || Number(config.durationSeconds) % 60 !== 0) throw new Error('durationSeconds must be a positive whole-minute duration in seconds.');
    if (!Number.isInteger(Number(config.minimumKeystrokes)) || Number(config.minimumKeystrokes) < 1) throw new Error('minimumKeystrokes must be a positive integer.');
    if (config.minimumNetWpm !== null && (!Number.isFinite(Number(config.minimumNetWpm)) || Number(config.minimumNetWpm) < 0 || Number(config.minimumNetWpm) > 500)) throw new Error('minimumNetWpm must be null or between 0 and 500.');
    if (!Number.isFinite(Number(config.penaltyStrokesPerMistake)) || Number(config.penaltyStrokesPerMistake) < 0 || Number(config.penaltyStrokesPerMistake) > 1000) throw new Error('penaltyStrokesPerMistake must be between 0 and 1000.');
    if (!Array.isArray(config.keyboardOptions) || !config.keyboardOptions.every(value => typeof value === 'string')) throw new Error('keyboardOptions must be an array of strings.');
    if (!Array.isArray(config.passageFormats) || !config.passageFormats.length || !config.passageFormats.every(value => ['paragraph', 'tabbed'].includes(value))) throw new Error('passageFormats must contain paragraph and/or tabbed.');
    if (!Array.isArray(config.posts) || !config.posts.every(value => typeof value === 'string')) throw new Error('posts must be an array of strings.');
    for (const field of ['wordHighlightingEnabled', 'errorHighlightingEnabled', 'autoScrollEnabled', 'backspaceAllowed']) {
      if (typeof config[field] !== 'boolean') throw new Error(field + ' must be true or false.');
    }
    return config;
  }
  async function load() {
    $('#ar-admin-refresh').disabled = true;
    try {
      const [data, examData] = await Promise.all([
        api('/api/admin/ar-exam-profiles'),
        api('/api/admin/exams')
      ]);
      profiles = data.profiles || []; groups = data.groups || []; templates = data.templates || [];
      examinations = examData.exams || [];
      nativeProfiles = examinations.filter(exam => String(exam.code || '').toUpperCase().startsWith('AIIMS_CRE_'));
      renderNativeProfiles();
      renderTemplates();
      renderSummary(data.summary || { groups: groups.length, profiles: profiles.length, needsReview: 0, verified: 0, activatable: 0 });
      const filter = $('#ar-admin-group'); filter.replaceChildren(new Option('All popular groups', 'all'));
      groups.forEach(group => filter.add(new Option(group.name, group.slug)));
      renderList();
      if (selected) selectProfile(selected.source_profile_slug);
      $('#ar-admin-message').textContent = '';
    } catch (error) { setMessage(error.message); }
    finally { $('#ar-admin-refresh').disabled = false; }
  }
  $('#ar-admin-template-form').addEventListener('submit', async event => {
    event.preventDefault();
    const examinationId = Number($('#ar-admin-create-exam').value);
    if (!Number.isSafeInteger(examinationId) || examinationId <= 0) {
      setMessage('Select an active examination first.');
      return;
    }
    const button = $('#ar-admin-create-template');
    button.disabled = true;
    setMessage('');
    try {
      const data = await api('/api/admin/ar-exam-profiles/templates/from-examination', {
        method: 'POST',
        body: JSON.stringify({ examinationId })
      });
      await load();
      setMessage('Canonical template created for ' + data.template.name + '. No other examination profile was linked.', true);
    } catch (error) {
      setMessage(error.message);
    } finally {
      button.disabled = false;
    }
  });
  $('#ar-admin-search').addEventListener('input', renderList);
  $('#ar-admin-group').addEventListener('change', renderList);
  $('#ar-admin-status').addEventListener('change', renderList);
  $('#ar-admin-refresh').addEventListener('click', load);
  $('#ar-admin-cancel').addEventListener('click', () => { $('#ar-admin-editor').hidden = true; selected = null; });
  $('#aiims-native-cancel').addEventListener('click', () => { $('#aiims-native-editor').hidden = true; selectedNative = null; });
  $('#aiims-native-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (!selectedNative) return;
    const button = $('#aiims-native-save'); button.disabled = true;
    $('#aiims-native-message').textContent = '';
    try {
      const config = validateNativeConfig(JSON.parse($('#aiims-native-config').value));
      const payload = {
        durationMinutes: Number(config.durationSeconds) / 60,
        passingWpm: config.minimumNetWpm === null ? 0 : Number(config.minimumNetWpm),
        profileConfiguration: { aiims_cre_config: config }
      };
      await api('/api/admin/exams/' + selectedNative.id, { method: 'PATCH', body: JSON.stringify(payload) });
      $('#aiims-native-message').textContent = 'AIIMS CRE configuration saved and will be used by Passage Studio and timed practice.';
      selectedNative = null;
      $('#aiims-native-editor').hidden = true;
      await load();
    } catch (error) { $('#aiims-native-message').textContent = error.message; }
    finally { button.disabled = false; }
  });
  $('#ar-admin-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (!selected) return;
    const button = $('#ar-admin-save'); button.disabled = true; setMessage('');
    try {
      const config = JSON.parse($('#ar-admin-config').value);
      const officialRules = JSON.parse($('#ar-admin-official').value);
      const templateValue = $('#ar-admin-template').value;
      const payload = {
        verificationStatus: $('#ar-admin-status-select').value,
        canonicalTemplateId: templateValue || null,
        arPracticeConfiguration: config,
        officialRules,
        reviewNote: $('#ar-admin-review-note').value.trim()
      };
      const data = await api('/api/admin/ar-exam-profiles/' + encodeURIComponent(selected.source_profile_slug), { method: 'PATCH', body: JSON.stringify(payload) });
      setMessage('Examination profile review saved. Existing templates and student profiles were not changed.', true);
      const updatedSlug = selected.source_profile_slug;
      await load(); selectProfile(updatedSlug);
    } catch (error) {
      setMessage(error.message + (error.blockers?.length ? ' ' + error.blockers.join(' ') : ''));
    } finally { button.disabled = false; }
  });
  if (!token) { location.replace('/login?redirect=' + encodeURIComponent('/admin/exam-profile-configuration')); return; }
  load();
})();

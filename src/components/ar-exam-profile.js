(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const slug = params.get('slug') || location.pathname.split('/').filter(Boolean).at(-1);
  const loading = $('#ar-profile-loading');
  const content = $('#ar-profile-content');
  const error = $('#ar-profile-error');
  const text = (selector, value) => { const node = $(selector); if (node) node.textContent = value == null ? '' : String(value); };
  const addRow = (container, label, value) => {
    const row = document.createElement('div'); row.className = 'ar-profile-row';
    const term = document.createElement('dt'); term.textContent = label;
    const detail = document.createElement('dd'); detail.textContent = value == null || value === '' ? 'Not stated' : String(value);
    row.append(term, detail); container.append(row);
  };
  const yesNo = value => value === true ? 'Yes' : value === false ? 'No' : 'Not stated';
  function showError(message) { loading.hidden = true; content.hidden = true; error.hidden = false; text('#ar-profile-error-message', message); }
  function render(profile, groups) {
    const config = profile.ar_practice_configuration || {};
    const rules = profile.official_rules || {};
    const compatibility = profile.practiceCompatibility || {};
    text('#ar-profile-title', profile.title);
    text('#ar-profile-language', profile.language || 'Language not stated');
    text('#ar-profile-status', profile.verification_status || 'needs_review');
    text('#ar-profile-source', profile.source_platform || 'AR Typing Platform');
    const sourceLink = $('#ar-profile-source-link');
    sourceLink.href = profile.source_profile_url;
    sourceLink.textContent = 'View original AR profile';
    const groupNode = $('#ar-profile-groups'); groupNode.replaceChildren();
    (groups || []).forEach(group => groupNode.append(Object.assign(document.createElement('span'), { className: 'ar-profile-tag', textContent: group.name })));
    const practice = $('#ar-practice-details'); practice.replaceChildren();
    addRow(practice, 'Duration', config.duration);
    addRow(practice, 'Passage quantity', compatibility.passageQuantity && compatibility.passageUnit ? compatibility.passageQuantity + ' ' + compatibility.passageUnit : 'Not stated');
    addRow(practice, 'Scoring unit', compatibility.scoringUnit);
    addRow(practice, 'AR target speed', compatibility.targetSpeedLabel === 'Source value · unit unverified' ? String(compatibility.targetSpeed) + ' · unit unverified' : (compatibility.targetSpeed ? compatibility.targetSpeed + ' WPM' : 'Not stated'));
    addRow(practice, 'Display mode', config.display_mode);
    addRow(practice, 'Retyping required', yesNo(config.retyping_required));
    addRow(practice, 'Paragraphs enabled', yesNo(config.paragraphs_enabled));
    addRow(practice, 'Marks-based setting', yesNo(config.marks_based));
    addRow(practice, 'Keyboard / font', config.keyboard_layout_and_font);
    const official = $('#ar-official-details'); official.replaceChildren();
    addRow(official, 'Official-rule status', rules.status);
    addRow(official, 'Recruitment authority notice', rules.authority_post);
    addRow(official, 'Official rule source', rules.source_url);
    addRow(official, 'Typing guide', rules.guide_url || profile.guide_url);
    addRow(official, 'Keyboard layout and font', rules.keyboard_layout_and_font);
    addRow(official, 'Interface / backspace rule', rules.interface_display_backspace);
    const blockers = $('#ar-profile-blockers'); blockers.replaceChildren();
    if (compatibility.blockers && compatibility.blockers.length) {
      compatibility.blockers.forEach(item => { const li = document.createElement('li'); li.textContent = item; blockers.append(li); });
    } else {
      const li = document.createElement('li'); li.textContent = 'No unresolved compatibility blockers were detected.'; blockers.append(li);
    }
    text('#ar-profile-activation', compatibility.canActivate ? 'Verified and linked to a canonical practice template.' : 'Reference-only · not activated for timed practice');
    text('#ar-profile-source-note', 'AR practice configuration is a source-platform reference. Official recruitment rules are shown separately and are not inferred from practice settings.');
    document.title = profile.title + ' · AR source profile | TypingSkillZone';
    loading.hidden = true; error.hidden = true; content.hidden = false;
  }
  async function load() {
    if (!slug) return showError('No AR source profile was selected.');
    try {
      const response = await fetch('/api/source-profiles/' + encodeURIComponent(slug), { headers: { Accept: 'application/json' } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.profile) throw new Error(data.error || 'AR source profile could not be found.');
      render(data.profile, data.groups || []);
    } catch (reason) { showError(reason.message); }
  }
  load();
})();

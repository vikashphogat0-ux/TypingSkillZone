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
    text('#ar-profile-source', 'TypingSkillZone');
    const groupNode = $('#ar-profile-groups'); groupNode.replaceChildren();
    (groups || []).forEach(group => groupNode.append(Object.assign(document.createElement('span'), { className: 'ar-profile-tag', textContent: group.name })));
    const practice = $('#ar-practice-details'); practice.replaceChildren();
    addRow(practice, 'Duration', config.duration);
    addRow(practice, 'Passage quantity', compatibility.passageQuantity && compatibility.passageUnit ? compatibility.passageQuantity + ' ' + compatibility.passageUnit : 'Not stated');
    addRow(practice, 'Scoring unit', compatibility.scoringUnit);
    addRow(practice, 'Target speed', compatibility.targetSpeedLabel === 'Source value · unit unverified' ? String(compatibility.targetSpeed) + ' · unit unverified' : (compatibility.targetSpeed ? compatibility.targetSpeed + ' WPM' : 'Not stated'));
    addRow(practice, 'Display mode', config.display_mode);
    addRow(practice, 'Retyping required', yesNo(config.retyping_required));
    addRow(practice, 'Paragraphs enabled', yesNo(config.paragraphs_enabled));
    addRow(practice, 'Marks-based setting', yesNo(config.marks_based));
    addRow(practice, 'Keyboard / font', config.keyboard_layout_and_font);
    if (String(profile.source_profile_slug || '').startsWith('aiims-cre-')) {
      const postRules = config.post_specific_requirements || {};
      const standard = postRules.standard_posts || {};
      const deo = postRules.deo_grade_a || {};
      addRow(practice, 'Covered posts', 'LDC, UDC, JAA, SAA; English DEO Grade A has a separate keystroke gate');
      addRow(practice, 'Post-wise minimums', 'LDC / UDC / JAA / SAA: ' + (standard.minimum_speed_wpm || '—') + ' WPM and ' + (standard.minimum_keystrokes || '—') + ' keystrokes; DEO Grade A: English only, ' + (deo.minimum_keystrokes || '—') + ' keystrokes, no WPM target supplied');
      addRow(practice, 'Minimum attempt gate', config.minimum_keystroke_gate + ' keystrokes; below gate = Insufficient Attempt');
      addRow(practice, 'Mistake penalty', config.penalty_strokes_per_total_mistake + ' keystrokes per total mistake (10 standard words)');
      addRow(practice, 'Mistake weights', config.full_half_ignored_errors);
      addRow(practice, 'Scoring formula', config.scoring_formula);
      addRow(practice, 'Passage formats', (config.passage_formats || []).join(' + '));
      addRow(practice, 'Backspace', config.backspace_rule);
      addRow(practice, 'Auto-scroll', yesNo(config.auto_scroll_enabled));
      addRow(practice, 'Word / error highlighting', yesNo(config.word_highlighting_enabled) + ' / ' + yesNo(config.error_highlighting_enabled));
      addRow(practice, 'Error relaxation', config.error_relaxation_policy);
    }
    const official = $('#ar-official-details'); official.replaceChildren();
    addRow(official, 'Official-rule status', rules.status);
    addRow(official, 'Recruitment authority notice', rules.authority_post);
    addRow(official, 'Keyboard layout and font', rules.keyboard_layout_and_font);
    addRow(official, 'Interface / backspace rule', rules.interface_display_backspace);
    if (String(profile.source_profile_slug || '').startsWith('aiims-cre-')) {
      addRow(official, 'Rule-set scope', rules.verification_scope);
      addRow(official, 'Scoring instructions', rules.formula_instructions_url);
      addRow(official, 'Recruitment notice', rules.recruitment_notice_url);
    }
    const blockers = $('#ar-profile-blockers'); blockers.replaceChildren();
    if (compatibility.canActivate && aiimsNative) {
      const li = document.createElement('li'); li.textContent = 'Native AIIMS timed-practice profiles are active and match the saved TypingSkillZone practice settings. Passage upload is a separate admin step.'; blockers.append(li);
    } else if ((compatibility.blockers || []).length || (compatibility.activationBlockers || []).length) {
      [...(compatibility.blockers || []), ...(compatibility.activationBlockers || [])].forEach(item => { const li = document.createElement('li'); li.textContent = item; blockers.append(li); });
    } else {
      const li = document.createElement('li'); li.textContent = 'No unresolved compatibility blockers were detected.'; blockers.append(li);
    }
    const aiimsNative = compatibility.activationMode === 'native_aiims_profiles';
    text('#ar-profile-activation', compatibility.canActivate
      ? (aiimsNative ? 'Activated for timed practice through native AIIMS CRE profiles.' : 'Verified and linked to a canonical practice template.')
      : 'Reference-only · not activated for timed practice');
    if (aiimsNative && compatibility.canActivate) {
      addRow(practice, 'Timed-practice variants', (compatibility.timedPracticeProfiles || []).map(item => item.code).join(', '));
      addRow(practice, 'Passage availability', 'Upload and publish eligible passages in Admin → Passage Studio before students can start a session');
    }
    text('#ar-profile-source-note', 'TypingSkillZone practice settings are shown separately from official recruitment requirements. Unspecified rules are not inferred.');
    document.title = profile.title + ' · Examination Profile | TypingSkillZone';
    loading.hidden = true; error.hidden = true; content.hidden = false;
  }
  async function load() {
    if (!slug) return showError('No examination profile was selected.');
    try {
      const response = await fetch('/api/source-profiles/' + encodeURIComponent(slug), { headers: { Accept: 'application/json' } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.profile) throw new Error(data.error || 'Examination profile could not be found.');
      render(data.profile, data.groups || []);
    } catch (reason) { showError(reason.message); }
  }
  load();
})();

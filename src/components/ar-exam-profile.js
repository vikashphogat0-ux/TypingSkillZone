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
    const isAhc = String(profile.source_profile_slug || '').startsWith('allahabad-high-court-');
    text('#ar-profile-status', isAhc ? 'TypingSkillZone practice verified' : (profile.verification_status || 'needs_review'));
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
    if (isAhc) {
      addRow(practice, 'Practice configuration brand', 'TypingSkillZone');
      addRow(practice, 'Minimum marks', String(config.minimum_marks) + ' / ' + String(config.maximum_marks));
      addRow(practice, 'Target passage length', String(config.target_words) + ' words or more');
      addRow(practice, 'Wrong / omitted word deduction', 'Maximum marks divided by actual passage word count per affected word');
      addRow(practice, 'Scoring formula', 'Maximum marks - ((wrong words + omitted words) Ã— maximum marks / actual passage words)');
      addRow(practice, 'Qualification speed', String(config.minimum_net_wpm) + ' net WPM');
      addRow(practice, 'Input mode', config.input_mode);
      addRow(practice, 'Passage formats', (config.passage_formats || []).join(' + '));
      addRow(practice, 'Backspace', config.backspace_rule);
      addRow(practice, 'Auto-scroll', 'Disabled; manual scrolling');
      addRow(practice, 'Word / error highlighting', 'Disabled / Disabled');
      if (config.stenography_component) addRow(practice, 'Stenography component', config.stenography_component);
      if (config.keyboard_layout_and_font && String(profile.language || '').toLowerCase().includes('hindi')) addRow(practice, 'Hindi keyboard / font', 'Mangal Inscript / Mangal Unicode only');
    }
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
    if (isAhc) {
      addRow(official, 'Practice-rule authority', 'TypingSkillZone research and custom practice configuration');
      addRow(official, 'Official recruitment notice', 'Contextual reference only; not a condition for these practice defaults or activation.');
    } else {
      addRow(official, 'Official-rule status', rules.status);
      addRow(official, 'Recruitment authority notice', rules.authority_post);
      addRow(official, 'Keyboard layout and font', rules.keyboard_layout_and_font);
      addRow(official, 'Interface / backspace rule', rules.interface_display_backspace);
    }
    if (String(profile.source_profile_slug || '').startsWith('aiims-cre-')) {
      addRow(official, 'Rule-set scope', rules.verification_scope);
      addRow(official, 'Scoring instructions', rules.formula_instructions_url);
      addRow(official, 'Recruitment notice', rules.recruitment_notice_url);
    }
    const blockers = $('#ar-profile-blockers'); blockers.replaceChildren();
    if (compatibility.blockers && compatibility.blockers.length) {
      compatibility.blockers.forEach(item => { const li = document.createElement('li'); li.textContent = item; blockers.append(li); });
    } else {
      const li = document.createElement('li'); li.textContent = 'No unresolved compatibility blockers were detected.'; blockers.append(li);
    }
    text('#ar-profile-activation', compatibility.canActivate ? 'This examination configuration is enabled for timed practice. Activate the required language/post variant on your student account below. Passage publication is managed separately in Admin → Passage Studio.' : 'Reference-only · not activated for timed practice');
    const activationActions = $('#ar-profile-activation-actions');
    activationActions.replaceChildren();
    const variants = Array.isArray(compatibility.nativePracticeProfiles) ? compatibility.nativePracticeProfiles : [];
    if (compatibility.canActivate && variants.length) {
      variants.forEach(variant => {
        const link = document.createElement('a');
        link.className = 'btn btn-primary btn-sm';
        link.href = '/practice?examId=' + encodeURIComponent(variant.id) + '&activate=1';
        link.textContent = 'Activate ' + (variant.name || variant.code || 'profile') + ' for timed practice';
        activationActions.append(link);
      });
    } else if (compatibility.canActivate) {
      const link = document.createElement('a');
      link.className = 'btn btn-primary btn-sm';
      link.href = '/practice?activate=1';
      link.textContent = 'Open practice centre to activate';
      activationActions.append(link);
    }
    text('#ar-profile-source-note', 'Source-profile activation enables the configuration platform-wide. Student activation links the selected exam variant to your account. Uploaded passages must also be published and meet this profile’s requirements.');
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

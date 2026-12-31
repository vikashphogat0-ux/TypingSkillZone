import { getEvaluationPresentation, getPracticeInputPolicy } from '../practice-profile-policy.js';
import { getDelhiPoliceHcmProfile } from '../delhi-police-hcm-config.js';
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const loading = $('#exam-loading');
  const errorPanel = $('#exam-error');
  const contentPanel = $('#exam-detail-content');
  const params = new URLSearchParams(window.location.search);
  const codeFromQuery = params.get('code');
  const codeFromPath = window.location.pathname.split('/').filter(Boolean).at(-1);
  const examCode = String(codeFromQuery || codeFromPath || '').trim();

  const setText = (selector, value) => {
    const node = $(selector);
    if (node) node.textContent = value == null ? '' : String(value);
  };

  const valueOrUnknown = (value, suffix = '') => {
    if (value === null || value === undefined || value === '') return 'Not configured';
    return String(value) + suffix;
  };

  const displayBoolean = value => {
    if (value === true || value === 1 || value === '1' || String(value).toLowerCase() === 'true') return 'Allowed';
    if (value === false || value === 0 || value === '0' || String(value).toLowerCase() === 'false') return 'Not allowed';
    return 'Not configured';
  };

  const modeLabel = value => {
    const normalized = String(value || '').toLowerCase();
    if (normalized === 'word') return 'Whole-word evaluation';
    if (normalized === 'character') return 'Character-level evaluation';
    return 'Not configured';
  };

  const formatLabel = value => {
    const labels = {
      continuous: 'Continuous passage',
      paragraph: 'Paragraph format',
      tabbed: 'Tab-separated format'
    };
    return labels[String(value || '').toLowerCase()] || 'Not configured';
  };

  const inputModeLabel = value => {
    const labels = {
      'paper-to-screen': 'Paper to screen',
      'screen-to-screen': 'Screen to screen'
    };
    return labels[String(value || '').toLowerCase()] || 'Not configured';
  };

  function renderPairs(selector, pairs) {
    const list = $(selector);
    if (!list) return;
    list.replaceChildren();
    pairs.forEach(([label, value]) => {
      const row = document.createElement('div');
      row.className = 'exam-detail-info-row';
      const term = document.createElement('dt');
      term.textContent = label;
      const description = document.createElement('dd');
      description.textContent = value;
      row.append(term, description);
      list.append(row);
    });
  }

  function renderTags(exam) {
    const container = $('#exam-tags');
    container.replaceChildren();
    const language = String(exam.language || '').trim();
    const keyboard = String(exam.keyboard || '').trim();
    const normalizedLanguage = language.toLocaleLowerCase();
    const normalizedKeyboard = keyboard.toLocaleLowerCase();
    const keyboardRepeatsLanguage = Boolean(normalizedLanguage && (
      normalizedKeyboard === normalizedLanguage ||
      normalizedKeyboard.startsWith(normalizedLanguage + ' (layout not specified)')
    ));
    [
      language || null,
      keyboard && !keyboardRepeatsLanguage ? keyboard : null,
      exam.passage_format ? formatLabel(exam.passage_format) : null
    ].filter(Boolean).forEach(value => {
      const tag = document.createElement('span');
      tag.className = 'exam-detail-tag';
      tag.textContent = value;
      container.append(tag);
    });
  }

  function renderAdditionalDetails(exam) {
    const definitions = [
      ['Recruitment authority', exam.authority || exam.recruitment_authority],
      ['Category', exam.category],
      ['Eligibility', exam.eligibility],
      ['Total marks', exam.total_marks],
      ['Qualifying marks', exam.qualifying_marks],
      ['Official reference', exam.official_reference]
    ];
    const available = definitions.filter(([, value]) => value !== null && value !== undefined && String(value).trim() !== '');
    const section = $('#exam-additional-section');
    const grid = $('#exam-additional-details');
    grid.replaceChildren();
    if (!available.length) {
      section.hidden = true;
      return;
    }
    available.forEach(([label, value]) => {
      const card = document.createElement('article');
      card.className = 'exam-detail-optional-item';
      const title = document.createElement('span');
      title.textContent = label;
      const detail = document.createElement('strong');
      detail.textContent = String(value);
      card.append(title, detail);
      grid.append(card);
    });
    section.hidden = false;
  }

  function updatePracticeLinks(exam) {
    let token = null;
    try { token = localStorage.getItem('tsz_auth_token'); } catch {}
    const destination = token ? '/passages?examCode=' + encodeURIComponent(exam.code) : '/login?redirect=' + encodeURIComponent('/passages?examCode=' +encodeURIComponent( exam.code));
    const label = token ? 'View published passages' : 'Sign in to practise';
    ['#exam-practice-link', '#exam-bottom-practice-link'].forEach(selector => {
      const link = $(selector);
      if (!link) return;
      link.href = destination;
      const arrow = link.querySelector('span');
      link.textContent = label + ' ';
      if (arrow) {
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '→';
        link.append(arrow);
      }
    });
  }

  function showError(title, message) {
    loading.hidden = true;
    contentPanel.hidden = true;
    errorPanel.hidden = false;
    setText('#exam-error-title', title);
    setText('#exam-error-message', message);
  }

  function renderExam(exam) {
    const name = String(exam.name || exam.code || 'Examination');
    const code = String(exam.code || examCode).toUpperCase();
    const ahc = exam.ahc_typing_config || null;
    const aiims = exam.aiims_cre_config || null;
    const native = exam.native_exam_config || null;
    const upPolice = exam.up_police_typing_config || null;
    const delhiPoliceHcm = getDelhiPoliceHcmProfile(exam);
    const durationMinutes = ahc ? Number(ahc.duration_seconds) / 60 : aiims ? Number(aiims.duration_seconds) / 60 : Number(exam.duration_minutes);
    const duration = Number.isFinite(durationMinutes) && durationMinutes > 0 ? durationMinutes + ' minutes' : 'Not configured';
    const nativeKdpH = Number(native?.minimumKeystrokesPerHour || 0);
    const nativeWpm = Number(native?.minimumNetWpm ?? native?.minimumWpm ?? exam.passing_wpm ?? 0);
    const configuredSpeed = ahc ? ahc.minimum_net_wpm : aiims ? aiims.minimum_net_wpm : nativeKdpH > 0 ? nativeKdpH : nativeWpm;
    const speed = nativeKdpH > 0 && nativeWpm > 0
      ? nativeWpm + ' WPM · ' + nativeKdpH.toLocaleString('en-IN') + ' KDPH'
      : nativeKdpH > 0
        ? nativeKdpH.toLocaleString('en-IN') + ' correct KDPH'
        : configuredSpeed === null || configuredSpeed === undefined || configuredSpeed === 0
          ? (aiims ? 'No WPM threshold' : 'Not configured')
          : String(configuredSpeed) + ' WPM';
    const accuracy = delhiPoliceHcm ? 'Marks-bearing qualification' : ahc ? 'Marks-based qualification' : aiims ? 'Keystroke and speed gates' : upPolice ? 'Speed and accuracy gates' : nativeKdpH > 0 ? (nativeWpm > 0 ? 'Speed and correct-keystroke gates' : 'Correct-keystroke speed gate') : Number(exam.passing_accuracy) > 0 ? String(exam.passing_accuracy) + '% accuracy gate' : native ? 'Profile-specific qualification rules' : 'Not configured';
    const nativeErrorScoring = native?.errorLimitsByCategory
      ? 'Category-specific error percentage'
      : native?.maximumErrorPercentage != null
        ? String(native.maximumErrorPercentage) + '% profile error limit'
        : native?.errorAllowancePercentage != null
          ? 'Configured error allowance and deduction'
          : native?.errorFormula
            ? 'Profile-specific error formula'
            : native ? 'Profile-specific scoring' : null;
    const maxErrors = ahc ? 'Wrong/omitted-word marks formula' : aiims ? 'Full/half mistake penalty' : delhiPoliceHcm ? 'Marks-based error deductions' : upPolice ? 'Accuracy-gated error scoring' : nativeErrorScoring || (exam.max_errors === null || exam.max_errors === undefined ? 'No configured limit' : String(exam.max_errors));

    document.title = name + ' typing practice | Typing Skill Zone';
    const description = String(exam.description || '').trim();
    const metaDescription = $('meta[name="description"]');
    if (metaDescription) {
      metaDescription.content = description
        ? description.slice(0, 155)
        : 'Review the stored typing duration, language, keyboard and evaluation settings for ' + name + ' on Typing Skill Zone.';
    }

    setText('#exam-breadcrumb-name', name);
    setText('#exam-name', name);
    setText('#exam-code', 'PROFILE CODE · ' + code);
    setText('#exam-description', description || 'An examination description has not been added to this profile yet. The practice settings below show the values currently stored for this examination.');
    setText('#exam-hero-speed', speed);
    setText('#exam-hero-duration', duration);
    setText('#exam-duration', duration);
    setText('#exam-speed', speed);
    setText('#exam-accuracy', accuracy);
    setText('#exam-max-errors', maxErrors);
    const dedicatedQualificationRules = Boolean(
      ahc || aiims || delhiPoliceHcm || exam.up_police_typing_config || exam.native_exam_config
    );
    setText('#exam-accuracy-label', dedicatedQualificationRules ? 'Qualification gate' : 'Minimum accuracy');
    setText('#exam-accuracy-help', dedicatedQualificationRules ? 'Configured qualification conditions' : 'Qualification threshold');
    setText('#exam-max-errors-label', dedicatedQualificationRules ? 'Error scoring' : 'Maximum errors');
    setText('#exam-max-errors-help', dedicatedQualificationRules ? 'Configured mistake and deduction method' : 'Configured error limit');

    renderTags(exam);
    renderPairs('#exam-language-details', [
      ['Typing language', valueOrUnknown(exam.language)],
      ['Keyboard layout', valueOrUnknown(exam.keyboard)]
    ]);
    const inputPolicy = getPracticeInputPolicy(exam);
    renderPairs('#exam-passage-details', [
      ['Passage format', formatLabel(exam.passage_format)],
      ['Examination input pattern', inputModeLabel(inputPolicy.examMode)],
      ['Timed-test mode selection', inputPolicy.userMayChoose ? 'Paper-to-screen or screen-to-screen' : 'Fixed to ' + inputModeLabel(inputPolicy.examMode)]
    ]);
    renderPairs('#exam-evaluation-details', getEvaluationPresentation(exam));
    const pasteDisabled = aiims?.pasteDisabled ?? native?.pasteDisabled ?? exam.paste_disabled;
    const pasteAllowed = pasteDisabled === undefined ? undefined : !(
      pasteDisabled === true || pasteDisabled === 1 || pasteDisabled === '1' ||
      String(pasteDisabled).toLowerCase() === 'true'
    );
    renderPairs('#exam-keyboard-details', [
      ['Backspace', displayBoolean(exam.backspace_allowed)],
      ['Delete', displayBoolean(exam.delete_allowed)],
      ['Arrow keys', displayBoolean(exam.arrow_keys_allowed)],
      ['Paste', displayBoolean(pasteAllowed)]
    ]);
    renderAdditionalDetails(exam);
    updatePracticeLinks(exam);
    loading.hidden = true;
    errorPanel.hidden = true;
    contentPanel.hidden = false;
  }

  async function load() {
    if (!examCode) {
      showError('No examination was selected.', 'Return to the examination catalogue and select a configured profile.');
      return;
    }
    try {
      const response = await fetch('/api/exams/' + encodeURIComponent(examCode), {
        headers: { Accept: 'application/json' }
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = response.status === 404
          ? 'This examination profile is not available or is not currently active.'
          : (payload.error || 'The examination details could not be retrieved.');
        showError('Examination profile unavailable.', message);
        return;
      }
      if (!payload.exam || typeof payload.exam !== 'object') {
        showError('Examination details were not returned.', 'Please return to the catalogue and try another examination.');
        return;
      }
      renderExam(payload.exam);
    } catch {
      showError('Unable to connect to the examination service.', 'Check your connection and try again. The examination catalogue remains available.');
    }
  }

  load();
})();

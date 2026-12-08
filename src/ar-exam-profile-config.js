const KNOWN_DISPLAY_MODES = new Set(['highlighted', 'unhighlighted', 'offscreen']);
const KNOWN_UNITS = new Set(['words', 'keys']);

export function parseArDurationSeconds(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  if (/^\d+$/.test(raw)) return Number(raw) > 0 ? Number(raw) : null;
  const parts = raw.split(':').map(Number);
  if (parts.length !== 3 || parts.some(part => !Number.isInteger(part) || part < 0)) return null;
  const seconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
  return seconds > 0 ? seconds : null;
}

function isUnstated(value) {
  const normalized = String(value ?? '').trim().toLowerCase();
  return !normalized || normalized === 'not stated' || normalized.startsWith('not stated ');
}

function readConfig(profile) {
  const value = profile?.ar_practice_configuration ?? profile?.arPracticeConfiguration ?? {};
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch { return {}; }
  }
  return value && typeof value === 'object' ? value : {};
}

function readOfficialRules(profile) {
  const value = profile?.official_rules ?? profile?.officialRules ?? {};
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch { return {}; }
  }
  return value && typeof value === 'object' ? value : {};
}

/**
 * AR practice settings are source-platform configuration, not official
 * recruitment rules. This function deliberately refuses to infer missing
 * simulator semantics.
 */
function parseNativeAiimsConfiguration(exam) {
  const value = exam?.profile_configuration ?? {};
  if (typeof value === 'string') {
    try { return JSON.parse(value)?.aiims_cre_config || {}; } catch { return {}; }
  }
  return value && typeof value === 'object' ? (value.aiims_cre_config || {}) : {};
}

function isActiveExam(exam) {
  const status = String(exam?.status ?? '').trim().toLowerCase();
  return status === 'active';
}

/**
 * AIIMS source profiles are backed by the native examinations catalogue,
 * not by the older generic canonical-template engine. Keep this mapping
 * explicit so the source profile can only activate when every required
 * native timed-practice variant is active and matches the supplied settings.
 */
export function resolveAiimsTimedPracticeProfiles(profile, nativeExams = []) {
  const slug = String(profile?.source_profile_slug ?? profile?.slug ?? '').toLowerCase();
  if (!slug.startsWith('aiims-cre-')) return [];
  const isHindi = slug.includes('hindi');
  const requiredCodes = isHindi
    ? ['AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL', 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI']
    : ['AIIMS_CRE_LDC_UDC_JAA_SAA_EN', 'AIIMS_CRE_DEO_GRADE_A_EN'];
  const source = readConfig(profile);
  const standard = source.post_specific_requirements?.standard_posts || {};
  const deo = source.post_specific_requirements?.deo_grade_a || {};
  const sourceDuration = parseArDurationSeconds(source.duration);
  const sourceMinimumKeys = Number(source.minimum_keystroke_gate ?? source.passage_quantity);
  const sourceWpm = Number(source.target_speed_wpm);
  const sourcePenalty = Number(source.penalty_strokes_per_total_mistake);
  const mapped = requiredCodes.map(code => {
    const exam = nativeExams.find(item => String(item.code || '').toUpperCase() === code);
    if (!exam || !isActiveExam(exam)) return null;
    const config = parseNativeAiimsConfiguration(exam);
    const isDeo = code === 'AIIMS_CRE_DEO_GRADE_A_EN';
    const expectedKeys = Number(isDeo ? deo.minimum_keystrokes : (standard.minimum_keystrokes ?? sourceMinimumKeys));
    const expectedWpm = isDeo ? null : Number(standard.minimum_speed_wpm ?? sourceWpm);
    const options = Array.isArray(config.keyboardOptions) ? config.keyboardOptions : [];
    const keyboardMatches = isHindi
      ? (code.endsWith('_MANGAL') ? options.some(value => /mangal inscript/i.test(value))
        : options.some(value => /kruti dev 010/i.test(value)))
      : options.length === 0;
    const compatible = Number(config.durationSeconds) === sourceDuration
      && Number(config.minimumKeystrokes) === expectedKeys
      && (expectedWpm === null ? config.minimumNetWpm === null : Number(config.minimumNetWpm) === expectedWpm)
      && Number(config.penaltyStrokesPerMistake) === sourcePenalty
      && Array.isArray(config.passageFormats)
      && config.passageFormats.length === 2
      && config.passageFormats.includes('paragraph') && config.passageFormats.includes('tabbed')
      && config.wordHighlightingEnabled === false
      && config.errorHighlightingEnabled === false
      && config.autoScrollEnabled === false
      && config.backspaceAllowed === true
      && keyboardMatches;
    if (!compatible) return null;
    return {
      id: Number(exam.id), code: exam.code, name: exam.name, language: exam.language,
      keyboardOptions: options, durationSeconds: Number(config.durationSeconds),
      minimumKeystrokes: Number(config.minimumKeystrokes),
      minimumNetWpm: config.minimumNetWpm === null ? null : Number(config.minimumNetWpm),
      passageFormats: config.passageFormats,
      passagesRequired: true
    };
  });
  return mapped.every(Boolean) ? mapped : [];
}

export function assessArPracticeCompatibility(profile, { nativeExams = [] } = {}) {
  const config = readConfig(profile);
  const officialRules = readOfficialRules(profile);
  const blockers = [];
  const durationSec = parseArDurationSeconds(config.duration);
  const passageQuantity = Number(config.passage_quantity);
  const passageUnit = String(config.passage_unit ?? '').toLowerCase();
  const scoringUnit = String(config.scoring_unit ?? '').toLowerCase();
  const displayMode = String(config.display_mode ?? '').toLowerCase();
  const targetSpeed = Number(config.target_speed_wpm);
  const keyboard = config.keyboard_layout_and_font;

  if (!durationSec) blockers.push('A valid source duration is not available.');
  if (!Number.isSafeInteger(passageQuantity) || passageQuantity <= 0) {
    blockers.push('The source passage quantity is missing or invalid.');
  }
  if (!KNOWN_UNITS.has(passageUnit)) blockers.push('Passage quantity unit is not confirmed as words or keys.');
  if (!KNOWN_UNITS.has(scoringUnit)) blockers.push('Scoring unit is not confirmed as words or keys.');
  if (KNOWN_UNITS.has(passageUnit) && KNOWN_UNITS.has(scoringUnit) && passageUnit !== scoringUnit) {
    blockers.push('Passage quantity and scoring units differ; the source scoring rule needs review.');
  }
  if (!KNOWN_DISPLAY_MODES.has(displayMode)) {
    blockers.push('AR display mode "' + (displayMode || 'not stated') + '" has no verified equivalent in this simulator.');
  }
  if (isUnstated(keyboard) || /not stated/i.test(String(keyboard))) {
    blockers.push('Keyboard layout and font are not confirmed; language options must not be auto-selected.');
  }
  if (config.retyping_required === true) {
    blockers.push('Retyping is required by the source profile, but the current repository typing flow has not been certified for its two-pass timing and scoring rules.');
  }
  if (config.marks_based === true) {
    blockers.push('Marks-based scoring is indicated, but its formula is not specified.');
  }
  if (isUnstated(config.scoring_formula)) blockers.push('The source scoring formula is not stated.');
  if (isUnstated(config.backspace_rule)) blockers.push('Backspace treatment is not stated.');
  const explicitNoRelaxationPolicy = /no automatic error relaxation (?:is )?specified/i.test(String(config.error_relaxation_policy ?? ''));
  if ((isUnstated(config.error_limit_percentage) || Number(config.error_limit_percentage) === 0) && !explicitNoRelaxationPolicy) {
    blockers.push('The error-limit value is absent or ambiguous; zero is not interpreted as unlimited or zero-tolerance.');
  }
  if (isUnstated(config.full_half_ignored_errors)) blockers.push('Full, half and ignored-error treatment is not stated.');
  if (isUnstated(config.passage_format) && config.paragraphs_enabled !== false) {
    blockers.push('Passage formatting rules are not stated.');
  }
  if (Number.isFinite(targetSpeed) && targetSpeed > 300) {
    blockers.push('The source speed value (' + targetSpeed + ') is outside a plausible WPM range; its unit must be confirmed.');
  }
  if (!Number.isFinite(targetSpeed) || targetSpeed <= 0) {
    blockers.push('A valid source target-speed value is not available.');
  }

  const verificationStatus = String(profile?.verification_status ?? profile?.verificationStatus ?? 'needs_review');
  const canonicalTemplateId = profile?.canonical_template_id ?? profile?.canonicalTemplateId ?? null;
  const isAiims = String(profile?.source_profile_slug ?? profile?.slug ?? '').toLowerCase().startsWith('aiims-cre-');
  const timedPracticeProfiles = isAiims ? resolveAiimsTimedPracticeProfiles(profile, nativeExams) : [];
  const activationBlockers = isAiims && !timedPracticeProfiles.length
    ? ['The required native AIIMS timed-practice profiles are missing, inactive, or do not match the configured practice rules.']
    : [];
  const canActivate = verificationStatus === 'verified' && blockers.length === 0
    && activationBlockers.length === 0
    && (isAiims ? timedPracticeProfiles.length > 0 : Boolean(canonicalTemplateId));

  return {
    durationSec,
    passageQuantity: Number.isSafeInteger(passageQuantity) && passageQuantity > 0 ? passageQuantity : null,
    passageUnit: KNOWN_UNITS.has(passageUnit) ? passageUnit : null,
    scoringUnit: KNOWN_UNITS.has(scoringUnit) ? scoringUnit : null,
    targetSpeed: Number.isFinite(targetSpeed) ? targetSpeed : null,
    targetSpeedLabel: Number.isFinite(targetSpeed) && targetSpeed > 300 ? 'Source value · unit unverified' : 'Source target WPM',
    displayMode: displayMode || 'not stated',
    keyboardOptions: String(profile?.language ?? '').split('|').map(value => value.trim()).filter(Boolean),
    retypingRequired: config.retyping_required === true,
    paragraphsEnabled: config.paragraphs_enabled === true,
    passageFormats: Array.isArray(config.passage_formats) ? config.passage_formats : [],
    postSpecificRequirements: config.post_specific_requirements && typeof config.post_specific_requirements === 'object'
      ? config.post_specific_requirements : {},
    verificationStatus,
    officialRulesStatus: String(officialRules.status ?? 'not stated'),
    activationMode: isAiims ? 'native_aiims_profiles' : (canonicalTemplateId ? 'canonical_template' : null),
    timedPracticeProfiles,
    activationBlockers,
    blockers,
    canActivate
  };
}

export function normalizeArSourceProfile(profile, options = {}) {
  const config = readConfig(profile);
  const officialRules = readOfficialRules(profile);
  return {
    ...profile,
    ar_practice_configuration: config,
    official_rules: officialRules,
    practiceCompatibility: assessArPracticeCompatibility(profile, options)
  };
}

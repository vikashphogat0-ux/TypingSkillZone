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
export function assessArPracticeCompatibility(profile) {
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
  const sourceSlug = String(profile?.source_profile_slug ?? profile?.slug ?? '');
  const isAhcSourceProfile = sourceSlug.startsWith('allahabad-high-court-');
  const isDelhiPoliceHcmSourceProfile = sourceSlug.startsWith('delhi-police-hcm-');
  const nativePracticeEngine = profile?.nativePracticeEngine === true;
  const notesValue = profile?.source_notes ?? profile?.sourceNotes ?? {};
  const sourceNotes = typeof notesValue === 'string' ? (() => { try { return JSON.parse(notesValue); } catch { return {}; } })() : notesValue;
  const practiceConfigurationVerified = sourceNotes.practice_configuration_status === 'verified';
  const nativeAhcPractice = isAhcSourceProfile && nativePracticeEngine && practiceConfigurationVerified;
  const nativeDelhiPoliceHcmPractice = isDelhiPoliceHcmSourceProfile && nativePracticeEngine && practiceConfigurationVerified;

  if (config.marks_based === true && !nativeAhcPractice && !nativeDelhiPoliceHcmPractice) {
    blockers.push('Marks-based scoring is indicated, but its formula is not specified.');
  }
  if (isUnstated(config.scoring_formula) && !nativeAhcPractice && !nativeDelhiPoliceHcmPractice) blockers.push('The source scoring formula is not stated.');
  if (isUnstated(config.backspace_rule)) blockers.push('Backspace treatment is not stated.');
  const explicitNoRelaxationPolicy = /no automatic error relaxation (?:is )?specified/i.test(String(config.error_relaxation_policy ?? ''));
  if ((isUnstated(config.error_limit_percentage) || Number(config.error_limit_percentage) === 0) && !explicitNoRelaxationPolicy) {
    blockers.push('The error-limit value is absent or ambiguous; zero is not interpreted as unlimited or zero-tolerance.');
  }
  if (isUnstated(config.full_half_ignored_errors) && !nativeAhcPractice && !nativeDelhiPoliceHcmPractice) blockers.push('Full, half and ignored-error treatment is not stated.');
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
  const isAiimsSourceProfile = sourceSlug.startsWith('aiims-cre-');
  if (isAiimsSourceProfile && !nativePracticeEngine && !canonicalTemplateId) blockers.push('The native AIIMS CRE timed-practice profiles are not fully configured or active.');
  if (isAhcSourceProfile && !nativePracticeEngine && !canonicalTemplateId) blockers.push('The native TypingSkillZone AHC timed-practice profiles are not fully configured or active.');
  if (isDelhiPoliceHcmSourceProfile && !nativePracticeEngine && !canonicalTemplateId) blockers.push('The native Delhi Police HCM English/Hindi timed-practice profiles are not fully configured or active.');
  const activationMode = nativePracticeEngine
    ? (isAhcSourceProfile ? 'native_ahc_typing' : isAiimsSourceProfile ? 'native_aiims_cre' : isDelhiPoliceHcmSourceProfile ? 'native_delhi_police_hcm' : 'native_timed_practice')
    : canonicalTemplateId ? 'canonical_template' : null;
  const sourceVerificationSatisfied = verificationStatus === 'verified' || ((nativeAhcPractice || nativeDelhiPoliceHcmPractice) && verificationStatus === 'provisional');
  const canActivate = sourceVerificationSatisfied && blockers.length === 0 && Boolean(activationMode);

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
    nativePracticeEngine,
    nativePracticeProfiles: Array.isArray(profile?.nativePracticeProfiles) ? profile.nativePracticeProfiles : [],
    practiceConfigurationVerified,
    activationMode,
    blockers,
    canActivate
  };
}

export function normalizeArSourceProfile(profile) {
  const config = readConfig(profile);
  const officialRules = readOfficialRules(profile);
  return {
    ...profile,
    ar_practice_configuration: config,
    official_rules: officialRules,
    practiceCompatibility: assessArPracticeCompatibility(profile)
  };
}

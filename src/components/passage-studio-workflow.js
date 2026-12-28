import { formatPassageText } from './passage-formatting.js';

export const PASSAGE_STUDIO_LIMITS = Object.freeze({
  sourceFiles: 500,
  sourcePassages: 500,
  profiles: 25,
  totalProfilePassages: 500,
  passagesPerImportChunk: 25,
  fileBytes: 8 * 1024 * 1024,
  archiveBytes: 50 * 1024 * 1024,
  expandedBytes: 200 * 1024 * 1024
});

function parseObject(value, label) {
  if (value == null || value === '') return {};
  if (typeof value === 'string') {
    try { value = JSON.parse(value); }
    catch { throw new Error(label + ' must contain valid JSON.'); }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(label + ' must be an object.');
  }
  return structuredClone(value);
}

export function resolveProfilePassageFormatter(profile) {
  const root = parseObject(profile.profile_configuration ?? profile.profileConfiguration, 'Profile configuration');
  const resolved = parseObject(profile.resolved_configuration ?? profile.resolvedConfiguration, 'Resolved profile configuration');
  const native = parseObject(resolved.native_exam_config, 'Native profile configuration');
  const aiims = parseObject(resolved.aiims_cre_config, 'AIIMS CRE profile configuration');
  const ahc = parseObject(resolved.ahc_typing_config, 'AHC profile configuration');
  const delhi = parseObject(resolved.delhi_police_hcm_config, 'Delhi Police HCM profile configuration');
  const upPolice = parseObject(resolved.up_police_typing_config, 'UP Police profile configuration');
  const formatter = root.passageFormatter ?? root.passage_formatter ?? root.passageStudio?.formatter ?? {};
  const nested = parseObject(formatter, 'Passage formatter configuration');
  const profileRules = [native, aiims, ahc, delhi, upPolice].find(rule => Array.isArray(rule.passageFormats) && rule.passageFormats.length) || {};
  const allowed = Array.isArray(nested.allowedFormats) && nested.allowedFormats.length
    ? nested.allowedFormats.map(value => String(value).toLowerCase())
    : Array.isArray(profileRules.passageFormats) && profileRules.passageFormats.length
      ? profileRules.passageFormats.map(value => String(value).toLowerCase())
      : null;
  const requestedFormat = String(nested.format ?? nested.defaultFormat ?? profile.passage_format ?? profile.passageFormat ?? 'continuous').toLowerCase();
  const format = allowed && !allowed.includes(requestedFormat) ? allowed[0] : requestedFormat;
  const formatterConfig = parseObject(nested.formatterConfig ?? nested.config ?? {}, 'Formatter settings');
  const resolvedFont = nested.fontFamily ?? profileRules.defaultFontFamily ?? (String(profile.language || '').toLowerCase() === 'hindi' ? 'mangal' : null);
  if (resolvedFont != null && formatterConfig.fontFamily == null) formatterConfig.fontFamily = resolvedFont;
  return { format, formatterConfig, allowedFormats: allowed, fontFamilyOptions: Array.isArray(profileRules.fontFamilyOptions) ? profileRules.fontFamilyOptions.map(value => String(value)) : [] };
}

function isActive(profile) {
  return profile && profile.active !== false && profile.is_active !== 0 && profile.status !== 'inactive' && profile.status !== 'archived';
}

/**
 * Fan one extracted source-passage queue out to multiple exact destination
 * profiles. Every destination gets its own formatter snapshot and retry ID.
 * The 500 limit is applied after fan-out to match the D1 checkpoint ceiling.
 */
export function fanOutPassageCandidates(candidates, profiles, selectedProfileIds, options = {}) {
  if (!Array.isArray(candidates) || candidates.length < 1) throw new Error('At least one extracted passage is required.');
  if (!Array.isArray(profiles)) throw new Error('Examination profiles must be supplied.');
  if (!Array.isArray(selectedProfileIds) || selectedProfileIds.length < 1) throw new Error('Select at least one destination profile.');
  const uniqueIds = [...new Set(selectedProfileIds.map(value => String(value)))];
  if (uniqueIds.length !== selectedProfileIds.length) throw new Error('A destination profile may only be selected once.');
  if (uniqueIds.length > PASSAGE_STUDIO_LIMITS.profiles) throw new Error('Select no more than ' + PASSAGE_STUDIO_LIMITS.profiles + ' destination profiles.');
  if (candidates.length > PASSAGE_STUDIO_LIMITS.sourcePassages) throw new Error('A source upload may contain no more than ' + PASSAGE_STUDIO_LIMITS.sourcePassages + ' passage candidates.');
  const total = candidates.length * uniqueIds.length;
  if (total > PASSAGE_STUDIO_LIMITS.totalProfilePassages) {
    throw new Error('This selection creates ' + total + ' profile-specific passages; the batch limit is ' + PASSAGE_STUDIO_LIMITS.totalProfilePassages + '. Select fewer profiles or split the source passages into smaller batches.');
  }
  const byId = new Map(profiles.filter(profile => profile && profile.id != null).map(profile => [String(profile.id), profile]));
  const destinations = uniqueIds.map(id => {
    const profile = byId.get(id);
    if (!isActive(profile)) throw new Error('A selected destination profile is missing or inactive.');
    if (!String(profile.language || '').trim()) throw new Error('Every selected profile must have a configured language.');
    return { profile, presentation: resolveProfilePassageFormatter(profile) };
  });
  const languages = new Set(destinations.map(({ profile }) => String(profile.language).trim().toLowerCase()));
  if (languages.size !== 1) throw new Error('Select profiles in one language per upload. English passages cannot be distributed to Hindi profiles without translation.');
  const expectedLanguage = [...languages][0];
  for (const [index, candidate] of candidates.entries()) {
    if (!candidate || typeof candidate !== 'object' || !String(candidate.sourceContent ?? candidate.originalContent ?? '').trim()) {
      throw new Error('Source passage ' + (index + 1) + ' has no extractable source text.');
    }
    const sourceLanguage = candidate.csvMetadata?.language ?? candidate.language;
    if (sourceLanguage && String(sourceLanguage).trim().toLowerCase() !== expectedLanguage) {
      throw new Error('Source passage ' + (index + 1) + ' language does not match the selected destination profiles.');
    }
  }
  const idFactory = options.idFactory ?? (() => globalThis.crypto?.randomUUID?.() ?? ('passage-' + Math.random().toString(36).slice(2) + Date.now().toString(36)));
  const previewProfileId = options.previewProfileId == null ? null : String(options.previewProfileId);
  const profileEdits = options.profileEdits ?? {};
  const result = new Map(destinations.map(({ profile }) => [String(profile.id), []]));
  candidates.forEach((candidate, baseIndex) => {
    candidate.profileClientIds ??= {};
    for (const { profile, presentation } of destinations) {
      const id = String(profile.id);
      candidate.profileClientIds[id] ??= idFactory();
      const edit = profileEdits[id]?.[baseIndex] ?? null;
      const sourceContent = String(candidate.sourceContent ?? candidate.originalContent ?? '');
      const passageText = String(candidate.passageText ?? candidate.contentForFormatting ?? candidate.examContent ?? sourceContent);
      const format = edit?.format ?? presentation.format;
      const formatterConfig = structuredClone(edit?.formatterConfig ?? presentation.formatterConfig);
      const examContent = edit?.examContent ?? formatPassageText(passageText, format, formatterConfig);
      result.get(id).push({
        ...candidate,
        clientFileId: candidate.profileClientIds[id],
        profileClientIds: { ...candidate.profileClientIds },
        targetExamId: profile.id,
        targetExamIds: [profile.id],
        profileName: String(profile.name || profile.code || 'Examination profile'),
        baseIndex,
        sourceContent,
        passageText,
        examContent,
        format,
        config: formatterConfig,
        formatterConfig
      });
    }
  });
  return {
    groups: destinations.map(({ profile }) => ({
      examId: profile.id,
      profileCode: String(profile.code || ''),
      profileName: String(profile.name || profile.code || ''),
      language: String(profile.language),
      items: result.get(String(profile.id))
    })),
    profileCount: destinations.length,
    sourcePassageCount: candidates.length,
    totalProfilePassages: total
  };
}

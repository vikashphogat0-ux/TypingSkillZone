/**
 * Pure policy layer for profile-aware Passage Studio batches.
 * No database writes or browser globals belong in this module.
 */
export const PASSAGE_BATCH_LIMITS = Object.freeze({
  profiles: 25,
  sourceFiles: 500,
  passageCandidates: 1000,
  fileBytes: 10 * 1024 * 1024,
  archiveBytes: 50 * 1024 * 1024,
  expandedBytes: 200 * 1024 * 1024,
  passagesPerImportChunk: 25
});

function normalized(value) {
  return String(value ?? '').trim().toLowerCase();
}

function cloneConfig(value) {
  if (value == null || value === '') return {};
  if (typeof value === 'string') {
    try { value = JSON.parse(value); }
    catch { throw new Error('Profile formatter configuration is not valid JSON.'); }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Profile formatter configuration must be an object.');
  }
  return structuredClone(value);
}

/**
 * Resolves each source file to one exact active profile and snapshots that
 * profile's own configuration. It deliberately refuses fuzzy name matching.
 */
export function resolvePassageBatch(files, profiles, options = {}) {
  if (!Array.isArray(files) || files.length < 1) throw new Error('At least one source file is required.');
  if (files.length > PASSAGE_BATCH_LIMITS.sourceFiles) {
    throw new Error('A batch may contain at most ' + PASSAGE_BATCH_LIMITS.sourceFiles + ' source files.');
  }
  if (!Array.isArray(profiles)) throw new Error('Examination profiles must be supplied.');
  const byId = new Map();
  const byCode = new Map();
  for (const profile of profiles) {
    if (!profile || profile.id == null || !String(profile.code ?? '').trim()) continue;
    const id = String(profile.id);
    const code = normalized(profile.code);
    if (byId.has(id) || byCode.has(code)) throw new Error('Examination profile identifiers and codes must be unique.');
    byId.set(id, profile);
    byCode.set(code, profile);
  }

  const groups = new Map();
  let candidates = 0;
  const resolved = files.map((file, index) => {
    if (!file || typeof file !== 'object') throw new Error('Source item ' + (index + 1) + ' is invalid.');
    const profile = file.examId != null
      ? byId.get(String(file.examId))
      : byCode.get(normalized(file.profileCode));
    if (!profile || profile.active === false || profile.status === 'inactive') {
      throw new Error('Source item ' + (index + 1) + ' must map to an exact active examination profile.');
    }
    const language = normalized(profile.language);
    if (!language || (file.language && normalized(file.language) !== language)) {
      throw new Error('Source item ' + (index + 1) + ' has a language that does not match its examination profile.');
    }
    const size = Number(file.sizeBytes ?? 0);
    if (!Number.isFinite(size) || size < 0 || size > PASSAGE_BATCH_LIMITS.fileBytes) {
      throw new Error('Source item ' + (index + 1) + ' exceeds the 10 MB file limit or has an invalid size.');
    }
    const candidateCount = Number(file.candidateCount ?? 1);
    if (!Number.isInteger(candidateCount) || candidateCount < 1) {
      throw new Error('Source item ' + (index + 1) + ' has an invalid passage candidate count.');
    }
    candidates += candidateCount;
    if (candidates > PASSAGE_BATCH_LIMITS.passageCandidates) {
      throw new Error('A batch may contain at most ' + PASSAGE_BATCH_LIMITS.passageCandidates + ' passage candidates.');
    }
    const key = String(profile.id);
    if (!groups.has(key)) {
      groups.set(key, {
        examId: profile.id,
        profileCode: String(profile.code),
        profileName: String(profile.name || profile.code),
        language: String(profile.language),
        formatterConfig: cloneConfig(profile.profile_configuration ?? profile.formatterConfig),
        files: []
      });
    }
    const group = groups.get(key);
    group.files.push({ ...file, examId: profile.id, profileCode: String(profile.code), language: String(profile.language) });
    return { index, examId: profile.id, profileCode: String(profile.code), candidateCount };
  });

  if (groups.size > PASSAGE_BATCH_LIMITS.profiles) {
    throw new Error('A batch may target at most ' + PASSAGE_BATCH_LIMITS.profiles + ' examination profiles.');
  }
  const archiveBytes = Number(options.archiveBytes ?? 0);
  if (!Number.isFinite(archiveBytes) || archiveBytes < 0 || archiveBytes > PASSAGE_BATCH_LIMITS.archiveBytes) {
    throw new Error('ZIP archive exceeds the 50 MB limit.');
  }
  const expandedBytes = Number(options.expandedBytes ?? files.reduce((sum, file) => sum + Number(file.sizeBytes ?? 0), 0));
  if (!Number.isFinite(expandedBytes) || expandedBytes < 0 || expandedBytes > PASSAGE_BATCH_LIMITS.expandedBytes) {
    throw new Error('Expanded batch contents exceed the 200 MB limit.');
  }
  return {
    files: resolved,
    groups: [...groups.values()],
    profileCount: groups.size,
    sourceFileCount: files.length,
    passageCandidateCount: candidates
  };
}

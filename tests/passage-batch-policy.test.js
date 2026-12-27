import test from 'node:test';
import assert from 'node:assert/strict';
import { PASSAGE_BATCH_LIMITS, resolvePassageBatch } from '../src/components/passage-batch-policy.js';

const profiles = [
  { id: 11, code: 'AIIMS_LDC_EN', name: 'AIIMS CRE LDC English', language: 'English', profile_configuration: '{"fontFamily":"ibm-plex-mono","format":"paragraph"}' },
  { id: 12, code: 'AIIMS_DEO_EN', name: 'AIIMS CRE DEO English', language: 'English', profile_configuration: { fontFamily: 'arial', format: 'continuous' } }
];

test('batch groups files by exact profile and keeps independent configuration snapshots', () => {
  const result = resolvePassageBatch([
    { profileCode: 'AIIMS_LDC_EN', filename: 'a.docx', candidateCount: 2 },
    { examId: 12, filename: 'b.pdf', candidateCount: 1 }
  ], profiles);
  assert.equal(result.profileCount, 2);
  assert.equal(result.sourceFileCount, 2);
  assert.equal(result.passageCandidateCount, 3);
  assert.equal(result.groups[0].formatterConfig.fontFamily, 'ibm-plex-mono');
  assert.equal(result.groups[1].formatterConfig.fontFamily, 'arial');
  assert.notEqual(result.groups[0].formatterConfig, result.groups[1].formatterConfig);
});

test('profile configuration snapshots cannot mutate the source profile configuration', () => {
  const source = { id: 12, code: 'AIIMS_DEO_EN', language: 'English', profile_configuration: { nested: { fontSize: 12 } } };
  const result = resolvePassageBatch([{ examId: 12 }], [source]);
  result.groups[0].formatterConfig.nested.fontSize = 16;
  assert.equal(source.profile_configuration.nested.fontSize, 12);
});

test('unknown, inactive and language-mismatched profiles fail closed', () => {
  assert.throws(() => resolvePassageBatch([{ profileCode: 'UNKNOWN' }], profiles), /exact active examination profile/);
  assert.throws(() => resolvePassageBatch([{ examId: 11 }], [{ ...profiles[0], active: false }]), /exact active examination profile/);
  assert.throws(() => resolvePassageBatch([{ examId: 11, language: 'Hindi' }], profiles), /language/);
});

test('batch limits reject oversized files, candidate counts and expanded archives', () => {
  assert.equal(PASSAGE_BATCH_LIMITS.sourceFiles, 500);
  assert.equal(PASSAGE_BATCH_LIMITS.passageCandidates, 1000);
  assert.throws(() => resolvePassageBatch([{ examId: 11, sizeBytes: 10 * 1024 * 1024 + 1 }], profiles), /10 MB/);
  assert.throws(() => resolvePassageBatch([{ examId: 11, candidateCount: 1001 }], profiles), /1000 passage candidates/);
  assert.throws(() => resolvePassageBatch([{ examId: 11 }], profiles, { expandedBytes: 200 * 1024 * 1024 + 1 }), /200 MB/);
  assert.throws(() => resolvePassageBatch([{ examId: 11 }], profiles, { archiveBytes: 50 * 1024 * 1024 + 1 }), /50 MB/);
  assert.throws(() => resolvePassageBatch([{ examId: 11, sizeBytes: 150 * 1024 * 1024 }, { examId: 11, sizeBytes: 60 * 1024 * 1024 }], profiles), /200 MB/);
});

test('profile and source-file ceilings are enforced before grouping', () => {
  const manyProfiles = Array.from({ length: 26 }, (_, index) => ({
    id: 100 + index, code: 'PROFILE_' + index, name: 'Profile ' + index, language: 'English'
  }));
  assert.throws(() => resolvePassageBatch(
    manyProfiles.map(profile => ({ examId: profile.id })), manyProfiles
  ), /25 examination profiles/);
  assert.throws(() => resolvePassageBatch(
    Array.from({ length: 501 }, () => ({ examId: 11 })), profiles
  ), /500 source files/);
  assert.throws(() => resolvePassageBatch([
    { examId: 11, candidateCount: 600 }, { examId: 12, candidateCount: 401 }
  ], profiles), /1000 passage candidates/);
});

test('duplicate profile IDs or codes are rejected rather than ambiguously resolved', () => {
  assert.throws(() => resolvePassageBatch([{ examId: 11 }], [profiles[0], { ...profiles[1], code: profiles[0].code }]), /must be unique/);
});

test('per-file identity is retained in its resolved profile group', () => {
  const result = resolvePassageBatch([{ examId: 11, filename: 'source.txt' }], profiles);
  assert.equal(result.groups[0].files[0].examId, 11);
  assert.equal(result.groups[0].files[0].profileCode, 'AIIMS_LDC_EN');
  assert.equal(result.groups[0].files[0].language, 'English');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { fanOutPassageCandidates, PASSAGE_STUDIO_LIMITS } from '../src/components/passage-studio-workflow.js';

const profiles = [
  { id: 11, code: 'SSC_EN', name: 'SSC English', language: 'English', profile_configuration: JSON.stringify({ passageFormatter: { format: 'paragraph', formatterConfig: { paragraphSeparator: 'double', fontFamily: 'arial' } } }) },
  { id: 12, code: 'CAPF_EN', name: 'CAPF English', language: 'English', profile_configuration: { passageFormatter: { format: 'continuous', formatterConfig: { fontFamily: 'times-new-roman' } } } },
  { id: 13, code: 'SSC_HI', name: 'SSC Hindi', language: 'Hindi', profile_configuration: { passageFormatter: { format: 'paragraph' } } }
];
const candidates = [
  { filename: 'source.txt', sourceContent: 'First paragraph.\n\nSecond paragraph.', title: 'Passage 1' }
];

test('one source passage fans out to selected profiles with independent formatting', () => {
  const result = fanOutPassageCandidates(candidates, profiles, [11, 12], { idFactory: (() => { let n = 0; return () => 'stable-' + (++n); })() });
  assert.equal(result.profileCount, 2);
  assert.equal(result.totalProfilePassages, 2);
  assert.equal(result.groups[0].items[0].format, 'paragraph');
  assert.equal(result.groups[0].items[0].examContent, 'First paragraph.\n\nSecond paragraph.');
  assert.equal(result.groups[0].items[0].formatterConfig.fontFamily, 'arial');
  assert.equal(result.groups[1].items[0].format, 'continuous');
  assert.equal(result.groups[1].items[0].examContent, 'First paragraph. Second paragraph.');
  assert.equal(result.groups[1].items[0].formatterConfig.fontFamily, 'times-new-roman');
});

test('profile-specific retry IDs remain stable across repeated fan-out calls', () => {
  let next = 0;
  const options = { idFactory: () => 'retry-' + (++next) };
  const first = fanOutPassageCandidates(candidates, profiles, [11, 12], options);
  const second = fanOutPassageCandidates(candidates, profiles, [11, 12], options);
  assert.equal(first.groups[0].items[0].clientFileId, second.groups[0].items[0].clientFileId);
  assert.equal(first.groups[1].items[0].clientFileId, second.groups[1].items[0].clientFileId);
  assert.notEqual(first.groups[0].items[0].clientFileId, first.groups[1].items[0].clientFileId);
});

test('active preview edits apply only to the matching destination profile', () => {
  const result = fanOutPassageCandidates(candidates, profiles, [11, 12], {
    idFactory: () => 'id',
    profileEdits: { 12: [{ format: 'paragraph', formatterConfig: { paragraphSeparator: 'single' }, examContent: 'Preview edit' }] }
  });
  assert.equal(result.groups[0].items[0].examContent, 'First paragraph.\n\nSecond paragraph.');
  assert.equal(result.groups[1].items[0].examContent, 'Preview edit');
  assert.equal(result.groups[1].items[0].formatterConfig.paragraphSeparator, 'single');
});

test('mixed-language and inactive profile selections fail closed', () => {
  assert.throws(() => fanOutPassageCandidates(candidates, profiles, [11, 13]), /one language/);
  assert.throws(() => fanOutPassageCandidates(candidates, [{ ...profiles[0], active: false }], [11]), /missing or inactive/);
});

test('the 500 ceiling is applied to total profile-specific passage records', () => {
  assert.equal(PASSAGE_STUDIO_LIMITS.totalProfilePassages, 500);
  assert.throws(() => fanOutPassageCandidates(
    Array.from({ length: 167 }, () => ({ sourceContent: 'A'.repeat(50) })),
    profiles, [11, 12, 13]
  ), /batch limit is 500/);
  const accepted = fanOutPassageCandidates(
    Array.from({ length: 500 }, () => ({ sourceContent: 'A'.repeat(50) })),
    profiles, [11], { idFactory: (() => { let n = 0; return () => 'id-' + (++n); })() }
  );
  assert.equal(accepted.totalProfilePassages, 500);
});


test('profile formatter uses extracted passage body while retaining original source separately', () => {
  const profiles = [{ id: 1, name: 'English profile', code: 'SSC_TEST', language: 'English', status: 'active', profile_configuration: { passageFormatter: { format: 'continuous' } } }];
  const candidate = { sourceContent: 'HEADER\n\nPASSAGE BODY', passageText: 'PASSAGE BODY', examContent: 'initially formatted', filename: 'source.txt' };
  const result = fanOutPassageCandidates([candidate], profiles, [1], { idFactory: () => 'stable-id' });
  assert.equal(result.groups[0].items[0].sourceContent, 'HEADER\n\nPASSAGE BODY');
  assert.equal(result.groups[0].items[0].passageText, 'PASSAGE BODY');
  assert.equal(result.groups[0].items[0].examContent, 'PASSAGE BODY');
});


test('resolved exam-profile rules constrain the default format and font before fan-out', () => {
  const profiles = [{
    id: 9, name: 'AIIMS CRE English', code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_EN', language: 'English',
    status: 'active', passage_format: 'continuous',
    resolved_configuration: { aiims_cre_config: { passageFormats: ['paragraph', 'tabbed'] } }
  }];
  const result = fanOutPassageCandidates([{ sourceContent: 'A clean passage body with enough content for formatter testing.', passageText: 'A clean passage body with enough content for formatter testing.' }], profiles, [9], { idFactory: () => 'aiims-id' });
  assert.equal(result.groups[0].items[0].format, 'paragraph');
  const hindiProfiles = [{ id: 10, name: 'Hindi profile', code: 'AIIMS_CRE_TEST_HI', language: 'Hindi', status: 'active', resolved_configuration: { aiims_cre_config: { passageFormats: ['paragraph'] } } }];
  const hindi = fanOutPassageCandidates([{ sourceContent: 'यह हिंदी अभ्यास के लिए पर्याप्त लंबा अनुच्छेद है।', passageText: 'यह हिंदी अभ्यास के लिए पर्याप्त लंबा अनुच्छेद है।' }], hindiProfiles, [10], { idFactory: () => 'hindi-id' });
  assert.equal(hindi.groups[0].items[0].config.fontFamily, 'mangal');
});

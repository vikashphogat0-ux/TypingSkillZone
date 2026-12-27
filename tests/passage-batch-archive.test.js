import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePassageManifest, resolveArchiveProfile } from '../src/components/passage-batch-archive.js';

const profiles = [
  { id: 7, code: 'AIIMS_LDC_EN', active: true },
  { id: 8, code: 'AHC_RO_ARO_EN', active: true }
];

test('CSV manifest supports quoted paths and exact profile codes', () => {
  const map = parsePassageManifest('filename,profile_code\n"AIIMS CRE/file, 01.txt",AIIMS_LDC_EN\nfolder/aro.txt,AHC_RO_ARO_EN');
  assert.equal(map.get('aiims cre/file, 01.txt'), 'AIIMS_LDC_EN');
  assert.equal(map.get('folder/aro.txt'), 'AHC_RO_ARO_EN');
});

test('CSV manifest rejects missing columns and duplicate file paths', () => {
  assert.throws(() => parsePassageManifest('filename,title\na.txt,Passage'), /profile_code/);
  assert.throws(() => parsePassageManifest('filename,profile_code\na.txt,AIIMS_LDC_EN\na.txt,AHC_RO_ARO_EN'), /duplicate filename/);
});

test('folder and manifest mappings require exact active profile codes', () => {
  const file = { name: '01.txt', relativePath: 'AIIMS_LDC_EN/01.txt', folderProfileCode: 'AIIMS_LDC_EN' };
  assert.deepEqual(resolveArchiveProfile(file, null, profiles), {
    examId: 7, profileCode: 'AIIMS_LDC_EN', needsManualAssignment: false
  });
  assert.equal(resolveArchiveProfile({ name: 'x.txt' }, null, profiles).needsManualAssignment, true);
  assert.equal(resolveArchiveProfile({ name: 'x.txt' }, new Map([['x.txt','UNKNOWN']]), profiles).needsManualAssignment, true);
});

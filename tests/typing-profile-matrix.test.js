import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPROVED_NATIVE_EXAM_PROFILE_CODES,
  NATIVE_EXAM_PROFILES,
  getNativeExamProfile
} from '../src/native-exam-profiles.js';
import { AIIMS_CRE_PROFILES, getAiimsCreProfile } from '../src/aiims-cre-config.js';
import { AHC_TYPING_PROFILES, getAhcTypingProfile } from '../src/ahc-typing-config.js';
import { DELHI_POLICE_HCM_PROFILES, getDelhiPoliceHcmProfile } from '../src/delhi-police-hcm-config.js';
import { UP_POLICE_TYPING_PROFILES, getUpPoliceTypingProfile } from '../src/up-police-typing-config.js';

const profileGroups = [
  ['AIIMS CRE', AIIMS_CRE_PROFILES, getAiimsCreProfile],
  ['AHC', AHC_TYPING_PROFILES, getAhcTypingProfile],
  ['Delhi Police HCM', DELHI_POLICE_HCM_PROFILES, getDelhiPoliceHcmProfile],
  ['UP Police', UP_POLICE_TYPING_PROFILES, getUpPoliceTypingProfile],
  ['Native SSC / RRB / CAPF', Object.fromEntries(APPROVED_NATIVE_EXAM_PROFILE_CODES.map(code => [code, code])), getNativeExamProfile]
];

test('approved seven-group catalogue contains exactly 41 unique profile codes', () => {
  const codes = profileGroups.flatMap(([, profiles]) => Object.keys(profiles));
  assert.equal(codes.length, 41);
  assert.equal(new Set(codes).size, 41);
  assert.equal(Object.keys(AIIMS_CRE_PROFILES).length, 3);
  assert.equal(Object.keys(AHC_TYPING_PROFILES).length, 6);
  assert.equal(Object.keys(DELHI_POLICE_HCM_PROFILES).length, 2);
  assert.equal(Object.keys(UP_POLICE_TYPING_PROFILES).length, 7);
  assert.equal(APPROVED_NATIVE_EXAM_PROFILE_CODES.length, 23);
  assert.equal(Object.keys(NATIVE_EXAM_PROFILES).length, 23);
});

test('every approved profile resolves to a complete, positive-duration typing configuration', () => {
  for (const [group, profiles, resolver] of profileGroups) {
    for (const code of Object.keys(profiles)) {
      const profile = resolver(code);
      assert.ok(profile, group + ': ' + code + ' must resolve');
      if (profile.code) assert.equal(String(profile.code).toUpperCase(), code, group + ': resolver identity must match ' + code);
      assert.ok(Number.isFinite(Number(profile.durationSeconds)) && Number(profile.durationSeconds) > 0,
        group + ': ' + code + ' must have a positive duration');
      assert.ok(['screen-to-screen', 'paper-to-screen'].includes(profile.inputMode),
        group + ': ' + code + ' must define a supported input mode');
      assert.ok(Array.isArray(profile.keyboardOptions),
        group + ': ' + code + ' must define keyboard options');
      assert.ok(typeof profile.backspaceAllowed === 'boolean' || typeof profile.backspaceRule === 'string',
        group + ': ' + code + ' must define Backspace behaviour');
      assert.equal(typeof profile.deleteAllowed, 'boolean',
        group + ': ' + code + ' must define Delete behaviour');
      assert.equal(typeof profile.arrowKeysAllowed, 'boolean',
        group + ': ' + code + ' must define arrow-key behaviour');
      assert.equal(typeof profile.pasteDisabled, 'boolean',
        group + ': ' + code + ' must define paste behaviour');
      if (Array.isArray(profile.inputModeOptions)) {
        assert.ok(profile.inputModeOptions.includes(profile.inputMode),
          group + ': ' + code + ' default input mode must be in its allowed modes');
      }
      assert.equal(typeof profile.practiceOnly, 'boolean',
        group + ': ' + code + ' must state whether its qualification is practice-only');
      assert.ok(typeof profile.scoringStrategy === 'string' && profile.scoringStrategy.length > 0,
        group + ': ' + code + ' must define a scoring strategy');
    }
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTyping } from '../src/typing-evaluator.js';
import { evaluateNativeExamTyping, getNativeExamProfile } from '../src/native-exam-profiles.js';

test('both approved joint CAPF HCM language profiles resolve and use the shared excess-error formula', () => {
  for (const language of ['EN', 'HI']) {
    const profile = getNativeExamProfile('CAPF_JOINT_HCM_' + language);
    assert.ok(profile, 'joint CAPF ' + language + ' profile must resolve');
    assert.equal(profile.scoringStrategy, 'capf_joint_hcm_v1');
    assert.equal(profile.practiceOnly, true);
    assert.equal(profile.durationSeconds, 600);
  }
});

test('joint CAPF HCM counts every affected word as a full mistake and applies the excess-error penalty', () => {
  const profile = getNativeExamProfile('CAPF_JOINT_HCM_EN');
  const typedText = 'The quik brown fox';
  const analysis = analyzeTyping('The quick brown fox', typedText);
  const result = evaluateNativeExamTyping({ analysis, typedText, durationSeconds: 600, profile });
  assert.equal(result.scoringStrategy, 'capf_joint_hcm_v1');
  assert.equal(result.rawErrors, 1);
  assert.equal(result.fullMistakes, 1);
  assert.equal(result.halfMistakes, 0);
  assert.equal(result.penaltyWords, 8);
  assert.equal(result.practiceOnly, true);
});

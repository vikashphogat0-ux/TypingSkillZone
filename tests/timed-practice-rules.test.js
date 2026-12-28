import test from 'node:test';
import assert from 'node:assert/strict';
import { validateConfiguredTimedPracticePassage } from '../src/timed-practice-rules.js';
import { getInputModeForDisplayMode, resolvePracticeDisplayMode } from '../src/practice-profile-policy.js';

const exam = config => ({ profile_configuration: JSON.stringify({ timed_practice: config }) });

test('highlighted presentation is separate from the screen-to-screen input policy', () => {
  const highlightedAiims = {
    code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_EN',
    profile_configuration: JSON.stringify({ aiims_cre_config: { wordHighlightingEnabled: true } })
  };
  const paperOnlyDelhi = { code: 'DELHI_POLICE_HCM_EN' };

  assert.equal(resolvePracticeDisplayMode(highlightedAiims), 'highlighted');
  assert.equal(getInputModeForDisplayMode('highlighted'), 'screen-to-screen');
  assert.equal(resolvePracticeDisplayMode(highlightedAiims, 'paper-to-screen'), 'screen-to-screen');
  assert.equal(resolvePracticeDisplayMode(paperOnlyDelhi, 'highlighted'), 'paper-to-screen');
  assert.equal(resolvePracticeDisplayMode(paperOnlyDelhi, 'screen-to-screen'), 'paper-to-screen');
  assert.equal(getInputModeForDisplayMode('unknown'), null);
});

test('generic timed-practice rules allow a compatible published passage', () => {
  assert.equal(validateConfiguredTimedPracticePassage(
    exam({ allowedFormats: ['paragraph', 'tabbed'], minimumWords: 5 }),
    'one two three four five six', 'paragraph', {}
  ), null);
});

test('generic timed-practice rules reject unsupported passage formats', () => {
  assert.match(validateConfiguredTimedPracticePassage(
    exam({ allowedFormats: ['paragraph'] }), 'some text', 'continuous', {}
  ), /does not support the selected passage format/);
});

test('generic timed-practice rules enforce both minimum words and keystrokes', () => {
  assert.match(validateConfiguredTimedPracticePassage(
    exam({ minimumWords: 10 }), 'only three words', 'paragraph', {}
  ), /requires at least 10 words/);
  assert.match(validateConfiguredTimedPracticePassage(
    exam({ minimumKeystrokes: 25 }), 'short text', 'paragraph', {}
  ), /requires at least 25 keystrokes/);
});

test('generic timed-practice rules enforce a configured font family', () => {
  const profile = exam({ requiredFontFamily: 'mangal' });
  assert.match(validateConfiguredTimedPracticePassage(profile, 'enough text', 'paragraph', { fontFamily: 'auto' }), /requires the mangal font/);
  assert.equal(validateConfiguredTimedPracticePassage(profile, 'enough text', 'paragraph', { fontFamily: 'mangal' }), null);
});

-- Reconcile UP Police profile metadata with the controlling notices.
-- The Computer Operator Grade-A procedure specifies 15-minute tests and approximate
-- passage sizes of 500 English / 400 Hindi words with full/half mistake scoring.
-- The December 2026 SI/ASI notice specifies speed and 85% accuracy but says the
-- Board will prescribe the detailed typing procedure separately. Do not invent
-- passage targets for SI Confidential, ASI Clerk or ASI Accounts.
-- Backspace is not prescribed in these notices; keep it disabled only as a
-- simulator default, not as a claimed official exam restriction.

UPDATE examinations
SET profile_configuration = json_set(
  profile_configuration,
  '$.up_police_typing_config.targetWords', 500,
  '$.up_police_typing_config.scoringStrategy', 'up_police_full_half_v1',
  '$.up_police_typing_config.practiceOnly', json('false'),
  '$.up_police_typing_config.keyboardOptions', json('["Unicode Inscript"]'),
  '$.up_police_typing_config.defaultKeyboard', 'Unicode Inscript',
  '$.up_police_typing_config.backspaceAllowed', json('false')
),
backspace_allowed = 0
WHERE code = 'UP_POLICE_COMPUTER_OPERATOR_EN'
  AND status = 'active'
  AND json_valid(profile_configuration);

UPDATE examinations
SET profile_configuration = json_set(
  profile_configuration,
  '$.up_police_typing_config.targetWords', 400,
  '$.up_police_typing_config.scoringStrategy', 'up_police_full_half_v1',
  '$.up_police_typing_config.practiceOnly', json('false'),
  '$.up_police_typing_config.backspaceAllowed', json('false')
),
backspace_allowed = 0
WHERE code = 'UP_POLICE_COMPUTER_OPERATOR_HI'
  AND status = 'active'
  AND json_valid(profile_configuration);

UPDATE examinations
SET profile_configuration = json_set(
  profile_configuration,
  '$.up_police_typing_config.targetWords', json('null'),
  '$.up_police_typing_config.scoringStrategy', 'up_police_provisional_word_accuracy_v1',
  '$.up_police_typing_config.practiceOnly', json('true'),
  '$.up_police_typing_config.backspaceAllowed', json('false'),
  '$.up_police_typing_config.retypeAllowed', json('false')
),
backspace_allowed = 0
WHERE code IN (
  'UP_POLICE_SI_CONFIDENTIAL_EN',
  'UP_POLICE_SI_CONFIDENTIAL_HI',
  'UP_POLICE_ASI_CLERK_EN',
  'UP_POLICE_ASI_CLERK_HI',
  'UP_POLICE_ASI_ACCOUNTANT_HI'
)
  AND status = 'active'
  AND json_valid(profile_configuration);

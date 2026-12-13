-- Register the existing Delhi Police HCM source profiles with the native
-- TypingSkillZone practice engine, following the AIIMS CRE / AHC source-profile flow.
-- Existing Delhi Police group memberships are preserved. Official-notice verification
-- remains pending; only the user-supplied practice configuration is marked verified.
-- No passages, students, sessions, results or existing source memberships are changed.

-- Preserve the imported AR Typing Platform settings and guide metadata before
-- applying the native TypingSkillZone practice configuration. The original source
-- configuration remains recoverable from source_notes after this migration.
UPDATE exam_source_profiles
SET source_notes = json_patch(
  COALESCE(source_notes, '{}'),
  json_object(
    'source_platform_ar_practice_configuration_before_native_hcm',
      CASE WHEN json_valid(ar_practice_configuration) THEN json(ar_practice_configuration) ELSE ar_practice_configuration END,
    'source_platform_official_rules_before_native_hcm',
      CASE WHEN json_valid(official_rules) THEN json(official_rules) ELSE official_rules END
  )
)
WHERE source_profile_slug IN (
  'delhi-police-hcm-english-typing-skill-test',
  'delhi-police-hcm-hindi-typing-skill-test'
)
AND json_type(COALESCE(source_notes, '{}'), '$.source_platform_ar_practice_configuration_before_native_hcm') IS NULL;

UPDATE exam_source_profiles
SET
  title = 'Delhi Police HCM English Typing Skill Test',
  language = 'English',
  ar_practice_configuration = '{
    "duration":"00:10:00",
    "passage_quantity":400,
    "passage_unit":"words",
    "scoring_unit":"words",
    "display_mode":"unhighlighted",
    "keyboard_layout_and_font":"English keyboard layout is not specifically prescribed in the supplied TypingSkillZone practice configuration.",
    "backspace_rule":"full",
    "scoring_formula":"Gross WPM = typed words / 10 minutes; Net WPM = max(0, Gross WPM - whole-word errors); marks are assigned by the configured net-WPM slabs.",
    "marks_based":true,
    "maximum_marks":25,
    "minimum_marks":10,
    "target_words":400,
    "target_speed_wpm":30,
    "minimum_net_wpm":30,
    "input_mode":"paper-to-screen",
    "error_limit_percentage":null,
    "error_relaxation_policy":"No automatic error relaxation is specified. Each detected whole-word error deducts one WPM.",
    "full_half_ignored_errors":"One affected whole word counts as one full error; no half-error scoring is used.",
    "passage_format":"continuous, paragraph or tabbed",
    "passage_formats":["normal","continuous","paragraph","tabbed"],
    "paragraphs_enabled":true,
    "retyping_required":false,
    "error_penalty_wpm":1,
    "minimum_keystrokes":2000,
    "source_verification":"pending_official_notice",
    "practice_configuration_status":"verified"
  }',
  official_rules = json_patch(COALESCE(official_rules, '{}'), json_object(
    'status','pending_official_notice',
    'authority_post','Delhi Police Head Constable (Ministerial)',
    'source_url','https://www.delhipolice.gov.in/',
    'verification_scope','The native TypingSkillZone practice configuration is based on user-supplied rules. Official recruitment-cycle notification and detailed typing instructions have not yet been checked.',
    'practice_configuration_status','verified',
    'practice_configuration_note','User-supplied TypingSkillZone simulator settings; not represented as officially verified recruitment rules.'
  )),
  verification_status = 'provisional',
  source_notes = json_patch(COALESCE(source_notes, '{}'),
    '{"practice_brand":"TypingSkillZone","practice_configuration_status":"verified","practice_configuration_note":"User-supplied Delhi Police HCM practice configuration; official recruitment-cycle notice verification remains pending.","native_profile_codes":["DELHI_POLICE_HCM_EN"],"parent_exam_authority":"Delhi Police","official_notice_verification":"pending"}'),
  updated_at = CURRENT_TIMESTAMP
WHERE id = '75b54f21-7780-4788-8457-c2615e9e7a0c'
  AND source_profile_slug = 'delhi-police-hcm-english-typing-skill-test';

UPDATE exam_source_profiles
SET
  title = 'Delhi Police HCM Hindi Typing Skill Test',
  language = 'Hindi - Mangal Inscript / Remington GAIL / Kruti Dev',
  ar_practice_configuration = '{
    "duration":"00:10:00",
    "passage_quantity":350,
    "passage_unit":"words",
    "scoring_unit":"words",
    "display_mode":"unhighlighted",
    "keyboard_layout_and_font":"User-supplied TypingSkillZone practice options: Mangal Inscript, Remington GAIL and Kruti Dev. Confirm permitted layout for the applicable recruitment cycle.",
    "backspace_rule":"full",
    "scoring_formula":"Gross WPM = typed words / 10 minutes; Net WPM = max(0, Gross WPM - whole-word errors); marks are assigned by the configured net-WPM slabs.",
    "marks_based":true,
    "maximum_marks":25,
    "minimum_marks":10,
    "target_words":350,
    "target_speed_wpm":25,
    "minimum_net_wpm":25,
    "input_mode":"paper-to-screen",
    "error_limit_percentage":null,
    "error_relaxation_policy":"No automatic error relaxation is specified. Each detected whole-word error deducts one WPM.",
    "full_half_ignored_errors":"One affected whole word counts as one full error; no half-error scoring is used.",
    "passage_format":"continuous, paragraph or tabbed",
    "passage_formats":["normal","continuous","paragraph","tabbed"],
    "paragraphs_enabled":true,
    "retyping_required":false,
    "error_penalty_wpm":1,
    "minimum_keystrokes":1750,
    "source_verification":"pending_official_notice",
    "practice_configuration_status":"verified"
  }',
  official_rules = json_patch(COALESCE(official_rules, '{}'), json_object(
    'status','pending_official_notice',
    'authority_post','Delhi Police Head Constable (Ministerial)',
    'source_url','https://www.delhipolice.gov.in/',
    'verification_scope','The native TypingSkillZone practice configuration is based on user-supplied rules. Official recruitment-cycle notification and language-specific keyboard instructions have not yet been checked.',
    'practice_configuration_status','verified',
    'practice_configuration_note','User-supplied TypingSkillZone simulator settings; not represented as officially verified recruitment rules.'
  )),
  verification_status = 'provisional',
  source_notes = json_patch(COALESCE(source_notes, '{}'),
    '{"practice_brand":"TypingSkillZone","practice_configuration_status":"verified","practice_configuration_note":"User-supplied Delhi Police HCM practice configuration; official recruitment-cycle notice verification remains pending.","native_profile_codes":["DELHI_POLICE_HCM_HI"],"parent_exam_authority":"Delhi Police","official_notice_verification":"pending"}'),
  updated_at = CURRENT_TIMESTAMP
WHERE id = 'a6a13260-4175-4122-b252-a84431433239'
  AND source_profile_slug = 'delhi-police-hcm-hindi-typing-skill-test';

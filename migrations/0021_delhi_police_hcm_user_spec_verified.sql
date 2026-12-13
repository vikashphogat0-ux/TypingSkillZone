-- Finalize Delhi Police HCM against the user's supplied TypingSkillZone simulator specification.
-- "verified" here means verified against the user-defined practice rules, not an official recruitment certification.
-- This migration is additive/update-only and preserves the original source configuration archive.

UPDATE examinations
SET
  keyboard = CASE code
    WHEN 'DELHI_POLICE_HCM_HI' THEN 'Mangal Inscript / Remington GAIL / Kruti Dev 010'
    ELSE keyboard
  END,
  description = CASE code
    WHEN 'DELHI_POLICE_HCM_EN' THEN '10-minute paper-to-screen practice. Minimum passage: 400 words and 2,000 keystrokes. Gross WPM = (total keystrokes / 5) / 10; net WPM = gross WPM minus whole-word mistakes. Marks: 30=10, 31-35=12, 36-40=15, 41-45=18, 46-50=21, above 50=25.'
    WHEN 'DELHI_POLICE_HCM_HI' THEN '10-minute paper-to-screen practice. Minimum passage: 350 words and 1,750 keystrokes. Gross WPM = (total keystrokes / 5) / 10; net WPM = gross WPM minus whole-word mistakes. Hindi keyboard options: Mangal Inscript, Remington GAIL, Kruti Dev 010. Marks: 25=10, 26-30=12, 31-35=15, 36-40=18, 41-45=21, above 45=25.'
    ELSE description
  END,
  profile_configuration = json_set(
    COALESCE(profile_configuration, '{}'),
    '$.delhi_police_hcm_config.minimumKeystrokes',
      CASE code WHEN 'DELHI_POLICE_HCM_EN' THEN 2000 ELSE 1750 END,
    '$.delhi_police_hcm_config.grossWpmFormula', '(total keystrokes / 5) / 10',
    '$.delhi_police_hcm_config.netWpmFormula', 'gross WPM - whole-word error count',
    '$.delhi_police_hcm_config.errorCountingUnit', 'affected whole word',
    '$.delhi_police_hcm_config.errorCategories',
      json('["omissions","substitutions","extra words","punctuation","capitalization","spacing and gaps","paragraph errors"]'),
    '$.delhi_police_hcm_config.errorDisplayDuringTest', 'hidden',
    '$.delhi_police_hcm_config.keyboardOptions',
      CASE code
        WHEN 'DELHI_POLICE_HCM_HI' THEN json('["Mangal Inscript","Remington GAIL","Kruti Dev 010"]')
        ELSE json('[]')
      END,
    '$.delhi_police_hcm_config.sourceVerification', 'user_supplied_practice_spec_verified',
    '$.delhi_police_hcm_config.verificationScope', 'user_supplied_practice_specification',
    '$.delhi_police_hcm_config.marksSlabs',
      CASE code
        WHEN 'DELHI_POLICE_HCM_EN' THEN json('[{"min":0,"maxExclusive":30,"marks":0,"qualified":false},{"min":30,"maxExclusive":31,"marks":10,"qualified":true},{"min":31,"maxExclusive":36,"marks":12,"qualified":true},{"min":36,"maxExclusive":41,"marks":15,"qualified":true},{"min":41,"maxExclusive":46,"marks":18,"qualified":true},{"min":46,"maxExclusive":51,"marks":21,"qualified":true},{"min":51,"maxExclusive":null,"marks":25,"qualified":true}]')
        ELSE json('[{"min":0,"maxExclusive":25,"marks":0,"qualified":false},{"min":25,"maxExclusive":26,"marks":10,"qualified":true},{"min":26,"maxExclusive":31,"marks":12,"qualified":true},{"min":31,"maxExclusive":36,"marks":15,"qualified":true},{"min":36,"maxExclusive":41,"marks":18,"qualified":true},{"min":41,"maxExclusive":46,"marks":21,"qualified":true},{"min":46,"maxExclusive":null,"marks":25,"qualified":true}]')
      END
  )
WHERE code IN ('DELHI_POLICE_HCM_EN','DELHI_POLICE_HCM_HI');

UPDATE exam_source_profiles
SET
  language = CASE id
    WHEN 'a6a13260-4175-4122-b252-a84431433239' THEN 'Hindi - Mangal Inscript / Remington GAIL / Kruti Dev 010'
    ELSE language
  END,
  ar_practice_configuration = json_set(
    COALESCE(ar_practice_configuration, '{}'),
    '$.minimum_keystrokes', CASE
      WHEN source_profile_slug = 'delhi-police-hcm-english-typing-skill-test' THEN 2000 ELSE 1750 END,
    '$.gross_wpm_formula', '(total keystrokes / 5) / 10',
    '$.net_wpm_formula', 'gross WPM - whole-word error count',
    '$.error_counting_unit', 'affected whole word',
    '$.error_categories',
      json('["omissions","substitutions","extra words","punctuation","capitalization","spacing and gaps","paragraph errors"]'),
    '$.error_display_during_test', 'hidden',
    '$.retyping_allowed', json('true'),
    '$.keyboard_layout_and_font', CASE
      WHEN source_profile_slug = 'delhi-police-hcm-hindi-typing-skill-test'
        THEN 'Mangal Inscript, Remington GAIL and Kruti Dev 010 (user-supplied simulator options).'
      ELSE 'English keyboard layout is not specifically prescribed in the supplied practice configuration.'
    END,
    '$.scoring_formula', '(total keystrokes / 5) / 10 minutes; net WPM = gross WPM - affected whole-word error count; one affected word deducts one WPM.',
    '$.marks_slabs', CASE
      WHEN source_profile_slug = 'delhi-police-hcm-english-typing-skill-test'
        THEN json('[{"min":0,"maxExclusive":30,"marks":0},{"min":30,"maxExclusive":31,"marks":10},{"min":31,"maxExclusive":36,"marks":12},{"min":36,"maxExclusive":41,"marks":15},{"min":41,"maxExclusive":46,"marks":18},{"min":46,"maxExclusive":51,"marks":21},{"min":51,"maxExclusive":null,"marks":25}]')
      ELSE json('[{"min":0,"maxExclusive":25,"marks":0},{"min":25,"maxExclusive":26,"marks":10},{"min":26,"maxExclusive":31,"marks":12},{"min":31,"maxExclusive":36,"marks":15},{"min":36,"maxExclusive":41,"marks":18},{"min":41,"maxExclusive":46,"marks":21},{"min":46,"maxExclusive":null,"marks":25}]')
    END,
    '$.practice_configuration_status', 'verified',
    '$.practice_configuration_version', 'DELHI_POLICE_HCM_TYPING_2025_USER_SUPPLIED_V1'
  ),
  official_rules = json_patch(
    COALESCE(official_rules, '{}'),
    json_object(
      'status', 'not_required_for_user_supplied_practice',
      'verification_scope', 'user_supplied_practice_specification',
      'practice_configuration_status', 'verified',
      'practice_configuration_note', 'Verified against the user's supplied TypingSkillZone simulator specification. This is not a claim of official recruitment-rule certification.'
    )
  ),
  verification_status = 'verified',
  source_notes = json_patch(
    COALESCE(source_notes, '{}'),
    json_object(
      'verification_scope', 'user_supplied_practice_specification',
      'practice_configuration_status', 'verified',
      'practice_configuration_version', 'DELHI_POLICE_HCM_TYPING_2025_USER_SUPPLIED_V1',
      'practice_configuration_note', 'Fully checked against the user-supplied TypingSkillZone simulator rules.',
      'official_notice_verification', 'not_required_for_user_supplied_practice',
      'official_notice_claim', 'No claim of official recruitment-rule verification is made.'
    )
  ),
  updated_at = CURRENT_TIMESTAMP
WHERE source_profile_slug IN (
  'delhi-police-hcm-english-typing-skill-test',
  'delhi-police-hcm-hindi-typing-skill-test'
);

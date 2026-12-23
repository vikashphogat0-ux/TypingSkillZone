-- Record the official 2025 SSC notice and verify its typing duration, speed, passage, marks and mistake rules. Editing and keyboard controls remain simulator-only.
-- Keyboard layout choices remain simulator-only because the notice does not prescribe them.
-- Metadata-only update: preserve source profiles, passages, attempts and results.
UPDATE examinations
SET profile_configuration = json_set(
  COALESCE(profile_configuration, '{}'),
  '$.delhi_police_hcm_config.scoringPolicyId', 'DELHI_POLICE_HCM_TYPING_OFFICIAL_2025_POLICY_V1',
  '$.delhi_police_hcm_config.sourceUrl', 'https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_DPHCM_2025.pdf',
  '$.delhi_police_hcm_config.sourceStatus', 'official_2025_notice_scoring_verified_simulator_controls_provisional',
  '$.delhi_police_hcm_config.scoringStatus', 'official_2025_notice_verified',
  '$.delhi_police_hcm_config.inputRestrictionsStatus', 'Backspace and retyping behavior are simulator defaults; the official notice does not prescribe them.',
  '$.delhi_police_hcm_config.verificationScope', 'official_recruitment_rules_only',
  '$.delhi_police_hcm_config.keyboardOptionsStatus', 'simulator_options_not_officially_prescribed'
)
WHERE code IN ('DELHI_POLICE_HCM_EN', 'DELHI_POLICE_HCM_HI');

UPDATE exam_source_profiles
SET
  official_rules = json_patch(
    COALESCE(official_rules, '{}'),
    json_object(
      'status', 'official_2025_notice_scoring_verified_simulator_controls_provisional',
      'verification_scope', 'typing_duration_speed_passage_marks_and_mistake_formula',
      'official_notice_url', 'https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_DPHCM_2025.pdf',
      'keyboard_layout_status', 'not_prescribed_by_2025_notice'
    )
  ),
  source_notes = json_patch(
    COALESCE(source_notes, '{}'),
    json_object(
      'official_notice_verification', 'official_2025_scoring_verified_simulator_controls_provisional',
      'official_notice_url', 'https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_DPHCM_2025.pdf',
      'keyboard_layout_status', 'simulator_options_not_officially_prescribed'
    )
  ),
  updated_at = CURRENT_TIMESTAMP
WHERE source_profile_slug IN (
  'delhi-police-hcm-english-typing-skill-test',
  'delhi-police-hcm-hindi-typing-skill-test'
);

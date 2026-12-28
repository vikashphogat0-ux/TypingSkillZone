-- Align RRB NTPC cycle-specific practice metadata with the authoritative
-- code-owned CBTST session policy. The 2025 profiles remain practice-only
-- until primary cycle-specific special instructions are verified. They do not
-- require full-passage completion; the minimum attempted-word and speed gates apply.
UPDATE examinations
SET profile_configuration = json_set(
  profile_configuration,
  '$.break_seconds', 300,
  '$.require_full_passage_completion', json('false')
)
WHERE code IN (
  'RRB_NTPC_2025_CEN06_CBTST_EN',
  'RRB_NTPC_2025_CEN06_CBTST_HI',
  'RRB_NTPC_2025_CEN07_CBTST_EN',
  'RRB_NTPC_2025_CEN07_CBTST_HI'
)
AND status = 'active'
AND json_valid(profile_configuration)
AND json_extract(profile_configuration, '$.native_exam_profile') = code;

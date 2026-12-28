-- Keep Mangal as the default AIIMS CRE Hindi keyboard.
-- Kruti Dev 010 remains unavailable unless a branch-specific permission is explicitly configured.
UPDATE examinations
SET profile_configuration = json_set(
  profile_configuration,
  '$.aiims_cre_config.keyboardOptions', json('["Mangal Inscript"]'),
  '$.aiims_cre_config.branchRestrictedKeyboardOptions', json('["Kruti Dev 010 (branch-permitted only)"]'),
  '$.aiims_cre_config.branchPermittedKeyboardOptions', json('[]')
)
WHERE status = 'active'
  AND code = 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI'
  AND json_extract(profile_configuration, '$.aiims_cre_config') IS NOT NULL;

-- Make unspecified editing controls explicit simulator defaults without presenting them as official rules.
-- Preserve the approved 45-profile catalogue, passages, users, sessions and historical results.
UPDATE examinations
SET delete_allowed = 0,
    arrow_keys_allowed = 0,
    profile_configuration = json_set(
      COALESCE(profile_configuration, '{}'),
      '$.delhi_police_hcm_config.retypeAllowed', false,
      '$.delhi_police_hcm_config.deleteAllowed', false,
      '$.delhi_police_hcm_config.arrowKeysAllowed', false,
      '$.delhi_police_hcm_config.inputRestrictionsStatus', 'Backspace is enabled as the supplied simulator preset; retyping, Delete and arrow navigation are not prescribed and are disabled by default.',
      '$.up_police_typing_config.deleteAllowed', false,
      '$.up_police_typing_config.arrowKeysAllowed', false,
      '$.up_police_typing_config.pasteDisabled', true,
      '$.up_police_typing_config.editingControlsStatus', 'Delete and arrow-key rules are not specified in the supplied UP Police instructions; disabled as simulator defaults. Copy/paste is disabled.'
    )
WHERE code IN ('DELHI_POLICE_HCM_EN', 'DELHI_POLICE_HCM_HI')
   OR code LIKE 'UP_POLICE_%';

UPDATE examinations
SET delete_allowed = 0,
    arrow_keys_allowed = 0
WHERE code LIKE 'AHC_%' OR code LIKE 'CAPF_%';

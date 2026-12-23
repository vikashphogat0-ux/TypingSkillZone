-- Restore the user-specified Delhi Police HCM early retyping rule after the
-- conservative defaults migration; Delete and arrow navigation remain disabled.
UPDATE examinations
SET delete_allowed = 0,
    arrow_keys_allowed = 0,
    profile_configuration = json_set(
      COALESCE(profile_configuration, '{}'),
      '$.delhi_police_hcm_config.retypeAllowed', true,
      '$.delhi_police_hcm_config.inputRestrictionsStatus', 'Backspace and retyping from the beginning after finishing early are enabled per the supplied simulator rules; Delete and arrow navigation are not specified and are disabled by default.'
    )
WHERE code IN ('DELHI_POLICE_HCM_EN', 'DELHI_POLICE_HCM_HI');

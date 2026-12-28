-- The January 2026 UPPRPB SI/ASI typing notice specifies a 250-word Hindi
-- passage for Assistant Sub Inspector (Accounts), not the 400-word target
-- used by the older shared UP Police profile seed. Preserve all other profile
-- settings and update only this active profile's nested targetWords value.
UPDATE examinations
SET profile_configuration = json_set(
  profile_configuration,
  '$.up_police_typing_config.targetWords',
  250
)
WHERE code = 'UP_POLICE_ASI_ACCOUNTANT_HI'
  AND status = 'active'
  AND json_valid(profile_configuration)
  AND json_extract(profile_configuration, '$.up_police_typing_config.targetWords') = 400;

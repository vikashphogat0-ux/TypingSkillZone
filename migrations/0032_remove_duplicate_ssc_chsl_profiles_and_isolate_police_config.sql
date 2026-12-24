-- Remove the duplicate legacy SSC CHSL 2025 catalogue rows.
-- Preflight confirmed these four exam IDs have no passages, mappings, student profiles,
-- practice sessions, results or legacy exam-template references; the DELETE is intentionally
-- restricted to exact codes and will fail on unexpected FK references rather than cascade.
DELETE FROM examinations
WHERE code IN (
  'SSC_CHSL_2025_LDC_JSA_EN',
  'SSC_CHSL_2025_LDC_JSA_HI',
  'SSC_CHSL_2025_DEO_EN',
  'SSC_CHSL_2025_DEO_A_EN'
);

-- Migration 0027 accidentally wrote both police-specific JSON branches to both groups.
-- Keep only each profile's own authoritative configuration subtree.
UPDATE examinations
SET profile_configuration = json_remove(COALESCE(profile_configuration, '{}'), '$.up_police_typing_config')
WHERE code LIKE 'DELHI_POLICE_HCM_%';

UPDATE examinations
SET profile_configuration = json_remove(COALESCE(profile_configuration, '{}'), '$.delhi_police_hcm_config')
WHERE code LIKE 'UP_POLICE_%';

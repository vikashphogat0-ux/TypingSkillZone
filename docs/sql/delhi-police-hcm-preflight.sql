-- READ-ONLY Delhi Police HCM migration preflight for Cloudflare D1.
-- This file contains SELECT and PRAGMA statements only. It does not apply migrations.
-- Run: npx wrangler d1 execute typing-skill-zone-current --remote --file=./docs/sql/delhi-police-hcm-preflight.sql --json

-- 1. Required catalogue tables.
SELECT name, type
FROM sqlite_master
WHERE type = 'table'
  AND name IN ('examinations','exam_source_profiles','exam_popular_groups','exam_popular_group_profiles')
ORDER BY name;

-- 2. Migration 0014 prerequisite: profile_configuration must exist.
PRAGMA table_info(examinations);

-- 3. Migration 0020 source-profile columns.
PRAGMA table_info(exam_source_profiles);

-- 4. Existing HCM examination rows; review any existing row before re-application.
SELECT
  id, code, name, language, duration_minutes, passing_wpm, input_mode, status,
  profile_configuration,
  json_extract(profile_configuration, '$.delhi_police_hcm_config.minimumNetWpm') AS hcm_minimum_net_wpm,
  json_extract(profile_configuration, '$.delhi_police_hcm_config.minimumWords') AS hcm_minimum_words,
  json_extract(profile_configuration, '$.delhi_police_hcm_config.sourceVerification') AS source_verification
FROM examinations
WHERE code IN ('DELHI_POLICE_HCM_EN', 'DELHI_POLICE_HCM_HI')
ORDER BY code;

-- 5. Existing source profiles and archive markers.
SELECT
  id, source_profile_slug, title, language, verification_status,
  json_type(source_notes, '$.source_platform_ar_practice_configuration_before_native_hcm') AS archived_ar_configuration_type,
  json_type(source_notes, '$.source_platform_official_rules_before_native_hcm') AS archived_official_rules_type,
  json_extract(source_notes, '$.native_profile_codes[0]') AS native_profile_code,
  json_extract(source_notes, '$.official_notice_verification') AS official_notice_verification
FROM exam_source_profiles
WHERE id IN ('75b54f21-7780-4788-8457-c2615e9e7a0c','a6a13260-4175-4122-b252-a84431433239')
ORDER BY source_profile_slug;

-- 6. Existing Delhi Police source-group memberships.
SELECT
  g.source_group_slug, g.name AS group_name, p.id AS source_profile_id,
  p.source_profile_slug, gp.display_order
FROM exam_popular_group_profiles gp
JOIN exam_popular_groups g ON g.id = gp.group_id
JOIN exam_source_profiles p ON p.id = gp.source_profile_id
WHERE g.source_group_slug = 'delhi-police'
  AND p.source_profile_slug IN (
    'delhi-police-hcm-english-typing-skill-test',
    'delhi-police-hcm-hindi-typing-skill-test'
  )
ORDER BY gp.display_order;

-- 7. Report whether a Wrangler D1 migration ledger table exists.
-- Its presence/absence alone does not prove whether migrations 0019/0020 ran.
SELECT name
FROM sqlite_master
WHERE type = 'table' AND name = 'd1_migrations';

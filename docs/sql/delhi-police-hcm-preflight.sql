# Delhi Police HCM migration preflight (read-only)

This file is a **read-only inspection query set** for the Cloudflare D1 database bound as
`typing-skill-zone-current` in `wrangler.toml`.

It does not apply migrations, insert/update/delete records, or alter schema. Run it only
when you are ready to inspect the configured D1 database:

```bash
npx wrangler d1 execute typing-skill-zone-current --remote --file=./docs/sql/delhi-police-hcm-preflight.sql --json
```

The command above reads the remote D1 database. It is deliberately separate from
`npm run db:migrate:local`, which does not apply HCM migrations.

## Stop conditions

Do not apply migrations 0016/0017 unless all of these are true:

1. `examinations` exists and includes `profile_configuration` (migration 0014 prerequisite).
2. `exam_source_profiles`, `exam_popular_groups`, and `exam_popular_group_profiles` exist (migration 0009 prerequisites).
3. Both existing Delhi Police source profiles are present with the expected IDs and slugs.
4. Both Delhi Police group memberships are present.
5. Existing examination codes are understood. If either code already exists with a different configuration, investigate before proceeding.
6. The archive fields in `source_notes` are either both absent (normal before 0017) or contain the expected prior source configuration (normal after 0017). Do not rerun a partially applied or manually modified state without investigation.

## Read-only inspection queries

-- 1. Confirm required tables exist.
SELECT name, type
FROM sqlite_master
WHERE type = 'table'
  AND name IN (
    'examinations',
    'exam_source_profiles',
    'exam_popular_groups',
    'exam_popular_group_profiles'
  )
ORDER BY name;

-- 2. Confirm the examinations schema includes profile_configuration.
PRAGMA table_info(examinations);

-- 3. Confirm the source-profile schema has the fields used by migration 0017.
PRAGMA table_info(exam_source_profiles);

-- 4. Inspect the two HCM examination rows. Zero rows means migration 0016 has not
--    created them; existing rows must be reviewed before any re-application.
SELECT
  id,
  code,
  name,
  language,
  duration_minutes,
  passing_wpm,
  input_mode,
  status,
  profile_configuration,
  json_extract(profile_configuration, '$.delhi_police_hcm_config.minimumNetWpm') AS hcm_minimum_net_wpm,
  json_extract(profile_configuration, '$.delhi_police_hcm_config.minimumWords') AS hcm_minimum_words,
  json_extract(profile_configuration, '$.delhi_police_hcm_config.sourceVerification') AS source_verification
FROM examinations
WHERE code IN ('DELHI_POLICE_HCM_EN', 'DELHI_POLICE_HCM_HI')
ORDER BY code;

-- 5. Inspect the exact source profiles targeted by migration 0017.
SELECT
  id,
  source_profile_slug,
  title,
  language,
  verification_status,
  json_type(source_notes, '$.source_platform_ar_practice_configuration_before_native_hcm') AS archived_ar_configuration_type,
  json_type(source_notes, '$.source_platform_official_rules_before_native_hcm') AS archived_official_rules_type,
  json_extract(source_notes, '$.native_profile_codes[0]') AS native_profile_code,
  json_extract(source_notes, '$.official_notice_verification') AS official_notice_verification
FROM exam_source_profiles
WHERE id IN (
  '75b54f21-7780-4788-8457-c2615e9e7a0c',
  'a6a13260-4175-4122-b252-a84431433239'
)
ORDER BY source_profile_slug;

-- 6. Verify both source profiles retain their Delhi Police group membership.
SELECT
  g.source_group_slug,
  g.name AS group_name,
  p.id AS source_profile_id,
  p.source_profile_slug,
  gp.display_order
FROM exam_popular_group_profiles gp
JOIN exam_popular_groups g ON g.id = gp.group_id
JOIN exam_source_profiles p ON p.id = gp.source_profile_id
WHERE g.source_group_slug = 'delhi-police'
  AND p.source_profile_slug IN (
    'delhi-police-hcm-english-typing-skill-test',
    'delhi-police-hcm-hindi-typing-skill-test'
  )
ORDER BY gp.display_order;

-- 7. Show the migration-related files present in this repository's schema history
--    is a repository check, not a database migration ledger. D1 SQL itself cannot
--    establish whether an arbitrary SQL file was previously executed.
SELECT name
FROM sqlite_master
WHERE type = 'table'
  AND name = 'd1_migrations';

## Important limitation

These queries report the database's current state; they do not prove that every
migration in the repository has been applied in sequence. This project currently has
no complete production migration runner that records and applies migrations 0016 and
0017 as a controlled unit. Do not infer that an absent `d1_migrations` table means
those migrations are pending, and do not execute either migration based solely on
this preflight. Review the output and establish the exact applied migration history
first.

The official recruitment-cycle rules and Hindi keyboard eligibility also remain
provisional; this database preflight does not verify recruitment rules.

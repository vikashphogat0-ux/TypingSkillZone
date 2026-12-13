# Delhi Police HCM migration preflight

This procedure is **read-only**. It inspects the Cloudflare D1 database configured in `wrangler.toml`; it does not apply migrations or change data.

## Run the inspection

```bash
npx wrangler d1 execute typing-skill-zone-current --remote --file=./docs/sql/delhi-police-hcm-preflight.sql --json
```

This command reads the remote D1 database. Do not substitute `--local` and assume it represents production. The existing `npm run db:migrate:local` script runs migration 0002 only; it does not apply HCM migrations 0019/0020.

## Stop conditions

Do not apply migrations 0019/0020 unless all conditions are satisfied:

1. `examinations` exists and has `profile_configuration` (migration 0014 prerequisite).
2. `exam_source_profiles`, `exam_popular_groups`, and `exam_popular_group_profiles` exist (migration 0009 prerequisites).
3. Both Delhi Police source profiles exist with the expected IDs and slugs.
4. Both source profiles retain their Delhi Police group memberships.
5. Existing `DELHI_POLICE_HCM_EN` and `DELHI_POLICE_HCM_HI` rows are understood. If either exists with different settings, stop and investigate.
6. The archive markers in `source_notes` are consistent. Both absent is expected before migration 0020; both present is expected after it. A partial or unexpected state requires investigation.

## Migration sequence

The HCM migration files use sequence numbers `0019` and `0020`. The earlier proposed numbers `0016` and `0017` were already present in the production D1 migration ledger for unrelated migrations, so those filenames were not safe to apply. Keep the HCM migrations after the existing `0018` entries; do not renumber or rewrite previously applied migrations as part of this change.

## Migration-history limitation

The SQL reports current database state; it cannot prove that every repository migration ran in order. This repository does not yet have a complete production migration runner/ledger for 0019 and 0020. Do not infer that an absent `d1_migrations` table means those migrations are pending. Establish the actual migration history before deciding whether to apply them.

The preflight deliberately does not execute either migration. Official recruitment-cycle rules and Hindi keyboard eligibility also remain provisional; this database check cannot verify recruitment requirements.

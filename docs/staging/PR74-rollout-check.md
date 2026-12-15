# PR #74 staging rollout record

- Candidate commit: 0ec49c8664564f06efb2577a7cf372578371674a
- Isolated Worker: typing-skill-zone-staging
- Isolated D1 database: typing-skill-zone-staging
- Production Worker and production D1 were not modified.

## Staging D1 migration

Applied the two additive statements from `migrations/0023_server_owned_timed_session_fields.sql` to the staging D1 database only:

1. Add `attempt_mode` with the `legacy` default and allowed-value CHECK constraint.
2. Add nullable `typing_started_at`.

## Post-migration read-only verification

- Both columns are present on `practice_sessions`.
- All 8 pre-existing staging sessions remain present and classified as `legacy`.
- All 8 retain NULL `typing_started_at`; no historical timestamps were fabricated.
- Counts remain: users 2, student_profiles 5, practice_sessions 8, results 0.
- Staging Worker binding points to the staging D1 UUID.
- Production D1 is a different database and was not changed.

The staging deployment workflow must complete before this candidate is considered deployable. Manual browser acceptance is intentionally deferred to the project owner.

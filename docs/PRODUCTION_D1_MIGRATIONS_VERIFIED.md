# Production D1 migration verification

**Verification date:** 2026-12-31  
**Database:** `typing-skill-zone-current`  
**Binding:** `DB`  
**Verification mode:** read-only schema, migration-ledger and catalogue queries after applying the missing additive migrations.

## Migration ledger

The production `d1_migrations` ledger was checked before the release update. Migration 0036 was the last recorded migration. The following migrations were then applied in sequence and recorded in the ledger:

| Migration | Exact production ledger filename | Scope |
|---|---|---|
| 0037 | `0037_reconcile_capf_catalogue_typing_controls.sql` | Reconcile CAPF catalogue typing controls |
| 0038 | `0038_reconcile_rrb_ntpc_session_metadata.sql` | Reconcile RRB NTPC session metadata |
| 0039 | `0039_add_candidate_category.sql` | Add the optional `users.candidate_category` field |
| 0040 | `0040_aiims_hindi_keyboard_branch_gate.sql` | Reconcile AIIMS CRE Hindi keyboard branch-permission rules |
| 0041 | `0041_reconcile_up_police_asi_accountant_passage_target.sql` | Reconcile UP Police ASI Accountant passage target |
| 0042 | `0042_auth_login_rate_limits.sql` | Verify the additive login-abuse table/index and reconcile its migration-ledger entry (`auth_login_rate_limits` is auto-created idempotently at runtime by `src/middleware/auth-rate-limit.js` from PR #107) |
| 0043 | `0043_performance_indexes.sql` | Applied all 4 composite `CREATE INDEX IF NOT EXISTS` indexes (`idx_results_student_created_id`, `idx_results_student_profile_created_id`, `idx_practice_sessions_student_profile_started`, `idx_student_profiles_user_exam_status`) and verified via `sqlite_master` on production D1 `typing-skill-zone-current` | |

Post-application verification confirmed that the ledger contains 0037 through 0042 in order. On 2026-12-31, migration 0042's exact table and index definitions were inspected in production; the objects already existed with the expected schema, so the migration's `CREATE TABLE IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS` statements were safely re-applied and its missing ledger entry was recorded. A follow-up read confirmed the exact table/index definitions, the 0042 ledger row, and zero rate-limit rows. Migration 0033 was already recorded in production; `passage_source_versions.source_format` was independently confirmed present. The local migration script skips 0033 because the checked-in schema baseline already contains that column.

## Catalogue reconciliation

The production `examinations` table contains 41 active, unique, approved profiles:

| Family | Active profiles |
|---|---:|
| AIIMS CRE | 3 |
| Allahabad High Court | 6 |
| CAPF HCM | 14 |
| Delhi Police HCM | 2 |
| SSC CHSL / CGL | 5 |
| RRB NTPC | 4 |
| UP Police | 7 |
| **Total** | **41** |

A separate query found no duplicate examination codes and no inactive examination rows. No examination records were deleted.

## Data protection

- No database reset, drop, truncate, or bulk delete was executed.
- The migrations were limited to the listed additive schema change and targeted configuration updates.
- Existing users, student profiles, passages, practice sessions, results, and audit records were preserved.
- A Cloudflare D1 time-travel bookmark was captured before the migration sequence for recovery reference: `000000b4-00000036-0000514f-a058fd8e8e5248276d0bec3e083c6829`.
- Immediately before the 0042 ledger reconciliation, a fresh D1 time-travel bookmark was captured: `000000c9-00000000-00005152-fc94c70624c5e42e794ed2374550a6c2`.

This document is the release evidence marker used by the controlled production workflow.

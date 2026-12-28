# Production release gate — 2026-12-28

## Release candidate
- Application and browser regression candidate: `4657c68966c8c4753dca703689f33da2ae086234`.
- Branch: `main`.
- CI run: 1653 — passed.
- Passage Studio Quality run: 1918 — passed.

## Verification
- Complete local D1 migration chain: passed.
- Public asset allowlist and repository-internal path protection: passed.
- Grouped Passage Studio imports against isolated local D1: passed.
- Active examination catalogue: 41 unique profiles across the seven approved groups.
- Full site asset audit and complete unit/parser/regression suite: passed.
- Chromium smoke checks across website pages: passed.
- Clean frontend route and interaction regression checks: passed.

## Production D1 evidence
- Database: `typing-skill-zone-current`.
- Binding: `DB`.
- Migration ledger read-only verification: latest migration is `0041_reconcile_up_police_asi_accountant_passage_target.sql`.
- Catalogue read-only verification: 41 active profiles, 41 unique codes; expected family counts 3 / 6 / 14 / 2 / 5 / 4 / 7.
- Migration evidence: `docs/PRODUCTION_D1_MIGRATIONS_VERIFIED.md`.

No production data reset, drop, truncate, or bulk deletion was performed. This release marker records the verified gate; deployment remains subject to the production workflow's validation and post-deployment health checks.

## Follow-up frontend consolidation

- Admin workspace styling was moved out of the global `frontend/styles/app.css` into the dedicated `frontend/styles/admin.css` stylesheet.
- The original stylesheet cascade order was preserved; no new page-specific override layer was added.
- CI run 1657 and Passage Studio Quality run 1922 passed on the consolidated stylesheet commit.


## Production deployment and post-release cleanup

- Release commit `d729b1531064efaf1bab8d97e0353177777efeee` passed CI 1658 and Passage Studio Quality 1923.
- Production deployment workflow 224 completed successfully; Worker version `e7ce1b5e-d0ca-4139-a2ba-fea38f6cc672` was deployed with the existing `DB` D1 binding.
- Post-deployment checks passed: D1 health, 41 active profiles with expected seven-group counts, 25 frontend routes, and 10 blocked internal paths.
- Follow-up source cleanup removes a duplicate `minimum_keystrokes` property from the result payload while preserving its value. Commit `2d50d67775147148f01504a3888144b003b2e564` is queued for full CI and production re-verification.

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
- Follow-up source cleanup removes a duplicate `minimum_keystrokes` property from the result payload while preserving its value. Commit `2d50d67775147148f01504a3888144b003b2e564` was subsequently validated and released.
- Production deployment workflow 226 completed successfully for application release commit `56062828df07c2af80ca40e0427628c8bc94c80c`; deployed Worker version `08d09be0-1ce8-4594-9bb3-48abff454099`.
- Release 226 post-deployment checks passed: D1-backed health, all 41 approved profiles with expected group counts, 25 frontend routes and 10 blocked internal paths.

## Release workflow correction and revalidation

- The production deployment workflow now supports a release-marker commit on `main` and a successful CI `workflow_run` for that same release commit. Ordinary pushes and pull requests remain unable to deploy.
- Manual deployment still requires explicit release confirmation and separately verified production D1 migrations.
- The two release-readiness tests were updated to verify the new gated trigger contract rather than incorrectly asserting manual-only triggers.
- CI run 1663 and Passage Studio Quality run 1928 both passed on main commit `3deed3f12e10172cb37fd661ab1210d76684361a`.
- The corrected release candidate is being promoted through the full production validation and live API verification workflow.

# Phase 8 — Browser/Device Regression and Release Readiness

## Release gate summary
This phase adds repeatable release-readiness checks and a human-executable browser/device acceptance plan. Repository CI is Node-based and currently has no Playwright/Cypress browser harness or authenticated test account fixture. Therefore, browser/device behavior is **not represented as automated or passed** by these source-level checks.

## Automated checks added
- Production deploy workflow remains manual-only and requires the exact `deploy` confirmation.
- Production deploy continues to run the complete project test suite first.
- Required Cloudflare Worker secret names are checked without reading or logging secret values.
- CI installs locked dependencies and runs `npm test`.
- Cloudflare Worker target, D1 binding and static asset binding are checked.
- Canonical exam → passage → simulator → same-exam result-return contracts remain covered.
- Delhi Police HCM qualification/input-policy regressions remain in this branch's regression gate. Phase 7 live-feedback enforcement and its dedicated regression test are tracked separately in draft PR #68; this PR intentionally does not assume that independent branch has already been merged.
- Pull-request validation cannot trigger production deployment.

## Manual browser/device acceptance matrix
Run against a staging or approved test environment using non-production test accounts and test passages. Do not use real candidate data.

| Area | Desktop | Tablet | Mobile |
|---|---|---|---|
| Student navigation | Verify catalogue → exam → passage library | Verify responsive navigation | Verify menu and page overflow |
| Timed simulator | Timer, first-keystroke start, submit/timeout | Header and typing area fit | Timer/action controls remain reachable |
| Free practice | No countdown; elapsed time; selectable modes only when allowed | Same | Same |
| Exam policy | HCM paper-to-screen, backspace behavior, no live error disclosure | Same | Same |
| Language/layout | Hindi Devanagari rendering and selected keyboard workflow | Same | Same |
| Results | Metrics, transcript, analysis and CSV | Table horizontal scroll | Table scroll and action access |
| Return flow | Result returns to same exam's passages; retake preserves passage | Same | Same |
| Accessibility | Keyboard focus, visible focus, labels, zoom/reflow | Touch targets and focus | Touch targets, zoom/reflow |

## Required representative profiles
- Delhi Police HCM English and Hindi.
- AIIMS CRE.
- AHC.
- CAPF profile(s), including configured input mode.
- At least one profile that explicitly permits live feedback.

## Release procedure (not executed)
1. Review all open draft PRs and decide merge order; do not assume they are already included in `main`.
2. Merge only after explicit authorization and green checks.
3. Deploy only through the protected manual workflow after explicit authorization and the exact confirmation.
4. Verify the Worker health/API smoke checks and student flows on the approved environment.
5. Confirm result persistence and exam-specific return navigation using test accounts.
6. Record the deployed commit and rollback reference.

## Safety boundaries
No browser QA is claimed. No production deployment, database write, migration, secret read, provider change, merge, or production-data operation was performed. The test suite only inspects source/workflow configuration and existing regression-test contracts.

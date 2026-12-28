# File-by-file audit and remediation ledger

**Baseline:** `main` at `0dd061b29e11b1b6d932577159d3da1299386450`  
**Started:** 2026-12-28  
**Release policy:** changes are made directly on `main`; each corrected file must pass its focused checks and the full applicable regression suite before it is marked complete. Production deployment is the final gate.

## Rules

1. Audit one file at a time, including its imports, consumers, data contracts, and tests.
2. Fix all verified defects in that file in one coherent change. If the file contains accumulated overrides, duplicated implementations, or several interacting defects, replace it with a clean canonical implementation rather than adding another patch layer.
3. Do not mark a file complete based only on static inspection. Run syntax/build checks and the relevant focused tests; then run the full suite for the batch.
4. Once marked complete, do not reopen it unless a later integration test proves a regression or a dependent contract changes.
5. Preserve Cloudflare D1, existing user data, authentication boundaries, and the exact seven-group/41-profile catalogue. No destructive database operations.
6. Commit verified batches to `main` and deploy only after all release gates pass.

## Initial repository inventory

- 300 tracked files at baseline.
- High-risk application areas include the Hono API entrypoint, profile configuration/scoring modules, typing engine/evaluator, Passage Studio importer and extractors, student/admin page scripts, and shared styles.
- `src/index.js` is a 3,642-line API/router monolith and needs a route-by-route contract audit before any safe structural rewrite.
- `src/components/typing-test-engine.js` is 968 lines and coordinates timed sessions, input restrictions, retyping, display modes, and result submission.
- `src/typing-evaluator.js` is 1,103 lines and owns Unicode/stroke counting, word alignment, and scoring analysis.
- The stylesheet inventory shows repeated selectors in `src/styles/site-system.css`, `src/styles/homepage.css`, `src/styles/passage-studio.css`, `frontend/styles/app.css`, and `frontend/styles/admin.css`. Repeated selectors are not automatically defects: responsive and state-specific rules must be merged by intent, not deleted blindly. Any stylesheet found to contain accumulated override layers will be rewritten as one canonical cascade.

## File status

| File / area | Audit status | Remediation status | Verification |
|---|---|---|---|
| `package.json` | Initial inspection | Pending | Pending |
| `src/index.js` | Initial route inventory; detailed route audit pending | Pending | Pending |
| `src/middleware/auth.js` | Pending | Pending | Pending |
| `src/db.js` and D1 schema/migrations | Pending | Pending | Pending |
| `src/native-exam-profiles.js` | Pending | Pending | Pending |
| `src/aiims-cre-config.js` | Pending | Pending | Pending |
| `src/ahc-typing-config.js` | Pending | Pending | Pending |
| `src/delhi-police-hcm-config.js` | Pending | Pending | Pending |
| `src/up-police-typing-config.js` | Pending | Pending | Pending |
| `src/practice-profile-policy.js` | Pending | Pending | Pending |
| `src/timed-session-policy.js` | Pending | Pending | Pending |
| `src/typing-evaluator.js` | Initial size/structure inspection | Pending | Pending |
| `src/components/typing-test-engine.js` | Initial size/structure inspection | Pending | Pending |
| `src/components/admin-passages.js` | Initial size/structure inspection | Pending | Pending |
| `src/components/passage-extractors.js` | Initial size/structure inspection | Pending | Pending |
| Shared/public/admin styles | Duplicate-selector inventory | Pending | Pending |
| HTML routes and page scripts | Pending | Pending | Pending |
| Tests, workflows, and deployment configuration | Current release gate passed; deeper coverage audit pending | Pending | Pending |

## Completion record

A file is added to the completed list only after the implementation and its tests have been verified. This ledger is the source of truth for avoiding unnecessary rework.

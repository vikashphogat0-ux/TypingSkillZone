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

- 300 tracked files at baseline; the audit ledger added one file, bringing the initial audit tree to 301 files before cleanup.
- High-risk application areas include the Hono API entrypoint, profile configuration/scoring modules, typing engine/evaluator, Passage Studio importer and extractors, student/admin page scripts, and shared styles.
- `src/index.js` is a 3,642-line API/router monolith and needs a route-by-route contract audit before any safe structural rewrite.
- `src/components/typing-test-engine.js` is 968 lines and coordinates timed sessions, input restrictions, retyping, display modes, and result submission.
- `src/typing-evaluator.js` is 1,103 lines and owns Unicode/stroke counting, word alignment, and scoring analysis.
- The stylesheet inventory shows repeated selectors in `src/styles/site-system.css`, `src/styles/homepage.css`, `src/styles/passage-studio.css`, `frontend/styles/app.css`, and `frontend/styles/admin.css`. Repeated selectors are not automatically defects: responsive and state-specific rules must be merged by intent, not deleted blindly. Any stylesheet found to contain accumulated override layers will be rewritten as one canonical cascade.

## Initial cleanup completed

Removed six verified obsolete artifacts from `main`:

- The inactive Neon/PostgreSQL migration directory and its README.
- The unused Prisma PostgreSQL schema.
- The stale Neon cutover guide, which contradicted the active D1-only runtime.
- The isolated staging deployment workflow, which conflicted with the user's main/live-only release workflow.

The active Hono + Cloudflare D1 runtime, D1 migration history, production deployment workflow, and user data were not changed. The staging branch itself is not managed by the available repository actions; only its unused deployment workflow was removed. CI and Passage Studio Quality are running against the final cleanup commit before this cleanup is considered verified.

## File status

| File / area | Audit status | Remediation status | Verification |
|---|---|---|---|
| `package.json` | Initial inspection; parser dependency/postinstall compatibility requires follow-up | Pending | Pending |
| `src/index.js` | Initial route inventory; detailed route audit pending | Pending | Pending |
| `src/middleware/auth.js` | Inspected; JWT/session/RBAC flow and existing tests reviewed | No verified defect found yet | Pending full-suite confirmation |
| `src/db.js` and D1 schema/migrations | Adapter inspected; full migration chain currently running in CI | No runtime rewrite justified yet | Pending CI migration gate |
| `src/native-exam-profiles.js` | CAPF direct/joint rules reviewed; Times New Roman/Mangal locked; six-force scope and ITBP Backspace description corrected | Partial: SSC/RRB and full source-by-source profile audit remain | Full CI #1703 and native-profile tests passed |
| `src/aiims-cre-config.js` | Reviewed English/Hindi/DEO timing, stroke/WPM gates and branch-restricted Hindi keyboard options | No mismatch found in the supplied AIIMS configuration; deeper result-case audit remains | Full CI #1703 passed |
| `src/ahc-typing-config.js` | Reviewed duration, speed/marks gates and fixed per-word deduction calculation | Partial: expanded scenario matrix remains | Full CI #1703 passed |
| `src/delhi-police-hcm-config.js` | Reviewed 10-minute duration, language WPM/keystroke thresholds, marks gates, paper-to-screen and editing rules | No mismatch found in the supplied configuration; deeper case audit remains | Full CI #1703 passed |
| `src/up-police-typing-config.js` | Pending | Pending | Pending |
| `src/practice-profile-policy.js` | Pending | Pending | Pending |
| `src/timed-session-policy.js` | Pending | Pending | Pending |
| `src/typing-evaluator.js` | Initial size/structure inspection | Pending | Pending |
| `src/components/typing-test-engine.js` | Initial size/structure inspection | Pending | Pending |
| `src/components/admin-passages.js` | Initial size/structure inspection | Pending | Pending |
| `src/components/passage-extractors.js` | Initial size/structure inspection | Pending | Pending |
| Shared/public/admin styles | Admin workspace stylesheet consolidated; information/exam tail organized; exam passage number rule scoped to its card | Partial: remaining legacy styles and full responsive visual audit remain | Passage Studio Quality #1968 and full CI #1703 passed |
| HTML routes and page scripts | Browser smoke checks cover all website pages; student workspace shell consolidated | Partial: page-by-page functional review beyond smoke coverage remains | Full CI #1703 passed |
| Tests, workflows, and deployment configuration | Full CI and Passage Studio Quality pass on latest code revision | Partial: deeper security/coverage review and production deployment remain | CI #1703 and Passage Studio Quality #1968 passed |
| `src/practice-profile-policy.js` | Display modes are now resolved separately from profile input modes; server validation maps display metadata to the enforced input policy | Remediated; deeper profile-by-profile UI verification remains | Full CI #1726 and policy tests passed |
| `frontend/app/student-shell.js` | Shared route-aware student navigation and sign-out shell | Implemented and consumed by dashboard, results, analytics and account | Full CI #1726 passed |
| `frontend/app/test.js` | Automatic timed start, display/input-mode separation and idempotent completed-result recovery | Implemented; retry path covered by regression tests | Full CI #1726 passed |
| `frontend/app/admin.js` | Passage Studio and admin overview now load the full supported 500-record passage page and report the loaded count accurately | Implemented and covered by page-size tests | Passage Studio Quality #1991 and full CI #1726 passed |
| `frontend/styles/app.css` | Information and exam-passage tail organized; passage-number selector scoped to exam cards | Implemented; remaining legacy stylesheet audit pending | Full CI #1726 passed |
| `tests/practice-profile-policy.test.js` and release-gate tests | Active timed display policy, automatic start and CI-only release trigger covered | Updated to match current implementation | Full CI #1726 and Passage Studio Quality #1991 passed |

## Completion record

A file is added to the completed list only after the implementation and its tests have been verified. This ledger is the source of truth for avoiding unnecessary rework.


## Live route and stylesheet audit — 2026-12-28

### Verified architecture finding

The current Worker registers a clean frontend route table that serves `/frontend/index.html` for the root, student, exam, test, result, and admin paths. A legacy static-page routing layer and its page aliases remain later in the same 3,642-line `src/index.js`. This creates two competing presentation/routing implementations in the repository. The clean route table is registered first, so overlapping paths are handled by the clean frontend; legacy files still exist and may be referenced by non-overlapping routes, tests, or tooling. **Do not delete legacy pages until every route and asset consumer is mapped.**

### Verified stylesheet inventory

| Stylesheet | Lines | CSS rule blocks | Repeated selector groups (top-level scan) |
|---|---:|---:|---:|
| `frontend/styles/app.css` | 291 | 401 | 18 of the most frequent groups occur 2–3 times |
| `frontend/styles/admin.css` | 72 | 322 | 18 of the most frequent groups occur 3–5 times |
| `src/styles/homepage.css` | 1,136 | 390 | 18 of the most frequent groups occur 4–7 times |
| `src/styles/site-system.css` | 1,834 | 606 | 18 of the most frequent groups occur 2–5 times |
| `src/styles/passage-studio.css` | 558 | 322 | 18 of the most frequent groups occur 2–4 times |

The repeated selectors are confirmed. They are not yet classified as accidental overrides versus responsive/state variants. The clean frontend explicitly loads `tokens.css`, `app.css`, and `admin.css`; the legacy homepage explicitly loads `global.css`, `homepage.css`, and `exam-categories.css`. These are separate application shells, not interchangeable style files.

### File disposition

- `src/index.js`: **rewrite candidate**, but only after extracting and testing the complete API/route contract. Do not perform a blind rewrite.
- `frontend/styles/admin.css`: **canonical rewrite candidate**; selector duplication is high. Preserve all breakpoints, state variants, and Passage Studio layouts during consolidation.
- `frontend/styles/app.css`: **canonical rewrite candidate**; consolidate repeated base selectors while retaining responsive and component states.
- `src/styles/homepage.css`, `src/styles/site-system.css`, `src/styles/passage-studio.css`: legacy shell styles; do not merge into the clean frontend styles. First map which still-active non-overlapping routes consume them, then remove the legacy shell as a complete unit if no required feature depends on it.
- `package.json`: leave unchanged until the browser parser build and postinstall patch are audited together; the patch is currently a deliberate compatibility step for `word-extractor`, not proven dead code.

### Verification status

The cleanup commit `38bec4f` passed Passage Studio Quality; its CI run was cancelled when the follow-up ledger commit arrived. Current HEAD is `7751ca5`; Passage Studio Quality #1937 passed, while CI #1672 is still running the full local D1 migration and regression pipeline. No production Worker deployment has completed for these documentation-only commits.


## Frontend asset-loading consolidation — 2026-12-28

### Changes committed to `main`

- `frontend/index.html`: removed the global `/frontend/styles/admin.css` stylesheet reference. Public/student routes now load only the shared tokens and app stylesheet.
- `frontend/app/main.js`: added an idempotent admin stylesheet loader and await it before importing/rendering the admin workspace. The stylesheet remains isolated and is loaded on admin workspace routes only; the admin sign-in page does not load the full workspace stylesheet.
- `tests/rebuild-frontend.test.js`: added a regression test that asserts the admin stylesheet is absent from the global shell and loaded before the admin workspace module.

### Verification

- Commits: `f6d894c`, `3508929`, `117302a`.
- CI #1675 and Passage Studio Quality #1940 started for `3508929); their runs are not yet final.
- The test addition at `117302a` is newer and will receive its own full CI and Passage Studio Quality runs.
- These are performance/asset-boundary improvements, not a full stylesheet rewrite. The canonical CSS rewrites remain pending until responsive, state, component and admin-workspace rules are mapped and tested.
- No production Worker deployment has completed; these commits do not carry the explicit `[deploy]` release marker.

### Current completed-file policy

`frontend/index.html` and `frontend/app/main.js` are provisionally corrected for stylesheet loading only. They are not marked fully complete until the latest regression and browser checks pass. The full file-by-file audit remains open.


## Administrator workspace stylesheet rewrite — 2026-12-28

### Completed on `main`

- Replaced the appended multi-generation `frontend/styles/admin.css` with one canonical administrator stylesheet. The prior file contained repeated workspace, rail, topbar, content, navigation, profile, toolbar and Passage Studio rules that overrode earlier declarations.
- Added complete styling for the current Passage Studio workflow: source upload, progress stages, destination groups, per-profile formatting, extraction preview, profile preview, draft summary, and collapsible passage library.
- Added coherent layouts for overview, profile registry/editor, students, roles, diagnostics, tables, status states, passage editor and mobile breakpoints.
- Completed a follow-up selector-coverage check for the profile registry cards so all classes used by the current admin module have a stylesheet owner.

### Regression verification

- `tests/rebuild-frontend.test.js` now checks required admin and Passage Studio selectors, the module's expected class hooks, and responsive breakpoints.
- Passage Studio Quality #1944 passed.
- CI #1679 passed: fresh local D1 migration chain, parser build, isolated grouped passage imports, exact seven-group profile catalogue, asset allowlist, full test suite, D1/static asset routing, Chromium checks across website pages, and clean frontend route/interaction smoke checks.
- Commits: stylesheet rewrite `67e25f7`, selector regression test `6046066`, and follow-up profile-card coverage in the commit below.
- This stylesheet work is not deployed. Production deployment remains gated on the complete release batch and explicit deployment verification.

### Next file under audit

`frontend/app/admin.js` is the next candidate. It is approximately 58 KB and contains 34 functions covering admin routing, profile configuration, Passage Studio extraction/import, preview, library actions and role/diagnostic pages. Its route, API, state and event contracts will be mapped before any rewrite.


## Administrator module contract audit — 2026-12-28

- Audited the 58 KB `frontend/app/admin.js` module and mapped its 34 functions, 18 event listeners, admin API calls, and dynamic Passage Studio parser import.
- Cross-checked the module's API paths against the Worker route registry in `src/index.js`; the referenced admin endpoints are present, including resumable passage import, profile updates, role assignment, student status, audit and diagnostics.
- Fixed the Student profiles sidebar state: the route now activates the dedicated `student-profiles` navigation item instead of the Students item.
- Matched the diagnostics status pill to the Worker response contract (`healthy`, `attention`, `degraded`) with explicit success, warning and failure styles.
- Added regression coverage for both the route/navigation contract and the server diagnostics status values.
- No wholesale rewrite of `admin.js` was warranted from this pass: the confirmed functional issue was isolated to the navigation key. Continue auditing Passage Studio import/retry behavior and the remaining admin actions before marking the module complete.
- Verified: full CI #1703 and Passage Studio Quality #1968 passed, including the admin diagnostics and student-profile navigation regressions. No production Worker deployment has completed.


## Passage Studio interaction and retry rewrite — 2026-12-28

### Defects confirmed in `frontend/app/admin.js`

- Destination selection referenced a removed `#studio-format` control; the selection handler could throw before import.
- Per-profile formatting cards were defined but never rendered or wired to update state.
- Profile search and preview selectors had no event handlers.
- Passage library records were never loaded when the collapsed library opened.
- A saved partial import could be stranded by clearing selected destinations while destination checkboxes were locked.
- The first navigation/status fix was retained; its negative regression assertion was narrowed to the actual `renderStudentProfiles` function after the broad test regex matched an unrelated Students navigation link.

### Consolidated correction

- Rewired selection to render independent per-profile formatter controls and refresh the preview.
- Added delegated formatter change handling and persisted per-profile format/font/spacing/alignment settings with resumable import drafts.
- Removed the stale global format-selector dependency; each destination profile now retains its own allowed format and formatter snapshot.
- Added profile search filtering, preview destination/passage change handling, and lazy passage-library loading on first open.
- Locked the clear-selection action during a resumable import and preserved the selected profile set for retry.
- Added regression coverage for the full Passage Studio interaction contract.

### Verification

- The prior CI failure was a test-scope false positive, not an application regression. The selector assertion was narrowed to the renderer function.
- Full CI #1703 and Passage Studio Quality #1968 passed the consolidated Passage Studio interaction and retry implementation.
- No production Worker deployment has completed.


## Passage Studio import-state integrity — 2026-12-28

- Locked destination checkboxes, clear-selection, draft difficulty and all per-profile formatting controls as soon as a resumable batch is prepared. This prevents a user from changing visible settings after immutable formatter snapshots and candidate IDs have already been saved.
- Applied the same lock when restoring a saved batch after reload, so resumed imports cannot diverge from the saved snapshot.
- Added `profileFormatStateFor(profile)` as the single resolver for per-profile formatting. It merges defaults, restores saved settings, and falls back to currently allowed formats and fonts if a profile configuration has changed since the draft was saved.
- The dedicated Passage Studio Quality run #1968 and full CI #1703 passed after the state-integrity follow-up.

## Timed-test lifecycle and result recovery audit — 2026-12-28

### Files and contracts reviewed
- `frontend/app/test.js`: session initialization, server-started countdown, paper-to-screen first-keystroke timing, keyboard/input restrictions, retype passes, timeout/early submission, completion retry and result rendering.
- `src/index.js`: authenticated session listing, server-authoritative session completion, immutable attempt snapshots, result creation and result-analysis ownership checks.
- `src/typing-evaluator.js`: Unicode normalization, keystroke counting, grapheme-aware character alignment, word-level alignment and saved-analysis summary.
- `frontend/app/results.js` and `frontend/app/student.js`: result history/detail/analytics, authenticated dashboard, active profile links and passage-library routing.
- `frontend/styles/app.css`: shared public shell, student workspace, timed simulator, result reports and responsive layouts.

### Verified corrections and behavior
- Timed result recovery is implemented for lost completion responses: the client checks the authenticated session record before deciding whether to retry completion.
- A completed attempt remains locked while the saved result is recovered; the student can retry result retrieval without repeating or changing the transcript.
- Result creation is idempotent per practice session. A duplicate-save conflict returns the existing result ID when detected before insert; an insert race is safely rejected by the unique session constraint and can be recovered on retry.
- Result reports are rebuilt from the server-owned transcript and the immutable rule snapshot. They show profile-specific gates, metrics, supported error classifications, and original-versus-typed text.
- Retake and return links preserve the same profile and passage identifiers.
- Session list retrieval is student-scoped; result analysis is student-scoped; scoring is derived from server timing and the saved attempt snapshot.

### Verification
- Full CI run #1703 passed, including the parser build, full Node test suite, D1 migration/catalogue checks, static asset routing, Chromium page smoke checks and clean frontend interaction smoke checks.
- Passage Studio Quality run #1968 passed.
- Production D1 was independently checked read-only on 2026-12-28: migration ledger through 0041; 41 unique active profiles with counts 3 / 6 / 14 / 2 / 5 / 4 / 7; no duplicate profile codes; existing users, student profiles, passages, practice sessions and results remain present.
- No production data was modified by this verification.
- No deployment has been triggered for this audit batch.

### Disposition
The timed-test completion/recovery contract and the clean student result-return flow are verified for this batch. This does not close the broader file-by-file audit: the Worker route monolith, exam-specific rule modules, remaining admin actions, public pages, and full CSS/asset inventory remain open.

## Seven-family profile, frontend and release-gate audit — 2026-12-28

### Profile-rule review
- Rechecked the 41-profile catalogue across AIIMS CRE (3), AHC (6), CAPF (14), Delhi Police (2), SSC (5), RRB NTPC (4), and UP Police (7).
- Reviewed native profile source and regression coverage for CAPF force-specific paper-to-screen mode, Backspace rules, five-percent error allowance, ten-word penalty, and locked Times New Roman / Mangal font families.
- Reconciled the CAPF scope comment so it accurately includes all six configured forces, including Assam Rifles.
- CAPF English font assertions now enforce Times New Roman only; Hindi assertions enforce Mangal only. The updated regression suite passes.
- Reviewed AIIMS CRE, AHC, Delhi Police HCM, UP Police and shared timed-session policy modules alongside their profile-specific regression suites. Provisional values remain explicitly provisional and are not converted into official qualification gates.

### Frontend and administration review
- Reviewed the clean frontend route dispatch, shared student shell, dashboard, results history, result detail, analytics, timed-test recovery, administrator workspace, Passage Studio import lifecycle, and lazy-loaded administrator stylesheet.
- Confirmed there is no manual student exam-profile creation step in the clean registration/dashboard flow.
- Confirmed student/admin tokens are isolated, the admin shell routes to its own workspace, and admin-only CSS is loaded only for administrator routes.
- Reviewed route and browser smoke coverage, result filtering, profile-scoped history, result reconstruction and return-to-passage-library behavior.

### Current verification and release gate — 2026-12-28

- Latest pre-release main revision: `45495907bfff4d5bf4664d7642517b3bf5d744a1`.
- Full CI #1726 passed: fresh local D1 migration chain, parser build, public asset allowlist, grouped passage-import integration, exact seven-group/41-profile catalogue, every-page asset audit, 699-test regression suite, Chromium page smoke checks and clean route/interaction smoke checks.
- Passage Studio Quality #1991 passed, including the Passage Studio import, profile selection, full 500-record library page, admin count, retry and release-gate regressions.
- The first release-marker attempt (`c8344fc`) failed its regression suite before the `Deploy production Worker` step. The Worker deploy and post-deploy health steps were skipped; no production Worker update occurred. Later release-marker commits were superseded by additional audit fixes before their CI could complete.
- Production promotion now runs only after a successful `CI` workflow on `main` whose release commit message contains both `[deploy]` and `[ci-release]`, or through the manual dispatch requiring the explicit `release` confirmation and verified-D1 input. There is no direct push deployment path, avoiding duplicate promotions.
- This release commit carries both markers. The deployment workflow will run only after this commit's CI succeeds, then repeat the local migration, parser, asset, passage import, catalogue, browser, Worker binding and live API checks.

## Student workspace and timed-result reliability — 2026-12-28

- Added `frontend/app/student-shell.js` as the shared student workspace shell for dashboard, passage library, result history, analytics and account pages. Navigation highlights the active route and sign-out is consistent.
- Made the account email read-only because email changes require a separate verification workflow. Added regression coverage confirming student account-profile endpoints remain protected by database-backed student authentication.
- Hardened `frontend/app/test.js` result submission: a lost session-completion response is reconciled against the authenticated session record; duplicate result responses reuse the existing result ID; a completed attempt remains locked while result recovery is retried.
- Timed attempts start automatically with the configured exam rules; there is no free-practice path.

## Passage Studio and admin library — 2026-12-28

- Passage Studio and the admin overview request `limit=500`, matching the Worker endpoint's maximum supported page size. The overview count is based on the loaded records rather than an unrelated default page size.
- The existing import flow continues to support grouped multi-profile assignment and resumable import state. The latest Passage Studio Quality suite passed.

## Display mode and exam input policy — 2026-12-28

- Separated visual display modes (`highlighted`, `unhighlighted`, `paper-to-screen`) from the profile's actual input mode (`screen-to-screen` or `paper-to-screen`).
- The client resolves the permitted display mode from the profile, and the server maps submitted display metadata to an input mode before validating it against the profile's allowed modes. Highlighting can no longer bypass a paper-to-screen profile requirement.

## CAPF font and input rules — 2026-12-28

- CAPF direct and joint profiles lock English to Times New Roman and Hindi to Mangal. The ITBP Backspace description and Assam Rifles catalogue comment were corrected.
- A read-only production D1 query checked all 14 CAPF direct/joint profile rows; `native_exam_config` has no stored font overrides. No production D1 data was changed.

## Stylesheet consolidation — 2026-12-28

- Consolidated `frontend/styles/admin.css` into one canonical administrator stylesheet covering dashboard, profiles, Passage Studio, roles, diagnostics and responsive layouts.
- Reorganized the information-page and exam-passage section of `frontend/styles/app.css`; scoped `.exam-passage-card .passage-number` so it no longer changes the student passage-list component.

## Production D1 verification — 2026-12-28

- Read-only Cloudflare D1 checks against `typing-skill-zone-current` confirmed the production migration ledger contains versions 0037–0041, `users.candidate_category` exists, and `passage_source_versions.source_format` exists.
- Production catalogue query returned 41 active profiles: AIIMS CRE 3, AHC 6, CAPF 14, Delhi Police 2, SSC 5, RRB NTPC 4 and UP Police 7; no duplicate codes and no non-active examination rows.
- Production configuration reads confirmed AIIMS CRE Hindi is Mangal Inscript with Kruti Dev 010 branch-restricted, UP Police Computer Operator targets are 500 English / 400 Hindi words, and UP Police ASI Accountant Hindi remains practice-only with no unsupported target.
- These verification queries were read-only. No production D1 writes, resets, drops, truncates or restores were performed.

## Remaining release gate

The audited code and regression checks are ready for promotion. Deployment is not considered complete until the CI-triggered production workflow succeeds and the live domain, D1 health, all 41 profile counts, frontend routes, private-asset blocking and post-deploy API checks pass.

## Final backend, evaluator, simulator and frontend source audit — 2026-12-28

### Backend and security
- Mapped all 79 Worker route registrations and checked the route-level authentication boundaries: public health/auth/catalogue routes, student-owned practice/result routes, protected account-profile routes, admin-only routes and institute administration.
- Confirmed `/api/user/profile` GET/PUT are covered by `authMiddleware` and `studentMiddleware`; added `tests/user-profile-auth-coverage.test.js` so this cannot regress.
- Reviewed `src/middleware/auth.js`: JWT signature/expiry validation, database-backed session hash and revocation checks, active-account validation, current database role resolution, student-role guard and admin permission checks.
- Reviewed `src/db.js` and `wrangler.toml`: request-time adapter only binds the existing D1 database; schema creation remains migration-only; Worker and assets share the existing D1 binding.
- The local asset security smoke test confirms the four required browser assets are served and ten private repository/server paths are blocked.

### Exam policy, evaluator and timed simulator
- Reviewed `src/up-police-typing-config.js`, `src/practice-profile-policy.js` and `src/timed-session-policy.js`. Officially specified requirements remain distinct from provisional simulator defaults; unspecified SI/ASI values do not become qualification gates through administrator overrides.
- Separated the display presentation (`highlighted` / `screen-to-screen`) from the exam input policy (`screen-to-screen` / `paper-to-screen`). The server maps display metadata back to the required input mode before accepting a session update.
- Reviewed `src/typing-evaluator.js`: Unicode code-point stroke counts, grapheme-aware character edit distance, word-level alignment, split/merge/transposition diagnostics, spacing classification and linear-space long-passage alignment.
- Confirmed the canonical timed-test page is `frontend/app/test.js`; it starts the configured timed attempt, begins paper-to-screen timing on first input, hides live speed/error metrics, applies profile keyboard restrictions and retains the completed transcript during result recovery.
- The complete regression matrix covers exact text, invisible formatting characters, omissions, insertions, near-miss spelling, case/punctuation, split/merged words, transpositions, Hindi stroke counts, qualification gates and timed-session lifecycle.

### Passage Studio, page-size and styling
- Reviewed `src/components/passage-extractors.js` as the source for the generated browser parser bundle. The parser build is transactional and the extraction suite covers TXT, RTF, PDF, DOCX, legacy DOC, Markdown, passage markers, structured headings and CSV quoting.
- Corrected the clean administrator overview and Passage Studio library to request the Worker-supported maximum of 500 passages, and aligned the overview label with the actual loaded page size. Added regression assertions for both.
- Reviewed `frontend/styles/app.css`: repeated selectors occur in distinct responsive media contexts; no duplicate selector rules were found within the same context. They are responsive overrides, not duplicate same-context patches, so no risky stylesheet rewrite was justified.
- The administrator stylesheet remains lazy-loaded only for admin routes; the public shell does not globally load administrator CSS.
- Legacy pages and components were not deleted solely by filename. Existing route aliases and parser build dependencies remain mapped; removing them requires a separate verified route/dependency retirement rather than breaking reachable functionality.

### Release-candidate verification
- Full CI run #1726 passed on the audited pre-release revision: fresh local D1 migration chain, browser parser build, private-asset security, grouped passage import integration, exact 41-profile catalogue, complete website asset audit, full regression suite, D1/static asset binding checks, Chromium page smoke checks and clean frontend interaction smoke checks.
- Passage Studio Quality run #1991 passed on the same revision.
- The latest production D1 checks remain read-only: migrations through 0041, exactly 41 unique active profiles across the seven approved groups, no duplicate codes, and existing user/student/passage/session/result records preserved.
- No production D1 writes, schema reset, drop, truncate or restore were performed during this audit.
- This earlier marker candidate was superseded by follow-up result-report and legacy-route fixes before deployment. No production Worker update was made; the current candidate is recorded below.

## Final result-report, legacy-route and production release candidate — 2026-12-28

### Final simulator and result report
- Added character-level expected-versus-typed rendering to the canonical result page, with correct characters and erroneous characters distinguished visually.
- Added full/half classifications for omissions, extras, spelling, transposition and spacing, plus AHC deduction/qualification metadata in the saved report.
- Corrected literal whitespace visualisation so actual tab, carriage-return and line-feed characters display as visible markers; distinguished an omitted typed word from an extra word with no reference counterpart.
- Insufficient attempts explicitly show unchecked errors as “Not checked” and unevaluated metrics as “Not evaluated”, rather than implying zero errors.
- Added runtime tests that invoke the actual result renderer for character differences, omissions, extras, spacing and insufficient attempts. Preserved server-side AHC result metadata assertions.

### Legacy route retirement
- Redirected old student dashboard aliases to the canonical student workspace routes, preserving query parameters.
- Redirected duplicate admin exam/profile and audit-log aliases to the single clean admin profile registry and audit view.
- Redirected legacy pricing/subscription routes to the free registration/dashboard flow; no retired paid page is exposed from these aliases.
- Preserved institute and content routes where no equivalent clean replacement exists rather than deleting functionality without a replacement.

### Release-candidate verification
- Full CI run #1759 passed on commit `c25558e5d14d237cd861e42413e238c6484a8e8a`: fresh local D1 migrations, parser build, private-asset security, grouped passage import integration, exact 41-profile catalogue, complete website asset audit, full regression suite, D1/static routing checks, Chromium smoke checks across all website pages, and clean frontend route/interaction checks.
- Passage Studio Quality run #2024 passed on the same commit.
- Production D1 remains verified read-only through migration 0041 with exactly 41 unique active profiles across the seven approved families; existing user, student, passage, practice-session and result records remain preserved.
- No production D1 write, reset, drop, truncate or restore was performed.
- The release-marker commit `47850aae5601afdfca6fe87d2a27922214b60cda` passed CI and was deployed successfully to production. The completed deployment and live verification are recorded below.

## Production deployment and live verification — 2026-12-28

- **Production release workflow:** run #372 — successful.
- **Deployed main commit:** `47850aae5601afdfca6fe87d2a27922214b60cda`.
- **Cloudflare Worker:** `typing-skill-zone-v2`.
- **Deployed Worker version:** `1ef06111-c086-49e0-842b-e0a2e20243f9`.
- **Live domain:** https://typingskillzone.in.
- **Post-deploy health:** passed; API confirmed a healthy Cloudflare D1-backed Worker.
- **Profile catalogue:** passed; exactly 41 active profiles, with family counts AIIMS CRE 3, AHC 6, CAPF 14, Delhi Police 2, SSC 5, RRB NTPC 4 and UP Police 7.
- **Frontend routing:** passed; all 25 production frontend routes returned the rebuilt application shell.
- **Repository security:** passed; all 10 tested internal source/configuration/documentation paths returned HTTP 404.
- **Production database protection:** deployment changed the Worker only. Production D1 was not reset, dropped, truncated, restored or replaced; the separately verified migration ledger remains through 0041 and existing user, student, passage, session and result data remain preserved.
- **Release gates:** CI run #1760 and Passage Studio Quality run #2025 passed on the exact deployed commit before production promotion. The production workflow repeated the local migration, asset-security, passage-import, catalogue, website-audit, complete regression and browser checks before deployment.

**Deployment status: complete.** The release is live and the automated production verification passed.


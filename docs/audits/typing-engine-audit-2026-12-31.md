# Typing Engine Audit — 31 December 2026

## Objective

Audit the timed typing workflow from examination/profile resolution through passage rendering, input handling, timing, scoring, result reconstruction and A4 reference-sheet export. Preserve the existing Hono/Cloudflare Worker + D1 architecture and the approved seven-group, 41-profile catalogue.

## File-by-file review

| File | Area reviewed | Disposition |
|---|---|---|
| `test.html` | Test shell, start modal, interface selection, responsive layout, keyboard input and result containers | Fixed display-mode selection and short-viewport layout; cache version advanced |
| `src/components/typing-test-engine.js` | Legacy session lifecycle, timer start, early submission, input restrictions, word cursor, retype completion, result save and PDF handoff | Fixed display/input mode separation, server-clock anchoring, early-submit guard, paste/drop bypass and hot-path DOM/retype analysis costs |
| `frontend/app/test.js` | Canonical rebuilt test route, server timer, display-mode URL resolution, active-word cursor, paper-to-screen PDF, retype completion, keyboard restrictions and saved result rendering | Fixed first-key timer consistency, active-word cursor off-by-one, repeated full-passage retype analysis, per-keystroke reference DOM sweeps, paste/drop bypass and profile-normalized full-mistake labels |
| `src/typing-evaluator.js` | Unicode keystrokes, word/character alignment, omissions, insertions, split/merged words, transpositions and long-passage alignment | Reviewed; existing bounded-memory alignment and diagnostic classifications retained |
| `src/components/typing-analysis-view.js` | Summary metrics, typed/reference comparison, error labels and spacing diagnostics | Fixed profile-normalized full-mistake labels and rendered per-word diagnostics in the typed transcript |
| `src/components/passage-pdf.js` | Formatter parsing, A4 geometry, wrapping, Unicode, rasterization and PDF page tree | Fixed invalid formatter input, unbroken-token wrapping, grapheme integrity, profile fonts, memory-heavy base64 conversion and unreadable shrink-to-fit |
| `src/components/passages.js` | Published passage cards and library PDF downloads | Fixed profile-aware font handoff to PDF export |
| `src/components/result-detail.js` | Saved report reconstruction and result-analysis rendering | Cache version advanced for the updated shared analysis renderer |
| `src/components/results.js` | Result history, qualification status, filters and CSV export | Reviewed; existing pagination and verified/practice-only separation retained |
| `src/practice-profile-policy.js` | Allowed input modes and display-mode mapping | Reviewed; used as the authoritative mapping for presentation-mode availability |
| `src/timed-session-policy.js` | Timed duration and early-submission policy | Reused by the typing room to keep client submission behaviour aligned with server policy |
| `src/aiims-cre-config.js` | AIIMS CRE English/Hindi and DEO Grade A profile rules | Added explicit scoring strategy metadata to all three approved variants |
| `src/ahc-typing-config.js` | AHC post/language rules, marks and word deductions | Added explicit scoring strategy and qualification/practice status for all six variants; Stenographer remains practice-only pending shorthand evaluation |
| `src/delhi-police-hcm-config.js` | Delhi Police HCM English/Hindi duration, marks and controls | Made official/non-practice qualification status explicit for both variants |
| `src/up-police-typing-config.js` | UP Police post/language profiles and provisional rules | Reviewed; existing language and qualification guards retained |
| `src/native-exam-profiles.js` | SSC, RRB NTPC and CAPF HCM profiles | Restored both missing joint CAPF HCM profiles so all 23 allowlisted native codes resolve; wired the joint scoring strategy to the CAPF penalty evaluator and retained the force-specific SSB Backspace exception |
| `src/index.js` | Server-authoritative session timing, saved attempt snapshots and report reconstruction | Reviewed; server-side scoring remains authoritative and no database/schema mutation is included |
| `src/styles/site-system.css` | Result report token, error and spacing-detail styles | Reviewed; existing styles support the new inline diagnostic labels |

## Entry points and cache versions

| File | Area reviewed | Disposition |
|---|---|---|
| `frontend/app/main.js` | Canonical route dispatch and dynamic test-module loading | Updated the test module cache key |
| `frontend/index.html` | Canonical frontend shell and module entry | Updated the main module cache key |
| `test.html` | Legacy test shell and engine module entry | Updated the legacy engine cache key |
| `passages.html` | Student passage library module entry | Updated the passage-library cache key |
| `result-detail.html` | Saved result detail module entry | Updated the result-detail cache key |

## Regression test files

| File | Coverage added or updated |
|---|---|
| `tests/frontend-test-engine.test.js` | Canonical timer, retype boundary, active-word cursor, paste/cut/undo restrictions, navigation recovery, result flags, A4 handoff and return navigation |
| `tests/passage-pdf.test.js` | Formatter normalization, CSS-pixel to 300-DPI font sizing, profile font mapping, Unicode wrapping, long passages and single-page PDF structure |
| `tests/typing-profile-matrix.test.js` | Exactly 41 unique approved profiles and required runtime configuration fields |
| `tests/typing-analysis-view.test.js` | Error labels and shared error-checking flag normalization |
| `tests/typing-result-error-labels.test.js` | Full/half error classification after profile normalization |
| `tests/native-exam-profiles.test.js` | CAPF joint profiles, CRPF Kruti Dev font pairing and native profile configuration |
| `tests/capf-joint-scoring.test.js` | CAPF joint 5% allowance and excess-error penalty |
| `tests/practice-profile-policy.test.js` | Independent input/display mode resolution |
| `tests/timed-session-policy.test.js` | Server-clock alignment, early-submit policy and legacy editing bypass prevention |
| `tests/student-passage-experience.test.js` | Passage presentation, active-word cursor and profile-specific student workflow |
| `tests/typing-engine-layout.test.js` | Short viewport, landscape and mobile typing workspace layout |
| `tests/results-filtering.test.js`, `tests/phase-5-student-workflow.test.js`, `tests/phase-7-simulator-results.test.js` | Saved result navigation, filters, report rendering and cache-version contracts |
| `tests/frontend-design-system.test.js` | Frontend entry, responsive design and WCAG contrast assertions |

## Defects fixed

1. **Display-mode policy conflation:** the legacy engine resolved a presentation mode using the input-mode resolver. It also filtered radio options by comparing presentation values directly with input-mode values. Highlighted mode was therefore collapsed or hidden for screen-to-screen profiles. The engine now maps each display mode to its required input mode and exposes only compatible presentation choices.
2. **Timer drift:** the browser countdown previously started after the session-start request returned. It now anchors to the D1-backed `typing_started_at` returned by the server.
3. **Premature submission:** the client now applies the shared timed-session policy and prevents manual submission before the full duration where early submission is not permitted.
4. **Paste restrictions:** browser `beforeinput` and `drop` paths are blocked in addition to the existing paste event, preventing clipboard/drag-drop insertion bypasses.
5. **Per-keystroke DOM work:** the active typing path no longer removes feedback classes from every passage word on each input. Feedback is cleared once when the live aligner resets.
6. **Retype analysis cost:** full passage alignment is deferred until the final reference word is reached rather than recalculated on every keystroke for retype-enabled profiles.
7. **A4 formatter robustness:** JSON `null`, arrays, malformed strings and empty formatter data now normalize safely to a plain object.
8. **A4 long-token and Unicode wrapping:** long unbroken tokens are wrapped by grapheme cluster instead of being horizontally compressed; grapheme-aware segmentation is used where supported.
9. **A4 memory usage:** canvas export now uses `toBlob()` and releases the large backing store instead of allocating a large base64 data URL.
10. **A4 legibility and profile fonts:** the renderer enforces a readable minimum font size and applies profile-required default fonts when no passage-level override exists. Both test-room and passage-library downloads pass resolved formatter settings. CRPF Hindi now exposes a matching Kruti Dev 010 font option for its permitted keyboard path.
11. **Result error identification:** profile-normalized full spelling/transposition mistakes now receive full-mistake labels; typed response tokens and omission placeholders display the exact error category and spacing detail.
12. **Canonical retype hot path:** the rebuilt `frontend/app/test.js` route previously ran full-passage alignment on every input event for retype-enabled profiles. It now waits until the final reference word is reached, then caches the analysed text to avoid duplicate work.
13. **Canonical reference DOM work:** highlighted mode previously queried and cleared every active reference node on each keystroke. It now caches reference word nodes and changes only the previous/current active nodes.
14. **Canonical paste restrictions:** the rebuilt route now blocks `beforeinput` paste/drop/yank and drag-and-drop events in addition to the paste and Ctrl/Cmd+V handlers.
15. **Canonical result labels:** profile-promoted full spelling/transposition errors are explicitly labelled as full mistakes rather than falling through to generic half-mistake labels. CAPF, AHC and Delhi Police HCM affected-word scoring now promote partial diagnostics to full-mistake labels; UP Police normalizes only the error classes its full/half rules score as full. Both legacy and canonical result screens apply matching profile-aware label rules.
16. **Canonical A4 handoff:** paper-to-screen mode now uses the shared single-page PDF renderer instead of relying on browser print pagination.
17. **Timer retry and clock integrity:** a successful timer-start retry restores the running state; missing/invalid server timestamps are rejected rather than silently falling back to the client clock. The legacy countdown compensates for client/server clock offset.
18. **Navigation recovery:** active and result-recovery attempts warn before accidental unload; the timer is restored after back-forward cache navigation.
19. **Unattempted-word reporting:** result summaries distinguish the unattempted passage tail from zero-error attempts and expose the unattempted count separately.
20. **Canonical timer policy:** screen-to-screen sessions start their clock when the session opens; paper-to-screen sessions start on the first character so printing the A4 reference does not consume test time. All timer refresh paths now use a one-second cadence.
21. **Canonical active-word cursor:** the reference cursor advances only after a completed word separator, preventing the first keystroke from moving the highlight one word ahead.
22. **Missing joint CAPF profiles and scoring route:** both allowlisted CAPF joint HCM language codes were absent from the profile registry, and their strategy was not routed through the native CAPF evaluator. Complete common-rule configurations are now registered and scored with the CAPF 5% error allowance / 10-word excess penalty; force-specific editing controls remain explicit simulator defaults.

## Regression coverage added

- Formatter null/malformed/array handling.
- Unicode grapheme and long unbroken-token wrapping.
- Representative 525-word A4 body layout and a one-page PDF page tree with A4 MediaBox.
- Profile default font versus explicit passage font precedence, including CRPF Kruti Dev 010.
- Independent display/input mode resolution and legacy test-room wiring.
- Server start timestamp use, early-submit guard and paste/drop restrictions.
- Per-keystroke passage DOM sweep and retype-analysis performance guards.
- Canonical rebuilt-engine retype-boundary, paste/drop, first-key timer, active-word cursor and full/half result-label tests.
- Explicit resolution and configuration checks for both CAPF joint HCM language profiles.
- Seven approved profile groups: exactly 41 unique codes, with duration, input mode, keyboard settings, editing restrictions, practice-only status and scoring strategy.
- Profile-specific full/half error labels and inline saved-report diagnostics across AIIMS, AHC, Delhi Police HCM, UP Police, CAPF, SSC and RRB strategies.
- Joint CAPF HCM English/Hindi registry resolution, 5% allowance and 10-word excess-penalty scoring.
- Short desktop/landscape and mobile typing workspace layout.

## Validation status

The first PR CI run executed 792 tests and reported 790 passing with two failures: a stale SSB assertion that expected the previous resolver and missing explicit AIIMS scoring-strategy metadata. Both findings have been corrected, and additional regression tests have been added since that run. A later CI / Passage Studio run executed 793 tests and reported 791 passing with two failures: the passage-script cache-version assertion and a redundant profile-code identity assertion. Both test defects were corrected, and the canonical rebuilt engine received additional regression coverage afterward. A fresh full CI result for the latest branch head is required before merge.

## Change safety

- One consolidated PR against `main`.
- No production deployment.
- No D1 schema changes or database writes.
- No changes to the approved profile catalogue or historical attempt data.
- Existing server-authoritative scoring and attempt snapshots remain the source of truth.

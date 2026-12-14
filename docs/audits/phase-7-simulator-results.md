# Phase 7 — Typing Simulator and Result Experience

## Scope
Improve simulator feedback-policy enforcement and result navigation/accessibility without changing typing evaluation, qualification, timing, or persistence semantics.

## Changes
- The simulator now suppresses the live word-status counter and correctness/error highlighting whenever the selected examination profile sets `showErrorsLive: false`. This closes a feedback leak where a hidden header error metric could still be inferred from the live correct/partial/flagged counter and colored reference words.
- The live feedback status starts hidden until the selected profile explicitly allows it. Profiles that permit live feedback continue to use the existing word-state renderer.
- The result-history table's horizontal scroll wrapper is a named, keyboard-focusable region for assistive-technology and keyboard users.
- The detailed-result page's fallback passage-library link now points to `/passages`; the result controller continues to set the exam-specific passage URL after loading the saved result.

## Preserved behavior
- No changes to typing evaluators, error penalties, WPM formulas, marks, qualification thresholds, duration, passage parsing/formatting, input modes, backspace/paste policy, exam-profile loading, session creation, or result persistence.
- No schema, migration, production-data, authentication, authorization, provider, environment, or deployment changes.
- No merge or deployment.

## Validation
- Added source-level regression tests for suppressed live feedback, permitted live feedback, accessible result-history scrolling, and passage-library return navigation.
- CI must pass on the draft PR.
- Authenticated browser QA remains required for timed and free practice across representative profiles (Delhi Police HCM, AIIMS CRE, AHC, CAPF and a profile permitting live feedback), plus desktop/tablet/mobile result-history scrolling and result-to-passage navigation. Static tests do not replace this QA.

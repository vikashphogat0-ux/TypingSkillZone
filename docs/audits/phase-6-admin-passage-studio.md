# Phase 6 — Admin Dashboard and Passage Studio usability

## Scope
Improve administrator workspace readability, responsive behavior, and keyboard access while preserving existing administration APIs and passage-management behavior.

## Changes
- Passage Studio copy and control typography is increased across workflow labels, helper text, metadata, form controls, passage text areas, validation notes, and library rows. The existing IBM Plex and Noto Sans Devanagari font stacks are preserved.
- Corrected the Passage Studio CSS scope to target its actual `.passage-studio` wrapper class. The prior `#passage-studio` selector did not match the page markup.
- Passage library table retains horizontal scrolling for its dense data columns, but its scroll region now has a descriptive accessible name, keyboard focus, visible focus styling, and touch-friendly overscroll behavior.
- Compact-screen layouts stack major content panels and workflow stages, preserve usable two-column controls on tablet widths, and collapse forms to one column on narrow phones.
- Admin Dashboard metric labels, activity details, and panel headings have clearer visual hierarchy and more readable sizes. Small-screen panel headings stack without changing dashboard data semantics.
- Added regression tests for the rendered CSS scope, typography, responsive breakpoints, keyboard-accessible table scrolling, and dashboard data-source integrity.

## Safety boundaries
- No API, schema, migration, production database, or production-data changes.
- No authentication, role/permission, payments, exam profile, passage parsing, passage formatting, publishing, assignment, or scoring behavior changes.
- No provider, hosting, environment, or deployment configuration changes.
- No merge or deployment.

## Validation
- Existing Passage Studio markup and management regression tests remain applicable.
- New Phase 6 source-level regression tests cover CSS targeting and accessibility markup.
- CI, Backend Security, and Passage Studio Quality workflows must pass before this phase is considered validated.
- Authenticated browser/device QA remains required at desktop, tablet, and mobile widths, including keyboard-only passage-library scrolling, Hindi/Devanagari preview rendering, file import review, save, publish, archive, and assignment flows. Static source tests cannot prove the live workflows.
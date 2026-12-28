# TypingSkillZone — clean product rebuild

## Goal
Replace the legacy multi-page presentation layer with a single coherent product experience while retaining the existing Hono Worker, Cloudflare D1 schema, authentication/session contracts, passage lifecycle, and verified exam-rule adapters. This is a replacement architecture, not a CSS override layer.

## Non-negotiable invariants
- Cloudflare Workers + Hono remains the application runtime; D1 binding `DB` remains authoritative.
- Do not reset, drop, truncate, or recreate the production database.
- Preserve existing account, passage, attempt, result, email, and audit data.
- Keep public student authentication and administrator authentication isolated. Student credentials and tokens must never be read by admin pages or vice versa.
- The seven allowed exam families are AIIMS CRE, Allahabad High Court, CAPF HCM, Delhi Police HCM, SSC CHSL/CGL, RRB NTPC, and UP Police. No generic "Other" catalogue family and no arbitrary profile creation.
- Exam rules must be sourced from the canonical profile adapters and immutable attempt snapshots. UI values are display-only; the server remains authoritative.
- A test is timed by default. Selecting a passage launches the configured test without an extra mode-selection dialog. Do not expose live WPM/error statistics during the attempt.
- Deploy only after all route, browser, evaluator, migration, and production-readiness checks pass.

## Replacement architecture
The new frontend is developed in an isolated `frontend/` source tree. It owns its own HTML entry, design tokens, components, route resolver, API client, page modules, and interaction state. It must not import legacy CSS or depend on legacy global selectors. Once the new public, student, test/result, and admin surfaces pass acceptance checks, Hono page aliases are switched as one controlled release and the old HTML/CSS presentation files are retired after route-usage verification.

### Frontend layers
1. **Design tokens:** palette, typography, spacing, radii, elevation, focus, motion, breakpoints.
2. **Primitives:** buttons, fields, badges, cards, tables, dialogs, notices, empty/loading/error states.
3. **Shells:** public navigation/footer, student workspace, isolated admin workspace, distraction-free test room.
4. **Feature modules:** catalogue, exam detail, passage library, timed simulator, result review, dashboard/analytics, profile, Passage Studio, profile/rule administration, students, institutes, roles and audit.
5. **Data layer:** typed-by-contract fetch helpers, separate student/admin credential stores, request cancellation, explicit error states and no optimistic success for destructive operations.

### Visual direction
- Navy `#101C35`, blue `#1769FF`, gradient/deep navy `#1C3765`, canvas `#F4F7FC`, white surfaces, ink `#17243B`, muted text `#53647D`, border `#E3E9F2`, footer `#0B1426`.
- IBM Plex Sans for UI, IBM Plex Sans Condensed for display headings, IBM Plex Mono for passage/test data, Noto Sans Devanagari for Hindi.
- Consistent 8px spacing rhythm, responsive grid, clear contrast, visible focus, reduced-motion support, stable loading skeletons, no layout shift.
- Exam catalogue is category-first: categories collapsed on initial view, expand to reveal official family/force emblems and profile cards. No generic emblems where a real supplied emblem exists.

## Delivery sequence
1. Inventory and contract map: routes, APIs, D1 tables/migrations, profile adapters, source provenance, tests, assets, deployment workflow.
2. Frontend foundation and public experience.
3. Authentication, student shell, exam selection and passage workflow.
4. Typing room and result lifecycle, with engine/evaluator parity tests.
5. Admin workspace and Passage Studio, including single-source multi-profile assignment and safe import recovery.
6. Profile reconciliation, exact seven-family allowlist, duplicate detection and admin controls.
7. Accessibility, responsive, performance, security and full browser regression.
8. Controlled route cutover, CI verification, separate production D1 migration verification, explicit deployment and live smoke tests.

## Acceptance gates
- Every page route has a defined owner and tested loading/empty/error/success state.
- Every visible action has a real, permission-checked outcome.
- Every exam profile has a unique canonical code, family, language, keyboard policy, duration, passage constraints, editing rules, evaluation strategy, qualification gates, provenance, and tests; unknown official values remain explicitly unverified rather than fabricated.
- Client and server scoring agree on approved vectors; server timing and rule snapshots determine saved results.
- Student and admin sessions can coexist in separate tabs without token leakage.
- Passage import is idempotent, resumable, source-preserving, and validates before publication.
- No production deployment or database mutation occurs until all release gates are green.

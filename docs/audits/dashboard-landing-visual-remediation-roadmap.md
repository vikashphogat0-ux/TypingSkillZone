# Dashboard, landing-page and visual remediation roadmap

Repository: `vikashphogat0-ux/TypingSkillZone`  
Baseline inspected: `main` at `ee0c36f7e11626402b3010b8e2812ba6bac42cdd`  
Policy: isolated pull requests; no production deployment without explicit approval.

## Phase status

| Phase | Scope | Status |
|---|---|---|
| 1 — Audit and baseline | Source/live route inventory, functional bug register, visual findings and access limitations | Complete |
| 2 — Theme foundation | Opt-in MyForexFunds token layer, representative visual fixture and deterministic visual-contract regression tests | In progress |
| 3 — Brand assets and accessibility | Favicon/PWA assets, manifest integrity, readable typography, WCAG contrast, focus/touch targets | Planned |
| 4 — Public landing and information pages | Homepage, catalogue, exam detail, About, pricing, guidelines, keyboard layouts, help and contact page UX/content | Planned |
| 5 — Student dashboard and workflow | Dashboard, practice, passage library, results, analytics, profile, subscription; fix profile/query routing and result filtering | Planned |
| 6 — Admin dashboard and Passage Studio | Overview, students, exams, institutes, roles, audit logs, native profile configuration, content, passage tables/forms/modals | Planned |
| 7 — Typing simulator and result experience | English/Hindi layouts, font fallback, keyboard indicators, timer, passage viewport, scoring presentation and result analysis visuals | Planned |
| 8 — Browser/device regression and release readiness | Authenticated E2E, desktop/tablet/mobile, accessibility, screenshot baselines, route smoke tests and final release review | Planned |

## Confirmed functional findings

| ID | Page/workflow | Finding | Planned phase |
|---|---|---|---|
| F-01 | Practice → passage library | Link sends `profileId`; passage page expects `examCode` or `code`. | 5 |
| F-02 | Dashboard → open practice | Dashboard sends `profileId`; practice controller reads `examId`. | 5 |
| F-03 | Dashboard → results | Dashboard sends `profileId`; results page does not apply a profile filter. | 5 |
| F-04 | Legacy next-test route | `/test/:profileId/next` redirects to an unsupported `/passages?profileId=` contract. | 5 |
| F-05 | Delhi Police HCM exam detail | Summary treats a marks-qualified profile as an accuracy-threshold profile. | 4 |
| F-06 | Guidelines / Keyboard Layouts / Help | Three named routes share one generic resources page rather than distinct task-focused content. | 4 |
| F-07 | Pricing | Page title/navigation imply pricing, but the page does not provide a verified price/plan comparison. | 4 |
| F-08 | Subscription | Page documents that billing/renewal information is not stored; this is a known capability gap, not a UI-only defect. Requires payment/provider-safe product decision before implementation. | 5 |

## Confirmed visual and design findings

| ID | Finding | Planned phase |
|---|---|---|
| V-01 | Declared PWA icon paths and favicon returned 404 in the live audit; manifest itself returned 200. | 3 |
| V-02 | Passage Studio contains many 8–11px labels, table text and buttons; its table is at least 1000px wide and depends on horizontal scrolling. | 6 |
| V-03 | Several muted text colors fail WCAG AA for normal text on white: #97A3B3 (2.56:1), #9AA5B4 (2.50:1), #8795A9 (3.04:1), #718198 (3.97:1). | 3, 4, 6 |
| V-04 | Homepage preview, hero notes, feature and FAQ copy use 8–11px text in places; info-page body copy is sometimes 13px. | 3, 4 |
| V-05 | Shared `.site-header` rules are declared at three positions in `site-system.css`, producing cascade ambiguity. | 3 |
| V-06 | Homepage stylesheet repeats mobile/responsive declarations and reduced-motion rules. | 3 |
| V-07 | Existing design tokens are not consistently used; page styles contain independent hardcoded colors, font sizes and dimensions. | 3, 4, 6 |
| V-08 | Student/admin dashboards, analytics, subscription and simulator require authenticated browser and real-device visual verification; no confirmed structural defect was established by source inspection alone. | 5–8 |

## Phase 2 acceptance criteria

- MyForexFunds core colors, type reference, spacing, radii and control tokens exist in a dedicated stylesheet.
- Theme variables are namespaced and opt-in; no production page imports or activates them.
- IBM Plex, IBM Plex Mono and Noto Sans Devanagari remain the application-safe font stacks.
- The extracted low-contrast link color is not used for active links; an accessible derived link/focus token is supplied.
- A representative fixture covers header, hero, CTA, cards, form controls and responsive footer.
- Node regression tests verify token values, scope isolation, fixture coverage, responsive/reduced-motion declarations and font preservation.
- Existing application routes, DOM, JavaScript behavior, API contracts, database, auth, payments, simulator and deployment configuration remain untouched.

## QA coverage limits

The repository currently has Node's built-in test runner and no declared Playwright/Puppeteer browser screenshot harness. Phase 2 tests are deterministic source-level visual-contract tests, not pixel-diff screenshots. Authenticated browser and screenshot baselines are explicitly scheduled for Phase 8 once a browser runner and authenticated test accounts are available.

## Safety boundaries

- Do not reset or migrate database/provider/auth/payment infrastructure.
- Do not change exam rules, scoring, simulator behavior or result history during visual-only phases.
- Do not invent pricing or billing capabilities.
- Do not use MyForexFunds logos, photos, copy or other protected assets; implement TypingSkillZone-owned visual assets.
- No merge or production deployment without explicit approval.

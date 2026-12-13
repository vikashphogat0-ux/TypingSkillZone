# Phase 4 — Public landing and information pages

## Implemented
- Consolidated the shared public header's structural declaration into one base rule. The dark navy treatment remains the intentional shared theme, with its mobile drawer styling retained.
- Removed the duplicate homepage reduced-motion media query while preserving the existing reduced-motion behavior.
- Increased homepage content copy, card descriptions, FAQ answers, proof-point text and footer links to readable sizes; compact type remains only for small decorative preview metadata.
- Increased public information-page card copy and copyright text.
- Improved supporting copy and metadata sizes on About, examination catalogue and exam-detail pages, including mobile overrides.
- Added a canonical `/resources` route and section-specific redirects: `/guidelines` to `#guidelines`, `/keyboard-layouts` to `#keyboard-layouts`, and `/help` to `#faq`.
- Added deterministic regression tests for the public page type scale, header rule consolidation, reduced-motion rule count and resource route targets.

## Pricing data limitation
The current pricing page does not contain a verified plan/price/feature matrix. No prices, billing periods, renewal terms or entitlements were invented in this phase. A real comparison table remains blocked until the owner confirms the actual plans, prices, billing cadence and included features.

## Explicitly out of scope
No student/admin dashboard workflows, exam profile configuration, typing simulator, scoring rules, authentication, payment processing, database schema/data, secrets or deployment settings are changed. The page routing changes are limited to public resource shortcuts.

## Validation
Run the repository's Node test suite and inspect the public pages at desktop, tablet and mobile widths. Browser-level visual review remains necessary for final layout acceptance.

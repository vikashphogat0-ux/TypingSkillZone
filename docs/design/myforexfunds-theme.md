# MyForexFunds-inspired theme foundation

## Status
Phase 2 foundation only. The stylesheet is intentionally opt-in and is not imported by the current application. No page markup, route, component behavior, API, authentication, database, payment or deployment configuration is changed.

## Source of truth
The reference extraction is documented in the retained `DESIGN.md` and `myforexfunds-theme-tokens.css` artifacts. This implementation keeps the measured core palette, Poppins reference family, 12px spacing unit, 14–18px card radii and pill controls.

## TypingSkillZone compatibility
- Poppins is recorded as the reference font but is not fetched or injected in this phase.
- The application-safe font aliases continue to resolve to IBM Plex Sans / IBM Plex Sans Condensed.
- IBM Plex Mono remains the simulator/monospace stack.
- Noto Sans Devanagari remains the Hindi stack.
- The source-extracted `#141A32` link color is retained as evidence only; it is not used as an active link color because it lacks sufficient contrast on the dark surfaces. The fixture uses the derived accessible `#AFC8FF` token.
- The green accent is used only as a subtle shadow, not as a major surface fill.

## Files
- `src/styles/themes/myforexfunds.css`: namespaced, opt-in token foundation.
- `tests/visual/myforexfunds-theme.fixture.html`: stable representative visual fixture.
- `tests/visual/myforexfunds-theme.fixture.css`: fixture-only presentation.
- `tests/myforexfunds-theme.visual.test.js`: deterministic visual-contract regression tests.

## Visual regression test scope
The repository currently uses Node's built-in test runner and does not declare Playwright, Puppeteer or a browser screenshot harness. These tests protect the theme token contract, component fixture coverage, responsive/reduced-motion declarations, contrast-safe link usage and non-integration with production pages. They are source-level visual regression guards, not pixel-diff screenshot tests. A browser screenshot baseline should be added in a later QA phase after a browser runner is approved and available.

## Activation
Do not activate this theme by adding `data-theme="myforexfunds"` to production pages or importing the stylesheet globally in Phase 2. Later page-by-page integration should be a separate PR with desktop, tablet, mobile and Hindi rendering checks.

# Phase 3 — Brand assets and accessibility

## Scope
- Replace manifest icon URLs that did not exist in the repository with one committed, scalable SVG app icon.
- Add the same SVG as the homepage favicon.
- Correct the shared muted-text semantic token to a palette value that reaches WCAG AA contrast for normal text on white.
- Add deterministic Node tests for icon-path integrity, manifest/favicon consistency, contrast ratio and preservation of the English/Hindi font stacks.

## Verified implementation details
- The prior manifest declared eight PNG icons under `/icons/`, while the repository had no `icons/` directory.
- The replacement SVG is square, uses the established navy/blue palette, and keeps its primary mark within a generous safe area for maskable use.
- `--color-text-muted` now resolves to `--color-slate-500` (`#66758B`), measured at approximately 4.69:1 against white.
- The existing IBM Plex and Noto Sans Devanagari font stacks are unchanged.

## Safety boundaries
No routes, page behavior, authentication, payments, exam profiles, scoring rules, database schema/data, Wrangler configuration, secrets or deployment workflows are changed. This phase is a reviewable source change only; it does not merge or deploy.

## Validation
Run `npm test` in the repository. The new tests are deterministic source/contrast checks. Browser installability and cross-device favicon rendering still require a deployed or local browser smoke test.

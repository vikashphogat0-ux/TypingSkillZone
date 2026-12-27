# TypingSkillZone site-wide visual and accessibility audit

**Date:** 27 December 2026  
**Repository:** `vikashphogat0-ux/TypingSkillZone`  
**Production URL:** https://typingskillzone.in  
**Audit baseline:** main at `f3f5ddf7bed086a0163fc08ca4cada801c57e8fa`

## Scope and method

- Crawled the public site and enumerated 57 same-domain URLs.
- Reviewed primary public page templates at desktop (1440 × 900) and mobile (390 × 844): homepage, About, examination catalogue, exam detail, pricing, resources, contact, privacy, terms, login, registration, password recovery/reset, and admin login.
- Ran axe WCAG 2.1 AA checks on primary public route templates and inspected visible control names, destinations, typography, and responsive overflow.
- Reviewed the shared student/admin shell, student workspace stylesheet, and Passage Studio stylesheet at source level. Authenticated workspaces were not interactively entered because they require an authorized session.
- The pre-change production-fix commit had green CI and Passage Studio Quality checks; this audit does not assign a baseline test count.

## Findings

| ID | Severity | Area | Finding |
|---|---|---|---|
| VIS-01 | High | Shared typography cascade | Global heading and paragraph selectors were more specific than page components. Intended light text in dark hero/CTA/footer surfaces was overridden by dark muted defaults. |
| VIS-02 | High | Shared footer | The production snapshot still served white minimal footers with pale foregrounds. The current main branch already contained a higher-specificity dark-footer correction that was not yet in the deployed Worker. |
| VIS-03 | High | Contrast | Muted text colors such as `#8794A7`, `#8794A8`, `#8B98AB`, `#8591A3`, `#97A3B3`, and `#8997AA` failed WCAG AA on light surfaces. The slate-500 token also fell below 4.5:1 on the site background. |
| VIS-04 | High | Homepage mobile layout | The desktop selector `.home-page .home-exam-grid` outranked the mobile single-column override. At 390px, the grid remained four columns and expanded the document to 639px. |
| VIS-05 | Review | Examination catalogue semantics | The live axe scan reported a required-child issue during loading. Current main source already marks the loading element as `role=listitem`, the grid as `aria-busy=true`, and clears busy state after fetch; recheck the cache-busted live DOM after release. |
| VIS-06 | Medium | About page | Light-section eyebrow labels and several 9–11px preview/copy labels lacked contrast. The hero workspace illustration already exposes an image role and accessible name. |
| VIS-07 | Medium | Exam detail | Breadcrumbs, metric labels, and secondary metadata failed contrast on light surfaces. |
| VIS-08 | Medium | Student workspace | Several muted descriptions and sidebar section/account labels were too light for their backgrounds. |
| VIS-09 | Medium | Passage Studio | Numerous 8–10px metadata labels and pale secondary colors reduced legibility. The passage table wrapper used hidden overflow while the table had a wide minimum width; row action and close buttons were undersized. |
| VIS-10 | Passed | Public controls | The public route review found no visible buttons or links missing accessible names. The regression suite now checks static root-page button names. |

## Remediation applied in this change

1. Reduced global heading and paragraph selector specificity so component-level colors work as authored.
2. Set the shared muted text token to `#53647D`, which exceeds 4.5:1 on white and `#F4F7FC`.
3. Retained and regression-tested the existing main-branch dark-footer correction; deployment is required for production to receive it.
4. Corrected light/dark section labels, preview metadata, and secondary text on the homepage and About page.
5. Corrected exam-detail breadcrumbs and supporting metadata.
6. Corrected student sidebar and workspace muted text.
7. Increased Passage Studio supporting-text sizes, corrected contrast, made its library table horizontally scrollable, and enlarged compact action targets.
8. Corrected the homepage mobile exam grid.
9. Added visual-system regression tests for palette contrast, cascade specificity, responsive grid behavior, catalogue loading semantics, and static button names.

## Verification boundaries

The public route templates were browser-reviewed. Authenticated student/admin pages were source-audited but not opened with a live account session. The release still requires the production deployment workflow and a post-deployment live axe/browser recheck. The live footer mismatch should disappear once the newer main revision is deployed.

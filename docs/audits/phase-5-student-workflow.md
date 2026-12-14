# Phase 5 — Student dashboard and workflow remediation

## Scope
Repair student navigation and result filtering without changing the established student journey:

Examination catalogue → selected exam page → that exam's published passages → timed/free practice under that exam's configured rules → saved result analytics → return to the same exam's passage section.

## Changes
- Dashboard exam-profile cards now open the matching passage library using the examination's canonical `examCode`; the results action retains the student's profile ID as a scoped history filter.
- Practice-centre profile cards now open the matching passage library directly instead of passing a profile ID to a page that expects an exam code.
- Passage Library accepts legacy `profileId` query links (including the legacy `/test/:profileId/next` redirect), resolves the profile through the authenticated student-profile API, resolves its examination, and replaces the URL with the canonical `examCode` form. Invalid or unavailable profiles return to the examination catalogue.
- Results page forwards `profileId` (and the alias `examProfileId`) to the API. The API validates the identifier and applies the filter together with the authenticated student's ID; unfiltered result history remains unchanged.
- Delhi Police HCM exam detail labels its criterion as **Marks-bearing qualification**, rather than displaying a generic missing accuracy threshold. No scoring or qualification rule was changed.

## Compatibility and security
- Existing `/test/:profileId/next` redirect is retained.
- Legacy passage URLs are normalized client-side using authenticated API data; the profile ID is never trusted as an examination ID.
- Result filtering is performed server-side and remains constrained by `r.student_id`.
- No schema or migration changes, database writes, production-data operations, authentication changes, payment changes, scoring changes, exam-profile edits, or deployment changes.

## Validation
- Added Node regression assertions for dashboard/practice destinations, legacy profile-link resolution, profile-scoped result filtering, and HCM criterion labeling.
- GitHub Actions are expected to run on this branch; report their actual result separately.
- Authenticated browser testing is still required for dashboard → passage library, legacy redirect, timed and free practice, profile-filtered results, and result-detail return navigation. Static assertions cannot substitute for this end-to-end check.
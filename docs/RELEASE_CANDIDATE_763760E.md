# Production release candidate

**Candidate source commit:** `763760e3b049242d38cfba4e3a430b0a2635e11c`  
**Validation date:** 2026-12-29

## Automated validation

- CI run `52499836443`: passed.
- Passage Studio Quality run `52499836465`: passed.
- CI included the complete fresh local D1 migration chain, parser build, public asset security checks, grouped passage imports, exact 41-profile / seven-group catalogue verification, all-page asset audit, complete test suite, D1/static asset routing, Chromium page smoke checks, and frontend route/interaction checks.

## Production database prerequisite

The production D1 migration verification record is `docs/PRODUCTION_D1_MIGRATIONS_VERIFIED.md`. It records successful application and verification of migrations 0037–0041, the 41-profile catalogue, and preservation of existing production records. No database reset or destructive migration is part of this release candidate.

## Deployment verification

This file records CI evidence only. Production deployment and live-domain verification must be reported separately after the controlled production workflow completes.

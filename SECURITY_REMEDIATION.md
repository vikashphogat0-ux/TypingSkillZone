# Backend security remediation

## Changes in this branch

- Practice-session updates are scoped by both session ID and authenticated student ID.
- Result creation requires an active examination profile owned by the authenticated user and checks the examination code.
- Student profile creation requires an active examination.
- JWT validation requires HS256, a valid signature, a positive user ID, and a present, unexpired numeric `exp` claim.
- Protected requests re-check the current account status and role from D1.
- Pending accounts cannot log in or receive protected access.
- Registration sends a six-digit email verification code through Resend. The code is stored as an HMAC digest with an attempt counter, expires after 24 hours, and is invalidated after five incorrect attempts.
- Resend requests are limited to one per account per 60 seconds.
- Email changes are rejected by the profile endpoint until a dedicated email-change verification flow is implemented.
- Runtime requests no longer create tables or seed examination data.
- Existing root-level HTML pages and `src/styles` are served as static assets; `.assetsignore` excludes Worker source and configuration.
- Registration and login pages now call the Worker authentication API instead of simulated responses.

## Required Worker secrets and variables

Set these as encrypted Worker secrets / variables before enabling registration:

- `JWT_SECRET`: random secret with at least 32 characters.
- `RESEND_API_KEY`: Resend API key.
- `EMAIL_FROM`: sender address verified in Resend.
- `FRONTEND_URL`: allowed frontend origin; configured in `wrangler.toml`.

## Database safety

This branch does not add, drop, rename, or alter any D1 columns or tables. Verification state uses the existing `email_verification_token` and `updated_at` columns. `schema.sql` is for a new local database only. Do not execute it against production as a routine deployment action. Existing production D1 data is not touched by these source changes.

## Known frontend limitation

The current D1 schema has no fields for date of birth, gender, district, or street address. The registration UI therefore does not claim to save those optional profile fields; users can skip that step and complete supported profile data later.

## Validation still required

The branch includes Node test coverage for JWT expiry/signature, pending-account access, practice-session ownership, and result-profile ownership. GitHub Actions is configured to run `npm install`, `npm test`, `npm audit`, and `npx wrangler deploy --dry-run`. Do not deploy until those checks pass and the Worker secrets are configured.

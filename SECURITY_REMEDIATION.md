# Backend security remediation

## Changes in this branch

- Practice-session updates are scoped by both session ID and authenticated student ID.
- Result creation requires an active examination profile owned by the authenticated user and checks the examination code.
- Student profile creation requires an active examination.
- JWT validation requires HS256, a valid signature, a positive user ID, and a present, unexpired numeric `exp` claim.
- Protected requests re-check the current account status and role from D1.
- Pending accounts cannot log in or receive protected access.
- Registration sends a 24-hour email verification link through Resend. Verification uses the existing `email_verification_token` and `updated_at` columns; no schema alteration is required.
- Email changes are rejected by the profile endpoint until a dedicated email-change verification flow is implemented.
- Runtime requests no longer create tables or seed examination data.
- Existing root-level HTML pages and `src/styles` are served as static assets; `.assetsignore` excludes server code and configuration.

## Required Worker secrets and variables

Set these as encrypted Worker secrets / variables before enabling registration:

- `JWT_SECRET`: random secret with at least 32 characters.
- `RESEND_API_KEY`: Resend API key.
- `EMAIL_FROM`: sender address verified in Resend.
- `FRONTEND_URL`: allowed frontend origin; configured in `wrangler.toml`.

The verification URL is served by the same Worker origin at `/api/auth/verify-email`.

## Database safety

This branch does not add, drop, rename, or alter any D1 columns or tables. The verification expiry uses the existing `updated_at` field. `schema.sql` is for a new local database only. Do not execute it against production as a routine deployment action. Existing production D1 data is not touched by these source changes.

## Validation still required

Run `npm install`, `npm test`, `npm audit`, and `npx wrangler deploy --dry-run` in a clean checkout. Then run integration tests against a local D1 database. Do not deploy until the Worker secrets are configured and the frontend registration flow has been checked against the new verification response.

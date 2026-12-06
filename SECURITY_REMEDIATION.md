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

## Cloudflare Worker target

The Wrangler service name is set to `typing-skill-zone-v2`, matching the previously deployed Worker service name recorded for this project. Cloudflare Workers Builds requires the Wrangler `name` to exactly match the existing Worker name in the Cloudflare account. The existing D1 binding ID is retained; no D1 data or schema was changed.

The Cloudflare GitHub integration is not required for the deployment workflow in this branch. A gated GitHub Actions workflow is provided at `.github/workflows/deploy-worker.yml`; it runs only when manually dispatched with the confirmation input set to `deploy`.

The repository still receives failed Cloudflare Builds checks from two legacy project connections named `typingskillzone` and `typing-skill-zone`. These are not the configured `typing-skill-zone-v2` deployment target. Disconnect those two stale repository build connections in Cloudflare under each legacy Worker project's **Settings → Builds**, but only after confirming neither is the active production service. Keep the intended `typing-skill-zone-v2` service as the deployment target. The GitHub Actions deployment path does not depend on those legacy connections.

## Required Cloudflare and GitHub configuration

Add only these two GitHub Actions repository secrets under **Settings → Secrets and variables → Actions**:

- `CLOUDFLARE_API_TOKEN`: account-scoped token with permission to edit/deploy Workers.
- `CLOUDFLARE_ACCOUNT_ID`: the Cloudflare account ID that owns the Worker and D1 database.

Add these three encrypted secrets directly to the existing Cloudflare Worker under **Workers & Pages → typing-skill-zone-v2 → Settings → Variables and Secrets**:

- `JWT_SECRET`: stable random secret of at least 32 characters. Keep it unchanged across deployments so existing sessions are not invalidated.
- `RESEND_API_KEY`: Resend API key for the account that sends verification messages.
- `EMAIL_FROM`: sender address/domain verified in Resend.

The deployment workflow checks the names of the existing Worker secrets without reading their values. Wrangler's `[secrets].required` configuration also rejects a deploy if any required secret is missing. Secrets already stored on the Worker are preserved by normal code deployments. `FRONTEND_URL` remains a non-secret Wrangler variable set to `https://typingskillzone.in`.

No secret value is stored in GitHub source or this repository.

## Reproducible dependency installation

The security workflow now generates `package-lock.json` from the declared dependencies on branch pushes, commits it back to this branch, and uses `npm ci` for the verification run. Pull-request verification uses the checked-in lockfile when it is present.

## Database safety

This branch does not add, drop, rename, or alter any D1 columns or tables. Verification state uses the existing `email_verification_token` and `updated_at` columns. `schema.sql` is for a new local database only. Do not execute it against production as a routine deploy step. Existing production D1 data is not touched by these source changes.

## Known frontend limitation

The current D1 schema has no fields for date of birth, gender, district, or street address. The registration UI therefore does not claim to save those optional profile fields; users can skip that step and complete supported profile data later.

## Deployment sequence

1. Merge the reviewed PR after CI passes.
2. Configure the five GitHub Actions secrets listed above.
3. Open Actions → Deploy Typing Skill Zone Worker → Run workflow.
4. Enter `deploy` as the confirmation value.
5. Verify the Worker health endpoint and registration/OTP flow.
6. Do not run `schema.sql` against production or apply an unreviewed D1 migration.

No Worker deployment, production secret change, or production D1 operation was performed by this remediation.

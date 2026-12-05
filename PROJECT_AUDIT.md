# TypingSkillZone — Initial Production Readiness Audit

**Audit date:** 2026-12-05  
**Repository:** https://github.com/vikashphogat0-ux/TypingSkillZone  
**Default branch at audit:** `main`  
**Audited revision:** `9eba3f5f1ad120e5a3652ef3a96fd9da31669e97`  
**Audit branch:** `audit/production-readiness`  
**Scope:** Read-only source inspection through GitHub repository APIs. No production systems, databases, secrets, or hosting resources were accessed.

## Executive assessment

**Release decision: NO-GO.** The checked-in repository is a substantial multi-page frontend prototype with an incomplete and internally inconsistent backend/deployment scaffold. It is not currently verified as a production-ready end-to-end application.

The audit identified critical defects in server syntax, Prisma schema consistency, authentication lifecycle, authorization/input validation, frontend/backend connectivity, and deployment configuration. Do not deploy this revision to a live domain.

## 1. Repository inventory

The repository is public, owned by `vikashphogat0-ux`, default branch `main`, primary GitHub-detected language HTML. The inspected tree contains 36 files:

- 25+ HTML application pages covering public, student and admin interfaces
- `src/components/Header.html`
- `src/styles/global.css`, `src/styles/tokens.css`
- `server.js`
- `prisma_schema.prisma`
- `vite.config.js`
- `wrangler.toml`
- `service-worker.js`, `manifest.json`
- project summary, design plan and deployment guide

No `package.json`, lockfile, migration directory, automated test suite, or GitHub Actions workflow is present in the inspected tree. `test.html` is the typing test UI, not an automated test suite.

## 2. Discovered architecture

### Frontend
Static multi-page HTML with substantial embedded CSS and JavaScript. Common style tokens and global styles exist under `src/styles`. The Vite configuration appears incompatible or unverified: it imports `@vitejs/react` and `vite-plugin-laravel`, while the tracked application is HTML-first and no package manifest is present.

### Backend
A CommonJS Express server in `server.js`. It imports Express, Mongoose, Prisma Client, JWT, bcrypt, Helmet, CORS, express-rate-limit, Morgan and express-validator.

### Database
A PostgreSQL Prisma schema exists, but no migration history or package metadata is tracked. The server also attempts to connect to MongoDB despite using Prisma for its route persistence. Database provider and actual production database state are unverified.

### Deployment
`wrangler.toml` names `server.js` as a Cloudflare Worker entrypoint and contains a D1 stanza plus a Netlify-style catch-all redirect to `/.netlify/functions/index`. The Express/Mongoose/Prisma server is not shown to be adapted for the Cloudflare Workers runtime. No build manifest or CI workflow is tracked.

## 3. Critical findings

### P0 — Server source is syntactically broken
In the institute creation handler in `server.js`, the `prisma.institute.create({ data: { ... } })` call is not closed correctly before the response/catch structure. This prevents parsing/execution. The file also calls `server.close()` during shutdown without assigning the return value of `app.listen()` to `server`.

### P0 — Prisma schema contains invalid/inconsistent relations and API assumptions
Examples found in `prisma_schema.prisma`:
- `Role` is referenced by `User.role`, but no `Role` enum/model is defined in the file.
- `User` does not declare the inverse relation arrays required by several relations to User (for example StudentProfile, Institute, Notification, Payment and AuditLog).
- `StudentProfile` does not declare the relation inverse for Institute.students as written.
- `Result.examinationId` relation references `examinationId` on Examination, whereas Examination's primary identifier is `id`; the relation scalar/target do not line up.
- Instructor/Batch/Institute/Payment relations reference `instituteId` or `instructorId` as unique targets, but those target fields are not defined as unique identifiers in the referenced models (the primary fields are named `id`).
- The schema defines `StudentProfile` with child `ExamProfile`, `PracticeSession` and `Result`, but several server handlers treat StudentProfile as if it were the user record and use user IDs where student-profile IDs are expected.
- Prisma datasource expects `DATABASE_URL`, while the deployment guide instructs configuring `NEON_DATABASE_URL`; no mapping is shown.

Prisma validation/generation has not been run because the repository has no dependency manifest/lockfile and no reproducible local checkout/runtime was provisioned in this audit.

### P0 — Frontend/backend integration is absent or incomplete
Static scan of primary workflows found no `fetch()` calls in the inspected HTML pages. Student passages, results, subscriptions and admin exam/passages pages contain embedded sample/mock data and/or localStorage-based state. The login page contains a demo/localStorage path. Several route URLs are client-side links, not evidence of implemented server routes.

### P0 — Authentication lifecycle incomplete
- Registration route issues a verification token but email delivery is a commented placeholder.
- Server defines only register/login routes; no verify-email, resend-verification, forgot-password, reset-password, or Google-auth handlers were found in the 13 registered Express routes.
- Login does not enforce verified email or active account status before issuing a token.
- JWT secret is not validated at process startup.
- No refresh/revocation/session strategy or cookie-based secure session is demonstrated.
- No rate limiting specific to login/register/forgot-password was demonstrated (only a general API limiter).
- Registration validation middleware is not attached to the route; `validationResult(req)` is called but no `body()` validators are configured.

### P0 — Authorization and data integrity risks
- `PUT /api/user/profile` passes the entire user-controlled request body to Prisma `data`, allowing attempts to change protected fields such as role/status/password-related fields unless rejected elsewhere. No field allowlist is applied.
- Practice session update uses ID without an ownership constraint in its Prisma where clause.
- Result creation accepts client-submitted scores/qualification and arbitrary related IDs; server-side authoritative scoring, ownership checks and transactional verification are not demonstrated.
- Admin authorization relies on JWT role claims and does not reload current account status/role.
- Institute and other admin endpoints have no demonstrated schema validation or duplicate/ownership protections.

### P1 — API/schema incompatibilities
- `prisma.examination.findOne` is not a Prisma Client query method; use a valid unique/first query once schema is corrected.
- Registration/login/profile handlers expect fields and relations inconsistent with current schema.
- Student profile creation writes exam/language/keyboard/priority/qualification fields to `StudentProfile`, whereas those fields are modeled in `ExamProfile`.
- Practice session `studentId` relation references `StudentProfile`; handler writes JWT `userId`.
- Results handler uses `examinationProfileId` but schema field is `examProfileId`, and omits required fields/uses mismatched relationships.
- The server imports Mongoose and starts MongoDB despite no Mongoose models/operations being defined in the inspected server, while Prisma is used for application routes.

### P1 — Typing engine correctness
The typing UI has keydown handling, IME hooks, timer, live counters and a local character comparator. However:
- Scoring compares expected and typed characters at the same index; this does not implement edit-distance alignment or reliable word-level adjudication.
- It counts each mismatched character as an error and counts all untyped remaining passage characters as omissions, which can grossly overcount omissions in a timed partial test unless the official rule explicitly requires that treatment.
- Transposition detection is not implemented in the inspected classifier.
- The typing page uses hardcoded local `testConfig` thresholds and passage content; selected admin exam profile/configuration is not demonstrated to feed the engine.
- Result persistence/API submission is not demonstrated.
- Backspace and keyboard behaviour are local hardcoded config, not verified as a profile-driven rule.
The scoring rules must be formalized per examination profile with approved test vectors before implementation changes.

### P1 — Passage/admin modules
Admin passage and exam profile screens contain local/demo/sample state and no backend calls were found in the scan. Upload UI does not establish secure server-side upload, durable object storage, malware/type validation, or persistence. Passage format assignments and publication workflow are not verified end-to-end.

### P1 — Payment/subscription
Subscription page contains sample billing/payment method data; no payment gateway API calls were identified. Schema includes Stripe-specific payment intent field; no Razorpay implementation was found in the repository scan. This is a conflict with any requirement to preserve existing Razorpay and must be resolved using the actual operational source of truth before edits.

### P1 — Deployment config is internally inconsistent
- Cloudflare Worker entrypoint targets a conventional Express server.
- A D1 database binding is represented as a TOML table rather than a complete confirmed database binding with required identifiers.
- Catch-all redirect points at Netlify Functions.
- Vite config references React and Laravel plugins that are not declared in a checked-in package manifest.
- Deployment guide recommends weak hardcoded JWT secret values and placeholder connection strings. Do not use these values.
- Deployment guide claims deployment completion, but it also gives setup steps for creating a repository and service resources and refers to different repo/domain names. These claims are not evidence of a current successful deployment.
- The repository contains no `.env.example`, despite the guide telling the operator to upload one.

### P2 — PWA/caching
Service worker precaches only a small subset of pages, deletes every cache except its own cache on activation, uses cache-first behaviour for all non-API requests, and returns the homepage as fallback for all failed navigation. This risks stale application code and inappropriate offline fallbacks. Push handler assumes JSON event data exists. Background sync only logs and does not persist/retry real session data.

## 4. Workflow coverage matrix

| Workflow | Source state | Production status |
|---|---|---|
| Register/login UI | Present | Not production verified |
| Email verification | UI/API references; backend delivery/route missing | Blocked |
| Password recovery | UI/API references; backend routes missing | Blocked |
| Student dashboard | Present with sample data | Not connected |
| Exam catalogue | UI present; backend route scaffold | Incomplete |
| Profile management | UI present; unsafe generic update API | Blocked |
| Passage management | UI present with local/mock state | Not connected |
| Exam configuration | UI present with local state | Not connected |
| Typing engine | Local client-side implementation | Needs scoring/profile integration |
| Results/history | Sample data | Not connected |
| Subscriptions/payments | Sample data; no Razorpay integration found | Blocked |
| Institute management | UI and partial API scaffold | Blocked |
| Admin RBAC | UI and basic role middleware | Incomplete |
| File uploads/storage | UI only in inspected files | Not verified |
| CI/tests | No automated suite/workflow found | Missing |
| Deployment | Conflicting config | Blocked |

## 5. Preservation and release safeguards

No production code was modified during the initial audit. No database command, migration, deployment, DNS change, Cloudflare mutation, or payment action was performed.

Before any schema or code changes:
1. Identify the actual production database provider/connection configuration without exposing credentials.
2. Obtain a verified production backup and restore/rollback procedure.
3. Inspect current live schema/data and migration history read-only.
4. Resolve the existing intended runtime/hosting topology.
5. Identify the source-of-truth payment integration (Razorpay requirement vs checked-in Stripe field).
6. Capture examination scoring rules and regression fixtures.
7. Implement changes on an isolated branch and validate before any release PR.
8. Do not run migrations on production from this repository until schema reconciliation and non-destructive migration review are complete.

## 6. Recommended remediation sequence

### Phase A — Establish reproducible project and runtime
- Add/restore correct package manifest and lockfile only after confirming intended toolchain.
- Select and document the real hosting topology while preserving the existing provider.
- Resolve static HTML + Vite config + backend runtime mismatch.
- Establish local development commands, lint/type/test/build checks.

### Phase B — Database and API contract reconciliation
- Validate and correct Prisma schema relations, enums, inverse relations and field names.
- Generate a baseline schema diff against the real database.
- Write backward-compatible migrations; no destructive migrations.
- Add DTO validation and allowlisted writes.
- Add ownership-scoped queries and transaction boundaries.
- Remove unused MongoDB initialization only after confirming MongoDB is not a production dependency.

### Phase C — Identity/security
- Complete email verification and password reset with existing mail provider.
- Harden password/JWT/session handling.
- Enforce account status/verification and fresh role authorization.
- Add CSRF protection as appropriate, secure cookies, origin policy, auth-specific rate limits, security logging, and secret validation.
- Add admin permission tests.

### Phase D — Product functionality
- Wire real APIs into student and admin pages.
- Persist passages, exam profiles/configurations, typing sessions, results, subscriptions and institute data.
- Add safe upload storage and format validation.
- Implement authoritative, configuration-driven typing scoring with official rule fixtures.
- Integrate the actual existing payment gateway without replacing it.

### Phase E — Verification and staged release
- Unit, integration, browser/E2E, authorization, payment webhook and scoring regression suites.
- Dependency audit, build, accessibility and performance checks.
- Staging deployment and smoke tests.
- Backup, monitoring, rollback and deployment verification.
- Only then release to the live domain.

## 7. Unverified items / access constraints

The GitHub repository was inspectable. The following were not accessible through this read-only repository audit:
- Cloudflare account/project settings, deployed Worker/Pages project and runtime logs.
- Domain/DNS ownership and current DNS records.
- Neon/production database state, schema, backups and live data.
- Production environment variables/secrets.
- Email provider configuration and delivery logs.
- Razorpay account/webhook configuration and transaction history.
- Live website health and authenticated browser workflows.

Do not infer these states from the deployment guide.

## Final decision

**NO-GO for live deployment of the current repository revision.** The safest next step is a source-only remediation plan on `audit/production-readiness`, followed by a reviewed implementation branch. Do not merge to `main` or deploy until the P0 items are closed and the true production provider/configuration is verified.

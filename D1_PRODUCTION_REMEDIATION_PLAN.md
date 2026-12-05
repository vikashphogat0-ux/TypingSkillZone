# Cloudflare D1 + Workers — Safe Production Remediation Plan

**Prepared:** 2026-12-05  
**Repository:** https://github.com/vikashphogat0-ux/TypingSkillZone  
**Working branch:** `audit/production-readiness`  
**Environment supplied by project owner:** Cloudflare D1 database; Cloudflare hosting  
**Scope:** Source-only planning. No Cloudflare account access, D1 query, migration, DNS operation, secret access, deployment, or production write was performed.

## 1. Confirmed environment and constraints

The project owner confirmed that the existing production database is Cloudflare D1 and hosting is Cloudflare. This supersedes the conflicting Neon/PostgreSQL/MongoDB suggestions in the repository's old deployment guide.

Mandatory constraints:
- Keep Cloudflare hosting and the existing Cloudflare D1 database.
- Do not create a replacement database or change providers.
- Do not run migrations or SQL against production during this remediation phase.
- Do not modify production data.
- Preserve all existing domain routes and application features.
- Keep changes on `audit/production-readiness`; do not merge to `main` or deploy without a separate release approval.

## 2. Architecture incompatibilities in the current repository

The checked-in code does not currently form a coherent Cloudflare D1 application:

1. `server.js` is a conventional Node.js Express server. It imports Mongoose and Prisma, calls `app.listen()`, and attempts direct MongoDB/PostgreSQL connections.
2. `wrangler.toml` sets `main = "server.js"`, but does not provide a Cloudflare Workers adapter or a Worker `fetch(request, env, ctx)` entry point.
3. The D1 configuration is incomplete: the `[d1_databases]` table contains a single assignment, rather than the documented `[[d1_databases]]` binding configuration with binding name, database name, and database ID.
4. The Prisma schema declares `provider = "postgresql"`, not SQLite/D1. It is not a D1 schema or D1 migration set.
5. No `package.json`, lockfile, D1 migrations directory, or CI workflow exists in the tracked repository.
6. Wrangler configuration contains a Netlify Functions redirect target (`/.netlify/functions/index`), which does not match the declared Cloudflare deployment target.
7. The Vite config imports React and Laravel plugins, but the tracked source is primarily static HTML and the repository has no dependency manifest proving those plugins are installed.
8. The repository does not contain a tracked production D1 schema, migration history, or binding metadata sufficient to establish the live database structure.

**Consequence:** The current configuration cannot be treated as a valid Cloudflare Worker + D1 deployment. Merely changing the Wrangler binding or adding a D1 database ID will not make the Express/Prisma/PostgreSQL application compatible with D1.

## 3. Safe target architecture (provider-preserving)

The target must remain on Cloudflare:

- **Frontend:** Preserve the existing HTML pages and CSS initially. Serve through the already intended Cloudflare Pages or Worker static asset mechanism only after the current production route topology is confirmed.
- **Backend:** Implement a Cloudflare Worker request handler using the Workers runtime contract. Port existing API contracts incrementally; do not replace UI routes wholesale.
- **Database:** Use the existing D1 database binding through the supported D1 API or a D1-compatible data layer. The binding name must be confirmed against the actual Cloudflare project before code references it.
- **Schema/migrations:** Maintain versioned SQL migrations in a repository migration directory. Use additive/backward-compatible changes first. Never infer the live schema from the Prisma schema alone.
- **Authentication:** Use a Workers-compatible implementation with secure session/token storage in D1. Before changing auth, identify whether any existing live accounts or sessions exist and document password-hash compatibility. Do not silently invalidate users.
- **Email:** Preserve the currently configured email provider by identifying the actual provider and its API credentials in Cloudflare secrets/settings (without printing them). Verification and recovery flows must use that provider.
- **Payments:** Preserve the currently active payment gateway and webhook URLs. The current repository scan did not find a Razorpay implementation; this is an unresolved source-of-truth gap and must be reconciled before subscription work.
- **Uploads:** Use the existing configured storage service if one exists. Do not assume D1 is suitable for binary passage documents; confirm the current object-storage binding and preserve file URLs.
- **Observability:** Add structured Worker logs, request correlation IDs, error boundaries and health checks without logging secrets, passwords, verification tokens, payment payload secrets or full personal data.

No ORM/library should be selected or installed until the repository's intended package/runtime baseline and compatibility are verified. In particular, do not try to run the current PostgreSQL Prisma schema against D1.

## 4. Required read-only discovery before implementation

The following must be collected from Cloudflare dashboards/CLI without modifying production:

### Worker/Pages
- Exact production project type: Workers, Pages, or Pages + Worker/API.
- Production deployment name and active branch/environment.
- Build command, output directory, root directory and compatibility date/flags.
- Existing route bindings and custom domain mapping.
- Existing secrets/bindings names (names only; never reveal secret values).
- Last successful deployment and current health/log errors.

### D1
- Exact existing D1 database name and database ID.
- Existing binding name in the active Worker.
- Table list, indexes, foreign keys and SQLite schema.
- Migration history, if any.
- Row counts and data integrity checks, read-only.
- Backup/export availability and verified restore procedure.

### Other integrations
- Email provider and configured sender/domain.
- Payment gateway and webhook endpoint(s).
- File/object storage binding and current asset URL patterns.
- Authentication/session configuration and current user identity fields.

Do not paste secret values into chat, commits, issue descriptions or logs. Share only names, redacted configuration and non-sensitive metadata.

## 5. D1 migration safety protocol

Before any D1 schema write:
1. Export/backup the current D1 database and verify the backup is usable.
2. Record the current schema and migration state.
3. Reproduce the schema in a non-production D1 database or isolated local D1 instance.
4. Write additive SQL migrations with explicit preconditions and postconditions.
5. Test migrations against a copy containing representative data.
6. Verify old application versions can still read/write during the compatibility window.
7. Review every statement for destructive operations such as `DROP TABLE`, `DROP COLUMN`, table rebuilds, data truncation or unsafe type conversions.
8. Obtain explicit approval before any destructive or production operation.
9. Apply only through a controlled release procedure with rollback/restore plan.

The first implementation pass must not execute any migration against production.

## 6. Implementation order

### Stage 1 — Repository reproducibility
- Determine intended frontend build tooling from actual source history and Cloudflare project settings.
- Add a correct package manifest and lockfile only after that determination.
- Remove conflicting framework plugins only after confirming they are unused.
- Add local test/build scripts and CI checks.

### Stage 2 — Worker/D1 vertical slice
- Create a minimal Worker entry point and health endpoint on the isolated branch.
- Add a local D1 test database and a non-production binding.
- Add a single read-only API endpoint against a test schema.
- Verify route behaviour and error handling.
- Do not connect this branch to production D1.

### Stage 3 — Data model reconciliation
- Design D1 tables from the actual live schema and UI/API requirements.
- Map user, student profile, exam profile, exam configuration, passage, session, result, institute, subscription and payment entities.
- Preserve existing primary keys and references.
- Create migration tests and data mapping/validation scripts.
- Migrate one feature at a time; no bulk schema rewrite.

### Stage 4 — Authentication and authorization
- Secure registration/login, verification, password recovery, sessions and role checks.
- Validate all user input server-side.
- Scope every student query by authenticated student ownership.
- Scope admin actions by explicit permissions.
- Add rate limits and audit events.

### Stage 5 — Product workflows
- Wire passages, exam profiles/configuration, typing sessions and results to D1.
- Make exam configuration authoritative for duration, keyboard restrictions and scoring.
- Implement scoring only from approved exam-rule specifications and regression fixtures.
- Reconcile and integrate the existing payment provider and email provider.
- Implement upload persistence and access controls.

### Stage 6 — Release readiness
- Unit, integration, browser, security and scoring tests.
- Preview/staging deployment using non-production bindings.
- Smoke-test all routes and workflows.
- Review backup/restore and rollback.
- Obtain explicit approval before production migration, domain routing change or deployment.

## 7. Current release gate

**NO-GO.** Do not deploy the current repository revision.

Blocking evidence:
- Express server syntax error and runtime mismatch.
- PostgreSQL Prisma schema incompatible with the confirmed D1 database.
- Incomplete Wrangler D1 binding and Netlify redirect residue.
- Missing package manifest, lockfile, D1 migrations and CI tests.
- No verified backend integration for key student/admin workflows.
- Authentication and payment lifecycle incomplete.

## 8. What has and has not been done

Done:
- Read-only GitHub source inspection.
- Initial `PROJECT_AUDIT.md` created on `audit/production-readiness`.
- Confirmed the owner-supplied provider constraint: Cloudflare hosting + Cloudflare D1.
- Documented the D1-specific incompatibilities and safe remediation sequence here.

Not done:
- No code in `main` modified.
- No D1 database accessed or changed.
- No migrations run.
- No secrets read or changed.
- No Cloudflare Worker/Pages deployment.
- No DNS/domain change.
- No provider replacement.
- No production data operation.

**Next implementation gate:** obtain the read-only Cloudflare project metadata (Worker/Pages type, current D1 binding name, database name/ID, compatibility date and build settings) and a redacted D1 schema/table inventory. These details are required before changing Wrangler bindings or writing a Worker/D1 adapter.

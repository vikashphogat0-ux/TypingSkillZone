# Neon PostgreSQL and Cloudflare D1

## Current production architecture

- Application host: Cloudflare Worker **typing-skill-zone-v2**.
- Static assets: the Worker Assets binding.
- Primary runtime database: Cloudflare D1 **typing-skill-zone-current** until the Neon secret is enabled.
- Prepared PostgreSQL database: Neon project **typing-skill-zone-prod**, region **aws-ap-southeast-1** (Singapore), database **typingskillzone**.
- Email delivery: Resend sender **support@typingskillzone.in**.
- D1 remains bound as a rollback target. Removing the Neon DATABASE_URL secret returns the Worker to D1.

## Database adapter

**src/db.js** provides a D1-compatible query surface backed by **@neondatabase/serverless**. The Worker chooses:

1. DATABASE_URL when the secret exists (Neon PostgreSQL).
2. DB when it does not (Cloudflare D1 fallback).

SQLite question-mark placeholders and the application's datetime('now', …) expressions are translated to PostgreSQL syntax. Both code paths use parameterized statements.

The PostgreSQL schema lives in **neon/migrations/0001_neon_core.sql** and **neon/migrations/0002_platform_domains.sql**. D1 migrations **0003–0006** add the same session, profile, RBAC and audit structures to the fallback database.

## Enable Neon on the live Worker

The Neon database and schema are provisioned and the application adapter has been tested locally against Neon. The live Worker is **not yet switched** because its encrypted DATABASE_URL secret has not been set.

1. Open the Cloudflare Dashboard and select **Workers & Pages**.
2. Open Worker **typing-skill-zone-v2**.
3. Open **Settings → Variables and Secrets**.
4. Add a variable of type **Secret** named exactly **DATABASE_URL**.
5. Copy the pooled PostgreSQL connection string from the Neon project **typing-skill-zone-prod → main branch → typingskillzone database → connection details**. Use the SSL-enabled connection string. Do not paste it into Git, a source file or chat.
6. Save the secret and deploy the current main revision.
7. Verify **https://typingskillzone.in/api/health**. A successful Neon cutover returns a response containing **"database":"neon-postgresql"**.
8. Check the examination catalogue and authentication flow before removing any D1 resources. Do not delete D1; retain it as the rollback binding until the Neon release has been fully observed.

If health returns 503, do not route users to Neon. Check the secret name/value and the Neon endpoint/SSL settings. To roll back, remove the Worker's DATABASE_URL secret and redeploy; the Worker will select the D1 binding again.

## Credential handling

- DATABASE_URL belongs only in the Worker Secret store or a local ignored development secret file.
- Never commit it or add it as a plaintext GitHub variable.
- The Resend API key and JWT signing secret remain Cloudflare Worker secrets.
- The Neon role is dedicated to this application. Rotate its password if it has ever been exposed.

## Release readiness notes

The DB adapter and auth/session logic have automated regression coverage. The live switch still requires the Cloudflare secret step above, followed by live verification. A browser-based email verification round trip and initial Super Admin provisioning must be completed before declaring all Master Prompt acceptance criteria satisfied.

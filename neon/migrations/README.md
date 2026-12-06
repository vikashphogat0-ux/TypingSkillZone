# Neon PostgreSQL migrations

Apply these PostgreSQL migrations to the Neon database in numeric order. They are intentionally isolated from `migrations/`, which is reserved for Wrangler Cloudflare D1 (SQLite) migrations. Do not run these files with `wrangler d1 migrations apply`.

- `0001_neon_core.sql`: core application tables.
- `0002_platform_domains.sql`: platform-domain tables, RBAC seeds, and profile/consent fields.

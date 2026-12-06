# Test report — security/backend-hardening

Run date: 2026-12-06
Commit tested: `aa374f0cbd0cda02b6bac778aea2d23740cd4e99`

## GitHub Actions verification

| Check | Result | Evidence |
|---|---|---|
| Dependency installation | Passed | npm installed 83 packages |
| npm audit | Passed | 0 vulnerabilities |
| Security regression tests | Passed | 11 passed, 0 failed |
| Wrangler 4 packaging | Passed | `wrangler deploy --dry-run` exited successfully |
| Worker asset package | Passed | 865.44 KiB upload; 143.09 KiB gzip |

## Covered regression cases

- Valid HS256 JWT and expiry claim.
- Expired JWT rejection.
- Signature verification with the wrong secret.
- Malformed JWT rejection.
- Pending-account access rejection.
- Practice-session update ownership condition.
- Result profile ownership validation.

## External deployment integration

The connected Cloudflare GitHub App reports preview-build failures for Worker names `typing-skill-zone` and `typingskillzone`, with the message that the Worker does not exist on the Cloudflare account. This is separate from the successful Wrangler dry run. It must be reconciled with the actual Cloudflare Worker service name before enabling automatic deployment.

## Production safety

- No Worker deployment was performed by this test run.
- No production D1 SQL was executed.
- No schema migration was applied.
- Worker secrets were not read or changed.

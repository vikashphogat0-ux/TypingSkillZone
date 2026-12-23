import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';

const workflow = await readFile(
  new URL('../.github/workflows/deploy-production.yml', import.meta.url),
  'utf8'
);

test('production Worker deployment is manual and cannot run on pushes or pull requests', () => {
  const triggerBlock = workflow.match(/^on:\s*\n([\s\S]*?)^permissions:/m)?.[1] ?? '';
  assert.match(triggerBlock, /^\s+workflow_dispatch:/m);
  assert.doesNotMatch(triggerBlock, /^\s+push:/m);
  assert.doesNotMatch(triggerBlock, /^\s+pull_request:/m);
});

test('production deployment requires explicit release confirmation and verified D1 migrations', () => {
  assert.match(workflow, /confirm:\s*\n\s+description: Type release to deploy the production Worker/);
  assert.match(workflow, /d1_migrations_verified:/);
  assert.match(workflow, /default: false/);
  assert.match(
    workflow,
    /if:\s*\$\{\{\s*github\.event_name == 'workflow_dispatch' && inputs\.confirm == 'release' && inputs\.d1_migrations_verified == true\s*\}\}/
  );
});

test('guarded workflow runs complete tests, validates production bindings and smoke-tests live API', () => {
  assert.match(workflow, /Run complete test suite/);
  assert.match(workflow, /run: npm test/);
  assert.match(workflow, /Validate Worker entrypoint and production bindings/);
  assert.match(workflow, /Deploy production Worker/);
  assert.match(workflow, /Verify production API after deployment/);
  assert.match(workflow, /\/api\/health/);
  assert.match(workflow, /\/api\/exams/);
});

test('production deploy preserves existing Cloudflare secrets instead of requiring GitHub copies', async () => {
  const config = await readFile(new URL('../wrangler.toml', import.meta.url), 'utf8');
  assert.match(config, /\\[secrets\\][\\s\\S]*required = \\["JWT_SECRET", "RESEND_API_KEY", "EMAIL_FROM"\\]/);
  assert.match(workflow, /Wrangler preserves existing remote Worker secrets/);
  assert.match(workflow, /npm run deploy/);
  assert.doesNotMatch(workflow, /secrets\\.JWT_SECRET|secrets\\.RESEND_API_KEY|secrets\\.EMAIL_FROM|--secrets-file/);
});

test('no alternate unguarded Worker deployment workflow exists', async () => {
  await assert.rejects(
    access(new URL('../.github/workflows/deploy-worker.yml', import.meta.url)),
    { code: 'ENOENT' }
  );
});

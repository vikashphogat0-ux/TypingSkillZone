import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';

const workflow = await readFile(
  new URL('../.github/workflows/deploy-production.yml', import.meta.url),
  'utf8'
);

test('production Worker deployment only runs for explicitly gated release events', () => {
  const triggerBlock = workflow.match(/^on:\s*\n([\s\S]*?)^permissions:/m)?.[1] ?? '';
  assert.match(triggerBlock, /^\s+workflow_dispatch:/m);
  assert.doesNotMatch(triggerBlock, /^\s+push:/m);
  assert.match(triggerBlock, /^\s+workflow_run:\s*\n\s+workflows: \["CI"\]/m);
  assert.doesNotMatch(triggerBlock, /^\s+pull_request:/m);
  assert.doesNotMatch(workflow, /github\.event_name == 'push'/);
  assert.match(workflow, /github\.event_name == 'workflow_run' && github\.event\.workflow_run\.conclusion == 'success'/);
  assert.match(workflow, /contains\(github\.event\.workflow_run\.head_commit\.message, '\[deploy\]'\)/);
  assert.match(workflow, /contains\(github\.event\.workflow_run\.head_commit\.message, '\[ci-release\]'\)/);
});

test('manual production dispatch requires explicit release confirmation and verified D1 migrations', () => {
  assert.match(workflow, /confirm:\s*\n\s+description: Type release to deploy the production Worker/);
  assert.match(workflow, /d1_migrations_verified:/);
  assert.match(workflow, /default: false/);
  assert.match(workflow, /github\.event_name == 'workflow_dispatch'/);
  assert.match(workflow, /inputs\.confirm == 'release'/);
  assert.match(workflow, /inputs\.d1_migrations_verified == true/);
  assert.match(workflow, /migrations 0022-0041/);
  assert.match(workflow, /migrations through 0041 were separately applied and verified/);
});

test('guarded workflow runs full local D1, catalogue, site, test and browser checks before deploy', () => {
  for (const step of ['Execute complete local D1 migration chain','Exercise grouped passage imports against isolated local D1','Verify the exact seven-group active exam catalogue','Audit every website page and local asset','Run complete unit, parser and regression suite','Run browser smoke checks across website pages','Confirm production D1 migration was separately verified']) assert.ok(workflow.includes(step), step);
  assert.match(workflow, /run: npm test/);
  assert.match(workflow, /Validate Worker entrypoint and production bindings/);
  assert.match(workflow, /Deploy production Worker/);
  assert.match(workflow, /Verify production API after deployment/);
  assert.match(workflow, /\/api\/health/);
  assert.match(workflow, /\/api\/exams/);
});

test('production deploy preserves existing Cloudflare secrets instead of requiring GitHub copies', async () => {
  const config = await readFile(new URL('../wrangler.toml', import.meta.url), 'utf8');
  assert.match(config, /\[secrets\][\s\S]*required = \["JWT_SECRET", "RESEND_API_KEY", "EMAIL_FROM"\]/);
  assert.match(workflow, /Wrangler preserves existing remote Worker secrets/);
  assert.match(workflow, /npm run deploy/);
  assert.doesNotMatch(workflow, /secrets\.JWT_SECRET|secrets\.RESEND_API_KEY|secrets\.EMAIL_FROM|--secrets-file/);
});

test('no alternate unguarded Worker deployment workflow exists', async () => {
  await assert.rejects(
    access(new URL('../.github/workflows/deploy-worker.yml', import.meta.url)),
    { code: 'ENOENT' }
  );
});

test('production D1 evidence lists the exact migration ledger filenames', async () => {
  const evidence = await readFile(new URL('../docs/PRODUCTION_D1_MIGRATIONS_VERIFIED.md', import.meta.url), 'utf8');
  for (const name of ['0037_reconcile_capf_catalogue_typing_controls.sql','0038_reconcile_rrb_ntpc_session_metadata.sql','0039_add_candidate_category.sql','0040_aiims_hindi_keyboard_branch_gate.sql','0041_reconcile_up_police_asi_accountant_passage_target.sql']) assert.ok(evidence.includes(name), name);
});

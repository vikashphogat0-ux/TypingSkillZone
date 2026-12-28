import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('production deploy accepts only explicitly gated release events and blocks implicit migration', async () => {
  const workflow = await read('.github/workflows/deploy-production.yml');
  const trigger = workflow.match(/^on:\s*\n([\s\S]*?)^permissions:/m)?.[1] ?? '';
  assert.doesNotMatch(trigger, /^\s+push:/m);
  assert.match(trigger, /^\s+workflow_run:\s*\n\s+workflows: \["CI"\]/m);
  assert.match(trigger, /^\s+workflow_dispatch:/m);
  assert.doesNotMatch(trigger, /^\s+pull_request:/m);
  assert.match(workflow, /github\.event_name == 'workflow_dispatch' && inputs\.confirm == 'release'/);
  assert.match(workflow, /inputs\.d1_migrations_verified == true/);
  assert.doesNotMatch(workflow, /github\.event_name == 'push'/);
  assert.match(workflow, /contains\(github\.event\.workflow_run\.head_commit\.message, '\\[deploy\\]'\)/);
  assert.match(workflow, /contains\(github\.event\.workflow_run\.head_commit\.message, '\\[ci-release\\]'\)/);
  assert.match(workflow, /github\.event_name == 'workflow_run' && github\.event\.workflow_run\.conclusion == 'success'/);
  assert.match(workflow, /github\.event\.workflow_run\.head_branch == 'main'/);
  for (const step of ['Execute complete local D1 migration chain','Verify the exact seven-group active exam catalogue','Audit every website page and local asset','Run complete unit, parser and regression suite','Run browser smoke checks across website pages','Confirm production D1 migration was separately verified']) assert.ok(workflow.includes(step), step);
  assert.match(workflow, /run: npm test/);
});

test('production deployment validates required Cloudflare secret bindings without copying values into GitHub', async () => {
  const workflow = await read('.github/workflows/deploy-production.yml');
  const config = await read('wrangler.toml');
  for (const name of ['JWT_SECRET', 'RESEND_API_KEY', 'EMAIL_FROM']) {
    assert.ok(config.includes(name), 'required Cloudflare secret binding: ' + name);
  }
  assert.match(config, /required = \["JWT_SECRET", "RESEND_API_KEY", "EMAIL_FROM"\]/);
  assert.match(workflow, /Wrangler preserves existing remote Worker secrets/);
  assert.doesNotMatch(workflow, /secrets\.JWT_SECRET|secrets\.RESEND_API_KEY|secrets\.EMAIL_FROM|--secrets-file/);
});

test('main CI installs locked dependencies and runs the complete test suite', async () => {
  const workflow = await read(' .github/workflows/ci.yml'.trim());
  assert.match(workflow, /npm ci/);
  assert.match(workflow, /Run parser build and complete test suite/);
  assert.match(workflow, /run: npm test/);
});

test('Cloudflare Worker serves static assets and routes API through the shared D1 database', async () => {
  const config = await read('wrangler.toml');
  const api = await read('src/index.js');
  const database = await read('src/db.js');
  assert.ok(config.includes('name = "typing-skill-zone-v2"'));
  assert.ok(config.includes('main = "src/index.js"'));
  assert.ok(config.includes('binding = "DB"'));
  assert.ok(config.includes('database_name = "typing-skill-zone-current"'));
  assert.ok(config.includes('database_id = "383836ec-a1b2-4bcf-8041-685ef2a7595e"'));
  assert.ok(config.includes('[assets]'));
  assert.ok(config.includes('directory = "."'));
  assert.ok(config.includes('binding = "ASSETS"'));
  assert.ok(config.includes('run_worker_first = ['));
  for (const route of ['"/api/*"', '"/"', '"/admin/*"', '"/exams/*"', '"/results/*"', '"/test/*"']) {
    assert.ok(config.includes(route), `Worker-first route pattern is missing: ${route}`);
  }
  assert.ok(api.includes('createDb(c.env.DB)'));
  assert.ok(api.includes("database: 'cloudflare-d1'"));
  assert.ok(!api.includes('DATABASE_URL'));
  assert.ok(!database.includes('@neondatabase/serverless'));
  assert.ok(database.includes('Cloudflare D1 binding DB is not configured.'));
});

test('canonical student route and same-exam result return contracts remain covered', async () => {
  const workflow = await read('tests/canonical-exam-workflow.test.js');
  assert.match(workflow, /exam detail routes signed-in students directly to its published passages/);
  assert.match(workflow, /published passages retain exam-specific modes and the same passage identity/);
  assert.match(workflow, /result detail offers return to the same exam passage section/);
});

test('Delhi Police HCM core qualification and input-policy regression tests remain present', async () => {
  const hcm = await read('tests/delhi-police-hcm-config.test.js');
  assert.match(hcm, /both Delhi Police HCM language profiles have the exact ten-minute user-supplied rules/);
  assert.match(hcm, /one affected whole-word mistake deducts exactly one WPM/);
  assert.match(hcm, /timed input policy is fixed to paper-to-screen/);
});

test('no alternate unguarded Worker deployment workflow exists', async () => {
  await assert.rejects(
    read('.github/workflows/deploy-worker.yml'),
    { code: 'ENOENT' }
  );
});

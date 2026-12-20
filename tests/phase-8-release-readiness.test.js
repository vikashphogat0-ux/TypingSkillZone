import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('production deploy remains manual and requires an explicit confirmation token', async () => {
  const workflow = await read('.github/workflows/deploy-worker.yml');
  const trigger = workflow.match(/^on:\s*\n([\s\S]*?)^permissions:/m)?.[1] ?? '';
  assert.match(trigger, /^\s+workflow_dispatch:/m);
  assert.doesNotMatch(trigger, /^\s+push:/m);
  assert.doesNotMatch(trigger, /^\s+pull_request:/m);
  assert.match(workflow, /inputs\.confirm == 'deploy'/);
  assert.match(workflow, /Run project test suite before production deployment/);
});

test('production deployment validates required Worker secret names without printing values', async () => {
  const workflow = await read('.github/workflows/deploy-worker.yml');
  assert.match(workflow, /wrangler secret list --name typing-skill-zone-v2 --format json/);
  for (const name of ['JWT_SECRET', 'RESEND_API_KEY', 'EMAIL_FROM']) {
    assert.ok(workflow.includes('"' + name + '"'), 'required secret name: ' + name);
  }
  assert.match(workflow, /Values were not read/);
});

test('main CI installs locked dependencies and runs the complete test suite', async () => {
  const workflow = await read('.github/workflows/ci.yml');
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
  assert.ok(config.includes('run_worker_first = ["/api/*"]'));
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

test('no automated production deploy is added to pull request validation', async () => {
  const workflow = await read('.github/workflows/deploy-worker.yml');
  const trigger = workflow.match(/^on:\s*\n([\s\S]*?)^permissions:/m)?.[1] ?? '';
  assert.doesNotMatch(trigger, /^\s+pull_request:/m);
  assert.doesNotMatch(trigger, /^\s+push:/m);
});

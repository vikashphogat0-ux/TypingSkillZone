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

test('Cloudflare release target and D1 binding are explicitly configured', async () => {
  const config = await read('wrangler.toml');
  assert.match(config, /^name = "typing-skill-zone-v2"$/m);
  assert.match(config, /^main = "src\/index.js"$/m);
  assert.match(config, /binding = "DB"/);
  assert.match(config, /database_name = "typing-skill-zone-current"/);
  assert.match(config, /binding = "ASSETS"/);
});

test('canonical student route and same-exam result return contracts remain covered', async () => {
  const workflow = await read('tests/canonical-exam-workflow.test.js');
  assert.match(workflow, /exam detail routes signed-in students directly to its published passages/);
  assert.match(workflow, /published passages retain exam-specific modes and the same passage identity/);
  assert.match(workflow, /result detail offers return to the same exam passage section/);
});

test('Delhi Police HCM core qualification and live-feedback policy regression tests remain present', async () => {
  const hcm = await read('tests/delhi-police-hcm-config.test.js');
  const feedback = await read('tests/phase-7-simulator-results.test.js');
  assert.match(hcm, /both Delhi Police HCM language profiles have the exact ten-minute user-supplied rules/);
  assert.match(hcm, /one affected whole-word mistake deducts exactly one WPM/);
  assert.match(hcm, /timed input policy is fixed to paper-to-screen/);
  assert.match(feedback, /suppress counters and correctness highlighting/);
});

test('no automated production deploy is added to pull request validation', async () => {
  const workflow = await read('.github/workflows/deploy-worker.yml');
  const trigger = workflow.match(/^on:\s*\n([\s\S]*?)^permissions:/m)?.[1] ?? '';
  assert.doesNotMatch(trigger, /^\s+pull_request:/m);
  assert.doesNotMatch(trigger, /^\s+push:/m);
});

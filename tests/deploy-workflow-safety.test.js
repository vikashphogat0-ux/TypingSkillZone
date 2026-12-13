import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const workflow = await readFile(
  new URL('../.github/workflows/deploy-worker.yml', import.meta.url),
  'utf8'
);

test('production Worker deployment is not triggered by pushes or pull-request merges', () => {
  const triggerBlock = workflow.match(/^on:\s*\n([\s\S]*?)^permissions:/m)?.[1] ?? '';
  assert.match(triggerBlock, /^\s+workflow_dispatch:/m);
  assert.doesNotMatch(triggerBlock, /^\s+push:/m);
  assert.doesNotMatch(triggerBlock, /^\s+pull_request:/m);
});

test('manual production deployment requires the exact deploy confirmation', () => {
  assert.match(workflow, /confirm:\s*\n\s+description: Type deploy to deploy the Worker to Cloudflare production/);
  assert.match(workflow, /required: true/);
  assert.match(workflow, /type: string/);
  assert.match(
    workflow,
    /if:\s*\$\{\{\s*github\.event_name == 'workflow_dispatch' && inputs\.confirm == 'deploy'\s*\}\}/
  );
});

test('the guarded workflow retains the production test and deploy steps', () => {
  assert.match(workflow, /Run project test suite before production deployment/);
  assert.match(workflow, /run: npm test/);
  assert.match(workflow, /name: Deploy Worker/);
  assert.match(workflow, /command: deploy/);
});

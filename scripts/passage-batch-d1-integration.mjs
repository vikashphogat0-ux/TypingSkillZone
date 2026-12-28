import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { signJWT } from '../src/middleware/auth.js';

const database = 'typing-skill-zone-current';
const port = 8799;
const baseUrl = `http://127.0.0.1:${port}`;
const secret = 'local-passage-batch-integration-secret-2026';
const nonce = `batch-integration-${Date.now()}`;
let worker;
const workerOutput = [];
function captureWorkerOutput(stream, label) {
  stream?.on('data', chunk => workerOutput.push(`[${label}] ${chunk.toString()}`));
}

function executeD1(sql) {
  console.log('[local-d1] executing: ' + sql.replace(/\s+/g, ' ').slice(0, 140));
  const result = spawnSync('npx', ['wrangler', 'd1', 'execute', database, '--local', '--json', '--command', sql], {
    encoding: 'utf8',
    env: { ...process.env, CI: '1' },
    maxBuffer: 10 * 1024 * 1024,
    timeout: 30000,
    killSignal: 'SIGKILL'
  });
  if (result.error || result.status !== 0) throw new Error(`Local D1 command failed: ${result.error?.message || ''}\n${result.stderr}\n${result.stdout}`);
  console.log('[local-d1] command completed');
  const output = result.stdout || '';
  const start = Math.min(...['[', '{'].map(char => {
    const index = output.indexOf(char);
    return index < 0 ? Number.MAX_SAFE_INTEGER : index;
  }));
  if (!Number.isFinite(start) || start === Number.MAX_SAFE_INTEGER) return [];
  const parsed = JSON.parse(output.slice(start));
  const collect = value => {
    if (Array.isArray(value)) return value.flatMap(collect);
    if (value && typeof value === 'object') {
      if (Array.isArray(value.results)) return value.results;
      if (Array.isArray(value.result)) return value.result;
      return Object.values(value).flatMap(collect);
    }
    return [];
  };
  return collect(parsed);
}

function sqlString(value) {
  return "'" + String(value).replace(/'/g, "''") + "'";
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 20000) {
  // Keep the timeout signal alive while the caller consumes response.json(),
  // not just until fetch resolves its response headers.
  const method = options.method || 'GET';
  console.log(`[local-worker] ${method} ${new URL(url).pathname}`);
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
  console.log(`[local-worker] ${method} ${new URL(url).pathname} -> ${response.status}`);
  return response;
}

async function waitForWorker() {
  let lastError;
  for (let attempt = 0; attempt < 45; attempt += 1) {
    if (worker.exitCode !== null || !worker.pid) throw new Error(`Wrangler dev exited before becoming ready (code ${worker.exitCode}).\n${workerOutput.join('')}`);
    try {
      const response = await fetchWithTimeout(baseUrl + '/api/health', {}, 2000);
      if (response.ok) return;
      lastError = new Error(`Health endpoint returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    if (attempt % 10 === 9) console.log(`[local-worker] waiting for health check (${attempt + 1}/45): ${String(lastError?.message || lastError)}`);
    await delay(1000);
  }
  throw new Error('Local Worker did not become ready: ' + String(lastError?.message || lastError) + '\n' + workerOutput.join(''));
}

function candidate(label, format = 'paragraph', originalContent) {
  const text = originalContent || Array.from({ length: 45 }, (_, index) =>
    `Government examination passage ${label} explains public administration, education, infrastructure, technology, responsible citizenship and effective service delivery in a democratic society.`
  ).join(' ');
  return {
    titleMode: 'auto',
    clientFileId: crypto.randomUUID(),
    originalContent: text,
    content: text,
    sourceFilename: `source-${label}.txt`,
    sourceMimeType: 'text/plain',
    sourceSha256: 'a'.repeat(64),
    sourceFormat: 'txt',
    format,
    difficulty: 'standard'
  };
}

async function postImport(token, batchId, groups) {
  console.log(`[local-import] batch ${batchId}: ${groups.length} profile group(s)`);
  return fetchWithTimeout(baseUrl + '/api/admin/passages/import-batch-resumable', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer ' + token
    },
    body: JSON.stringify({ batchId, groups })
  });
}

try {
  const exams = executeD1(
    "SELECT id, code, language FROM examinations WHERE status = 'active' AND code IN ('SSC_CGL_2026_DEST_EN','SSC_CHSL_2026_LDC_JSA_EN') ORDER BY code"
  );
  assert.equal(exams.length, 2, 'Both active SSC profiles required for cross-profile D1 integration test must exist.');
  const cgl = exams.find(exam => exam.code === 'SSC_CGL_2026_DEST_EN');
  const chsl = exams.find(exam => exam.code === 'SSC_CHSL_2026_LDC_JSA_EN');
  assert.ok(cgl && chsl);

  const email = nonce + '@example.test';
  executeD1(
    `INSERT INTO users (name,email,password,role,status) VALUES ('Local Passage Batch Test',${sqlString(email)},'integration-test-only','SUPER_ADMIN','active')`
  );
  const userRows = executeD1(`SELECT id FROM users WHERE email=${sqlString(email)} LIMIT 1`);
  const userId = Number(userRows[0]?.id);
  assert.ok(Number.isSafeInteger(userId) && userId > 0, 'Local admin test user must be created.');

  const jti = 'local-' + nonce.padEnd(48, 'x').slice(0, 48);
  const token = await signJWT({ userId, jti }, secret, 3600);
  const tokenHashBytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
  const tokenHash = Array.from(tokenHashBytes, byte => byte.toString(16).padStart(2, '0')).join('');
  executeD1(
    `INSERT INTO user_sessions (user_id,token_id,token_hash,expires_at) VALUES (${userId},${sqlString(jti)},${sqlString(tokenHash)},datetime('now','+1 hour'))`
  );

  console.log('Starting isolated local Worker for grouped-import integration checks.');
  worker = spawn('npx', [
    'wrangler', 'dev', '--local', '--ip', '127.0.0.1', '--port', String(port),
    '--var', `JWT_SECRET:${secret}`
  ], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: '1' } });
  captureWorkerOutput(worker.stdout, 'stdout');
  captureWorkerOutput(worker.stderr, 'stderr');
  worker.on('error', error => workerOutput.push('[spawn] ' + error.message));
  await waitForWorker();
  console.log('Local Worker health check passed; beginning grouped import assertions.');

  const unauthenticated = await fetchWithTimeout(baseUrl + '/api/admin/passages/import-batch-resumable', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ batchId: crypto.randomUUID(), groups: [] })
  });
  assert.equal(unauthenticated.status, 401, 'Grouped import must reject requests without a bearer token.');

  const sharedSourceForCrossProfile = candidate('shared-source').originalContent;
  const firstGroups = [
    {
      examId: Number(cgl.id), language: cgl.language, format: 'paragraph', difficulty: 'standard',
      formatterConfig: {},
      files: [
        candidate('alpha', 'paragraph', sharedSourceForCrossProfile),
        candidate('beta')
      ]
    },
    {
      examId: Number(chsl.id), language: chsl.language, format: 'paragraph', difficulty: 'standard',
      formatterConfig: {},
      files: [candidate('shared-source', 'paragraph', sharedSourceForCrossProfile)]
    }
  ];

  const firstBatchId = crypto.randomUUID();
  const first = await postImport(token, firstBatchId, firstGroups);
  const firstBody = await first.json();
  assert.equal(first.status, 201, JSON.stringify(firstBody));
  assert.equal(firstBody.imported, 3, 'Two candidates from one source and the same source identity in another profile must all insert.');
  assert.equal(firstBody.skipped, 0);
  assert.equal(firstBody.rejected, 0);

  const retry = await postImport(token, firstBatchId, firstGroups);
  const retryBody = await retry.json();
  assert.equal(retry.status, 201, JSON.stringify(retryBody));
  assert.equal(retryBody.imported, 0, 'Exact retry must not create duplicate passages.');
  assert.equal(retryBody.skipped, 3, 'Every already-imported candidate must be recognized independently.');
  const batchStatus = await fetchWithTimeout(baseUrl + '/api/admin/passages/import-batches/' + firstBatchId, { headers: { authorization: 'Bearer ' + token } });
  assert.equal(batchStatus.status, 200, 'The owning admin can recover the persisted batch status.');
  const batchStatusBody = await batchStatus.json();
  assert.equal(batchStatusBody.files.length, 3, 'D1 must retain one checkpoint per candidate.');
  assert.equal(Number(batchStatusBody.batch.expected_files), 3, 'D1 trigger must count each candidate exactly once, including across retries.');
  assert.ok(batchStatusBody.files.every(file => ['imported','skipped'].includes(file.status)), 'Every successful candidate must have a terminal checkpoint.');

  // A duplicate INSERT OR IGNORE must remain safe at the 500-candidate cap.
  executeD1(
    `UPDATE passage_import_batches SET expected_files=500 WHERE batch_id=${sqlString(firstBatchId)}`
  );
  const fullBatchRetry = await postImport(token, firstBatchId, firstGroups);
  const fullBatchRetryBody = await fullBatchRetry.json();
  assert.equal(fullBatchRetry.status, 201, JSON.stringify(fullBatchRetryBody));
  assert.equal(fullBatchRetryBody.imported, 0);
  assert.equal(fullBatchRetryBody.skipped, 3, 'A full batch must still permit idempotent retries of already-registered candidates.');
  executeD1(
    `UPDATE passage_import_batches SET expected_files=(SELECT COUNT(*) FROM passage_import_batch_files WHERE batch_id=${sqlString(firstBatchId)}) WHERE batch_id=${sqlString(firstBatchId)}`
  );

  const reusedIdWithChangedContent = {
    ...firstGroups[0].files[0],
    originalContent: firstGroups[0].files[0].originalContent + ' changed source payload',
    content: firstGroups[0].files[0].content + ' changed source payload'
  };
  const identityMismatch = await postImport(token, firstBatchId, [{
    examId: Number(cgl.id), language: cgl.language, format: 'paragraph', difficulty: 'standard',
    formatterConfig: {}, files: [reusedIdWithChangedContent]
  }]);
  const identityMismatchBody = await identityMismatch.json();
  assert.equal(identityMismatch.status, 207, JSON.stringify(identityMismatchBody));
  assert.equal(identityMismatchBody.imported, 0, 'A candidate ID must never be reusable for different content.');
  assert.equal(identityMismatchBody.rejected, 1, 'Changed content under a prior candidate ID must be rejected.');

  const invalidCandidate = candidate('invalid-format', 'normal');
  const partialGroup = [{
    examId: Number(cgl.id), language: cgl.language, format: 'paragraph', difficulty: 'standard',
    formatterConfig: {},
    files: [
      candidate('gamma'),
      invalidCandidate,
      candidate('delta')
    ]
  }];
  const partialBatchId = crypto.randomUUID();
  const partial = await postImport(token, partialBatchId, partialGroup);
  const partialBody = await partial.json();
  assert.equal(partial.status, 207, JSON.stringify(partialBody));
  assert.equal(partialBody.imported, 2);
  assert.equal(partialBody.rejected, 1);

  invalidCandidate.format = 'paragraph';
  invalidCandidate.originalContent += ' corrected source content';
  invalidCandidate.content += ' corrected source content';
  const corrected = await postImport(token, partialBatchId, [{
    examId: Number(cgl.id), language: cgl.language, format: 'paragraph', difficulty: 'standard',
    formatterConfig: {}, files: [invalidCandidate]
  }]);
  const correctedBody = await corrected.json();
  assert.equal(corrected.status, 201, JSON.stringify(correctedBody));
  assert.equal(correctedBody.imported, 1, 'A failed candidate can be corrected and retried with its stable ID.');
  assert.equal(correctedBody.rejected, 0);

  console.log('Grouped import, idempotency, partial failure and retry assertions passed.');
  const passageRows = executeD1(
    `SELECT exam_id, passage_number, source_filename FROM passages WHERE created_by=${userId} ORDER BY exam_id, passage_number`
  );
  const cglRows = passageRows.filter(row => Number(row.exam_id) === Number(cgl.id));
  const chslRows = passageRows.filter(row => Number(row.exam_id) === Number(chsl.id));
  assert.deepEqual(cglRows.map(row => Number(row.passage_number)), [1, 2, 3, 4, 5], 'Successful candidates receive consecutive per-profile numbers; rejected candidates do not consume a number and a corrected retry receives the next number.');
  assert.deepEqual(chslRows.map(row => Number(row.passage_number)), [1], 'Passage numbering is independent for each profile.');

  console.log(JSON.stringify({
    status: 'passed',
    assertions: [
      'unauthenticated request rejected',
      'two candidates from one source file both inserted',
      'same source identity imported independently into another profile',
      'exact retry recognized all three existing candidates without duplication',
      'D1 persisted per-candidate terminal checkpoints and owner-scoped recovery endpoint returned them',
      'a full 500-candidate batch still permits idempotent retries of existing candidates',
      'reusing a candidate UUID with changed content was rejected by its stored fingerprint',
      'a failed candidate was safely rebound to corrected content and retried without leaving a stuck failure',
      'partial failure did not stop later candidates',
      'rejected candidate did not consume a passage number',
      'passage numbering remained independent per profile'
    ],
    inserted: passageRows.length
  }, null, 2));
} finally {
  if (worker && worker.exitCode === null) worker.kill('SIGTERM');
}

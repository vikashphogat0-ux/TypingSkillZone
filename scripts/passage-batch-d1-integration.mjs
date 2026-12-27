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

function executeD1(sql) {
  const result = spawnSync('npx', ['wrangler', 'd1', 'execute', database, '--local', '--json', '--command', sql], {
    encoding: 'utf8',
    env: { ...process.env, CI: '1' },
    maxBuffer: 10 * 1024 * 1024
  });
  if (result.status !== 0) throw new Error(`Local D1 command failed:\n${result.stderr}\n${result.stdout}`);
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

async function waitForWorker() {
  let lastError;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (worker.exitCode !== null) throw new Error('Wrangler dev exited before becoming ready.');
    try {
      const response = await fetch(baseUrl + '/api/health');
      if (response.ok) return;
      lastError = new Error(`Health endpoint returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await delay(1000);
  }
  throw new Error('Local Worker did not become ready: ' + String(lastError?.message || lastError));
}

function candidate(label, format = 'paragraph', originalContent) {
  const text = originalContent || Array.from({ length: 45 }, (_, index) =>
    `Government examination passage ${label} explains public administration, education, infrastructure, technology, responsible citizenship and effective service delivery in a democratic society.`
  ).join(' ');
  return {
    titleMode: 'auto',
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

async function postImport(token, groups, batchId) {
  return fetch(baseUrl + '/api/admin/passages/import-batch', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer ' + token
    },
    body: JSON.stringify({ groups, ...(batchId ? { batchId } : {}) })
  });
}

async function createImportBatch(token, payload) {
  return fetch(baseUrl + '/api/admin/passages/import-batches', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    body: JSON.stringify(payload)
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

  worker = spawn('npx', [
    'wrangler', 'dev', '--local', '--ip', '127.0.0.1', '--port', String(port),
    '--var', `JWT_SECRET:${secret}`
  ], { stdio: 'ignore', env: { ...process.env, CI: '1' } });
  await waitForWorker();

  const unauthenticated = await fetch(baseUrl + '/api/admin/passages/import-batch', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ groups: [] })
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

  const first = await postImport(token, firstGroups);
  const firstBody = await first.json();
  assert.equal(first.status, 201, JSON.stringify(firstBody));
  assert.equal(firstBody.imported, 3, 'Two candidates from one source and the same source identity in another profile must all insert.');
  assert.equal(firstBody.skipped, 0);
  assert.equal(firstBody.rejected, 0);

  const retry = await postImport(token, firstGroups);
  const retryBody = await retry.json();
  assert.equal(retry.status, 201, JSON.stringify(retryBody));
  assert.equal(retryBody.imported, 0, 'Exact retry must not create duplicate passages.');
  assert.equal(retryBody.skipped, 3, 'Every already-imported candidate must be recognized independently.');

  const partialGroup = [{
    examId: Number(cgl.id), language: cgl.language, format: 'paragraph', difficulty: 'standard',
    formatterConfig: {},
    files: [
      candidate('gamma'),
      candidate('invalid-format', 'normal'),
      candidate('delta')
    ]
  }];
  const partial = await postImport(token, partialGroup);
  const partialBody = await partial.json();
  assert.equal(partial.status, 207, JSON.stringify(partialBody));
  assert.equal(partialBody.imported, 2);
  assert.equal(partialBody.rejected, 1);

  const passageRows = executeD1(
    `SELECT exam_id, passage_number, source_filename FROM passages WHERE created_by=${userId} ORDER BY exam_id, passage_number`
  );
  const cglRows = passageRows.filter(row => Number(row.exam_id) === Number(cgl.id));
  const chslRows = passageRows.filter(row => Number(row.exam_id) === Number(chsl.id));
  assert.deepEqual(cglRows.map(row => Number(row.passage_number)), [1, 2, 3, 4], 'Successful candidates receive consecutive per-profile numbers; rejected candidates do not consume a number.');
  assert.deepEqual(chslRows.map(row => Number(row.passage_number)), [1], 'Passage numbering is independent for each profile.');

  const resumableBatchId = crypto.randomUUID();
  const resumableCandidates = [
    { ...candidate('resume-alpha'), clientFileId: crypto.randomUUID() },
    { ...candidate('resume-beta'), clientFileId: crypto.randomUUID() }
  ];
  const registration = await createImportBatch(token, {
    batchId: resumableBatchId,
    expectedFiles: resumableCandidates.length,
    files: resumableCandidates.map(file => ({
      clientFileId: file.clientFileId,
      examId: Number(cgl.id),
      sourceFilename: file.sourceFilename,
      sourceSha256: file.sourceSha256
    }))
  });
  const registrationBody = await registration.json();
  assert.equal(registration.status, 200, JSON.stringify(registrationBody));
  assert.equal(registrationBody.files.length, 2, 'Batch initialization must register every candidate checkpoint.');
  const registrationRetry = await createImportBatch(token, {
    batchId: resumableBatchId,
    expectedFiles: resumableCandidates.length,
    files: resumableCandidates.map(file => ({
      clientFileId: file.clientFileId,
      examId: Number(cgl.id),
      sourceFilename: file.sourceFilename,
      sourceSha256: file.sourceSha256
    }))
  });
  assert.equal(registrationRetry.status, 200, 'Re-registering the same batch and candidate metadata must be idempotent.');
  const registrationConflict = await createImportBatch(token, {
    batchId: resumableBatchId,
    expectedFiles: resumableCandidates.length,
    files: resumableCandidates.map((file, index) => ({
      clientFileId: file.clientFileId,
      examId: Number(cgl.id),
      sourceFilename: index === 0 ? 'tampered-source.txt' : file.sourceFilename,
      sourceSha256: file.sourceSha256
    }))
  });
  assert.equal(registrationConflict.status, 409, 'A candidate ID must not be rebound to different source metadata.');

  const resumableGroup = [{
    examId: Number(cgl.id), language: cgl.language, format: 'paragraph', difficulty: 'standard',
    formatterConfig: {}, files: resumableCandidates
  }];
  const resumableFirst = await postImport(token, resumableGroup, resumableBatchId);
  const resumableFirstBody = await resumableFirst.json();
  assert.equal(resumableFirst.status, 201, JSON.stringify(resumableFirstBody));
  assert.equal(resumableFirstBody.imported, 2, 'First resumable import must create both candidates.');

  // Simulate a worker crash after passage INSERT committed but before the
  // separate candidate checkpoint UPDATE completed.
  executeD1(
    `UPDATE passage_import_batch_files SET status='pending',passage_id=NULL WHERE batch_id=${sqlString(resumableBatchId)}`
  );
  const resumableRetry = await postImport(token, resumableGroup, resumableBatchId);
  const resumableRetryBody = await resumableRetry.json();
  assert.equal(resumableRetry.status, 201, JSON.stringify(resumableRetryBody));
  assert.equal(resumableRetryBody.imported, 0, 'Retry after a simulated lost response must not insert duplicate passage rows.');
  assert.equal(resumableRetryBody.skipped, 2, 'Retry must resolve both candidates from their durable passage identities.');

  const batchStatusResponse = await fetch(baseUrl + '/api/admin/passages/import-batches/' + resumableBatchId, {
    headers: { authorization: 'Bearer ' + token }
  });
  const batchStatus = await batchStatusResponse.json();
  assert.equal(batchStatusResponse.status, 200, JSON.stringify(batchStatus));
  assert.equal(batchStatus.batch.status, 'completed');
  assert.equal(batchStatus.counts.imported, 2, 'Batch status must expose the durable imported checkpoint count.');

  console.log(JSON.stringify({
    status: 'passed',
    assertions: [
      'unauthenticated request rejected',
      'two candidates from one source file both inserted',
      'same source identity imported independently into another profile',
      'exact retry recognized all three existing candidates without duplication',
      'partial failure did not stop later candidates',
      'rejected candidate did not consume a passage number',
      'passage numbering remained independent per profile',
      'resumable batch registration persisted two candidate checkpoints and exact re-registration was idempotent',
      'candidate ID metadata rebinding was rejected',
      'resumable import retry recovered passage rows after simulated checkpoint interruption without duplicates',
      'batch status reported completed imported checkpoints'
    ],
    inserted: passageRows.length
  }, null, 2));
} finally {
  if (worker && worker.exitCode === null) worker.kill('SIGTERM');
}

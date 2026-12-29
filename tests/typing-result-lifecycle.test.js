import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import app from '../src/index.js';
import { signJWT } from '../src/middleware/auth.js';

const secret = 'test-secret-that-is-long-enough-for-hmac-256';
const referenceText = Array.from({ length: 400 }, (_, index) => 'word' + index).join(' ');
const typedText = referenceText.replace('word0', 'worx0');

function lifecycleDb() {
  const state = {
    statements: [],
    serverNow: '2026-12-08 10:10:00',
    session: {
      id: 41,
      student_id: 7,
      exam_profile_id: 3,
      passage_id: 9,
      passage_number: 1,
      status: 'active',
      attempt_mode: 'exam',
      typing_started_at: '2026-12-08 10:00:00',
      started_at: '2026-12-08 09:59:00',
      reference_text_snapshot: referenceText,
      passage_language_snapshot: 'English',
      reference_text: 'Administrator changed this passage after the candidate started.',
      attempt_rules_snapshot: JSON.stringify({
        code: 'DELHI_POLICE_HCM_EN',
        profile_configuration: JSON.stringify({ delhi_police_hcm_config: { minimumNetWpm: 30 } }),
        duration_minutes: 10,
        evaluation_mode: 'word',
        error_penalty: 1,
        max_errors: null,
        passing_wpm: 0,
        passing_accuracy: 0,
        input_mode: 'paper-to-screen'
      })
    },
    result: null,
    historyRows: [],
    passageDeleted: false
  };

  return {
    state,
    prepare(sql) {
      const statement = {
        values: [],
        bind(...values) {
          this.values = values;
          state.statements.push({ sql, values });
          return this;
        },
        async first() {
          if (sql.includes("SELECT datetime('now') AS server_now")) return { server_now: state.serverNow };
          if (sql.includes('FROM user_sessions WHERE token_id = ?')) return { id: 99 };
          if (sql.includes('SELECT id, role, status FROM users WHERE id = ?')) {
            return { id: this.values[0], role: 'USER', status: 'active' };
          }
          if (sql.includes('SELECT ps.id, ps.status, ps.attempt_mode, ps.typing_started_at') && sql.includes('FROM practice_sessions ps JOIN student_profiles')) {
            if (Number(this.values[1]) !== Number(state.session.student_id)) return null;
            if (state.passageDeleted && sql.includes('JOIN passages p') && !sql.includes('LEFT JOIN passages p')) return null;
            return {
              ...state.session,
              id: 41,
              status: state.session.status,
              attempt_mode: state.session.attempt_mode,
              typing_started_at: state.session.typing_started_at,
              ended_at: state.session.ended_at || null,
              typed_text: state.session.typed_text || null,
              code: 'DELHI_POLICE_HCM_EN',
              input_mode: 'paper-to-screen',
              profile_configuration: JSON.stringify({ delhi_police_hcm_config: { minimumNetWpm: 45 } }),
              duration_minutes: 5,
              evaluation_mode: 'word',
              error_penalty: 1,
              max_errors: null,
              passing_wpm: 0,
              passing_accuracy: 0,
              reference_text: state.session.reference_text,
              reference_text_snapshot: state.session.reference_text_snapshot,
              passage_language_snapshot: state.session.passage_language_snapshot,
              attempt_rules_snapshot: state.session.attempt_rules_snapshot,
              passage_language: 'English'
            };
          }
          if (sql.includes('SELECT ps.id, ps.student_id, ps.exam_profile_id, ps.passage_id') && sql.includes('FROM practice_sessions ps JOIN student_profiles')) {
            if (Number(this.values[1]) !== Number(state.session.student_id)) return null;
            return {
              ...state.session,
              id: 41,
              student_id: 7,
              exam_profile_id: 3,
              passage_id: 9,
              passage_number: 1,
              status: state.session.status,
              attempt_mode: state.session.attempt_mode,
              typing_started_at: state.session.typing_started_at,
              ended_at: state.session.ended_at,
              typed_text: state.session.typed_text,
              input_metrics: state.session.input_metrics,
              code: 'DELHI_POLICE_HCM_EN',
              profile_configuration: JSON.stringify({ delhi_police_hcm_config: { minimumNetWpm: 45 } }),
              duration_minutes: 5,
              evaluation_mode: 'character',
              error_penalty: 1,
              max_errors: null,
              passing_wpm: 0,
              passing_accuracy: 0,
              reference_text: state.session.reference_text,
              reference_text_snapshot: state.session.reference_text_snapshot,
              passage_language_snapshot: state.session.passage_language_snapshot,
              attempt_rules_snapshot: state.session.attempt_rules_snapshot,
              passage_language: 'English'
            };
          }
          if (sql.includes('SELECT sp.id, sp.exam_id, sp.plan, e.code FROM student_profiles')) {
            return Number(this.values[1]) === 7
              ? { id: 3, exam_id: 5, plan: 'free', code: 'DELHI_POLICE_HCM_EN' }
              : null;
          }
          if (sql.includes('SELECT id, status, typing_started_at FROM practice_sessions WHERE id = ? AND student_id = ?')) {
            return Number(this.values[1]) === Number(state.session.student_id)
              ? { id: state.session.id, status: state.session.status, typing_started_at: state.session.typing_started_at }
              : null;
          }
          if (sql.includes('SELECT id, passage_number FROM passages')) {
            return { id: 9, passage_number: 1 };
          }
          if (sql.includes('FROM passage_assignments WHERE passage_id = ?')) return null;
          if (sql.includes("status = 'completed'")) {
            return state.session.status === 'completed' &&
              state.session.id === this.values[0] &&
              state.session.student_id === this.values[1] &&
              state.session.exam_profile_id === this.values[2] &&
              state.session.passage_id === this.values[3]
              ? { id: state.session.id }
              : null;
          }
          if (sql.includes('SELECT * FROM practice_sessions WHERE id = ? AND student_id = ?')) {
            return state.session.id === this.values[0] &&
              state.session.student_id === this.values[1]
              ? { ...state.session }
              : null;
          }
          if (sql.includes('FROM results r')) {
            if (!state.result || this.values[0] !== state.result.id || Number(this.values[1]) !== Number(state.result.student_id)) return null;
            return {
              ...state.result,
              code: state.result.examination_code,
              exam_code: state.result.examination_code,
              typed_text: state.session.typed_text,
              input_metrics: state.session.input_metrics,
              passage_title: 'Integration fixture',
              reference_text: state.session.reference_text,
              reference_text_snapshot: state.session.reference_text_snapshot,
              passage_language_snapshot: state.session.passage_language_snapshot,
              attempt_rules_snapshot: state.session.attempt_rules_snapshot,
              passage_language: 'English',
              exam_name: 'Test Exam',
              exam_language: 'English',
              evaluation_mode: 'character',
              error_penalty: 1,
              max_errors: null,
              passing_wpm: 0,
              passing_accuracy: 0
            };
          }
          if (sql.includes('SELECT * FROM results WHERE id = ? AND student_id = ?')) {
            return state.result && this.values[0] === state.result.id && Number(this.values[1]) === Number(state.result.student_id)
              ? { ...state.result }
              : null;
          }
          return null;
        },
        async run() {
          if (sql.includes('UPDATE user_sessions SET last_seen_at')) {
            return { meta: { changes: 1 } };
          }
          if (sql.includes('UPDATE practice_sessions SET')) {
            const setClause = sql.split(' WHERE ')[0].split(' SET ')[1] || '';
            const columns = [...setClause.matchAll(/([a-z_]+) = \?/g)].map(match => match[1]);
            columns.forEach((column, index) => {
              state.session[column] = this.values[index];
            });
            if (columns.includes('status')) state.session.status = this.values[columns.indexOf('status')];
            return { meta: { changes: 1 } };
          }
          if (sql.includes('INTO results (student_id')) {
            const [studentId, profileId, code, passageId, passageNumber, grossWpm, netWpm,
              accuracy, errors, qualification, timeTaken, source, sessionId] = this.values;
            state.result = {
              id: 55,
              student_id: studentId,
              examination_profile_id: profileId,
              examination_code: code,
              passage_id: passageId,
              passage_number: passageNumber,
              gross_wpm: grossWpm,
              net_wpm: netWpm,
              accuracy,
              total_errors: errors,
              qualification,
              time_taken: timeTaken,
              source,
              practice_session_id: sessionId,
              created_at: '2026-12-08 10:10:00'
            };
            return { meta: { changes: 1, last_row_id: 55 } };
          }
          return { meta: { changes: 1, last_row_id: 1 } };
        },
        async all() {
          if (sql.includes('FROM results r') && state.historyRows.length) {
            const [, profileId, , , cursorCreatedAt, , cursorId, pageLimit] = this.values;
            const ordered = state.historyRows
              .filter(row => profileId == null || row.examination_profile_id === profileId)
              .filter(row => cursorCreatedAt == null || row.created_at < cursorCreatedAt
                || (row.created_at === cursorCreatedAt && row.id < cursorId))
              .sort((left, right) => right.created_at.localeCompare(left.created_at) || right.id - left.id);
            return { results: ordered.slice(0, pageLimit).map(row => ({
              ...row, typed_text: null, input_metrics: null, reference_text_snapshot: null,
              passage_language_snapshot: null, attempt_rules_snapshot: null
            })) };
          }
          if (sql.includes('FROM results r') && state.result) {
            return {
              results: [{
                ...state.result,
                typed_text: state.session.typed_text,
                input_metrics: state.session.input_metrics,
                reference_text_snapshot: state.session.reference_text_snapshot,
                passage_language_snapshot: state.session.passage_language_snapshot,
                attempt_rules_snapshot: state.session.attempt_rules_snapshot,
                passage_title: 'Integration fixture',
                reference_text: state.session.reference_text,
                passage_language: 'English',
                exam_name: 'Test Exam',
                exam_language: 'English',
                evaluation_mode: 'character',
                error_penalty: 1,
                max_errors: null,
                passing_wpm: 0,
                passing_accuracy: 0
              }]
            };
          }
          return { results: [] };
        }
      };
      return statement;
    }
  };
}

async function authorizedRequest(path, init, db, userId = 7) {
  const token = await signJWT({
    userId,
    jti: 'test-session-id-012345678901234567890123456789'
  }, secret);
  return app.request(path, {
    ...init,
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      ...(init.headers || {})
    }
  }, {
    DB: db,
    JWT_SECRET: secret,
    FRONTEND_URL: 'https://typingskillzone.in'
  });
}

test('legacy session without server start time is rejected with a safe restart instruction', async () => {
  const db = lifecycleDb();
  db.state.session.typing_started_at = null;

  const response = await authorizedRequest('/api/practice/sessions/41', {
    method: 'PATCH',
    body: JSON.stringify({ typedText, status: 'completed' })
  }, db);

  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.code, 'SERVER_START_TIME_MISSING');
  assert.match(body.error, /Restart the attempt using the latest TypingSkillZone version/);
  assert.equal(db.state.session.status, 'active');
});

test('legacy completed sessions without a valid immutable rules snapshot cannot create certified results', async () => {
  const db = lifecycleDb();
  db.state.session.status = 'completed';
  db.state.session.typed_text = typedText;
  db.state.session.ended_at = '2026-12-08 10:10:00';
  db.state.session.attempt_rules_snapshot = '{malformed';

  const response = await authorizedRequest('/api/results', {
    method: 'POST',
    body: JSON.stringify({
      examinationProfileId: 3,
      examinationCode: 'DELHI_POLICE_HCM_EN',
      passageId: 9,
      passageNumber: 1,
      sessionId: 41
    })
  }, db);

  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.code, 'ATTEMPT_RULES_SNAPSHOT_INVALID');
  assert.equal(db.state.result, null);
  assert.equal(db.state.result, null);
});

test('completed typing session persists its transcript and saved result report reproduces the score', async () => {
  const db = lifecycleDb();

  const completeSession = await authorizedRequest('/api/practice/sessions/41', {
    method: 'PATCH',
    body: JSON.stringify({
      typedText,
      inputMetrics: {
        textInputEvents: 500,
        backspacePresses: 0,
        deletePresses: 0,
        enterPresses: 0,
        tabPresses: 0,
        displayMode: 'paper-to-screen'
      },
      status: 'completed'
    })
  }, db);

  assert.equal(completeSession.status, 200);
  const completedBody = await completeSession.json();
  assert.equal(db.state.session.status, 'completed');
  assert.equal(db.state.session.typed_text, typedText);
  assert.equal(JSON.parse(db.state.session.input_metrics).attemptMode, 'exam');
  assert.equal(completedBody.session.ended_at, db.state.serverNow);
  assert.equal(completedBody.score.time_taken, 600);

  const saveResult = await authorizedRequest('/api/results', {
    method: 'POST',
    body: JSON.stringify({
      examinationProfileId: 3,
      examinationCode: 'DELHI_POLICE_HCM_EN',
      passageId: 9,
      passageNumber: 1,
      sessionId: 41
    })
  }, db);

  assert.equal(saveResult.status, 201, JSON.stringify(await saveResult.clone().json()));
  const savedBody = await saveResult.json();
  assert.equal(savedBody.result.id, 55);
  assert.equal(db.state.result.practice_session_id, 41);
  assert.equal(db.state.result.time_taken, completedBody.score.time_taken);
  assert.equal(db.state.result.total_errors, 1);
  const resultSessionQuery = db.state.statements.find(entry => entry.sql.includes('ps.status = \'completed\'') && entry.sql.includes('FROM practice_sessions ps JOIN student_profiles'));
  assert.ok(resultSessionQuery);
  assert.match(resultSessionQuery.sql, /LEFT JOIN passages p/);
  assert.doesNotMatch(resultSessionQuery.sql, /p\.status = 'published'/);
  const profileQuery = db.state.statements.find(entry => entry.sql.includes('SELECT sp.id, sp.exam_id, sp.plan, e.code FROM student_profiles'));
  assert.ok(profileQuery);
  assert.doesNotMatch(profileQuery.sql, /sp\.status = 'active'|e\.status = 'active'/);
  assert.equal(db.state.result.qualification, 'Qualified');
  const resultInsert = db.state.statements.find(entry => entry.sql.includes('INTO results (student_id'));
  assert.ok(resultInsert);
  assert.match(resultInsert.sql, /^INSERT OR IGNORE INTO results/);

  const history = await authorizedRequest('/api/results?limit=250', { method: 'GET' }, db);
  assert.equal(history.status, 200);
  const historyBody = await history.json();
  assert.equal(historyBody.results.length, 1);
  assert.equal(historyBody.results[0].id, 55);
  assert.equal(historyBody.results[0].typed_text_available, true);
  assert.equal(historyBody.results[0].typed_keystrokes, typedText.length);
  assert.ok(historyBody.results[0].words_at_keystrokes > 0);
  assert.ok(historyBody.results[0].gross_wpm > 30);
  assert.ok(historyBody.results[0].net_wpm > 30);
  assert.equal(historyBody.results[0].total_errors, 1);
  assert.equal(historyBody.results[0].qualification, 'Qualified');
  assert.equal(historyBody.results[0].time_taken, 600);
  assert.equal(Object.hasOwn(historyBody.results[0], 'typed_text'), false);
  assert.equal(Object.hasOwn(historyBody.results[0], 'reference_text'), false);

  const report = await authorizedRequest('/api/results/55/analysis', { method: 'GET' }, db);
  assert.equal(report.status, 200);
  const reportBody = await report.json();

  assert.equal(reportBody.result.typed_text_available, true);
  assert.ok(reportBody.result.stored_gross_wpm > 30);
  assert.ok(reportBody.result.stored_net_wpm > 30);
  assert.equal(reportBody.result.gross_wpm, reportBody.result.stored_gross_wpm);
  assert.equal(reportBody.result.net_wpm, reportBody.result.stored_net_wpm);
  assert.equal(reportBody.result.stored_metrics_consistency, 'matched');
  assert.deepEqual(reportBody.result.stored_metric_mismatches, {});
  assert.ok(reportBody.result.accuracy >= 99);
  assert.equal(reportBody.result.total_errors, 1);
  assert.equal(reportBody.metrics.elapsed, 600);
  assert.equal(reportBody.metrics.qualified, true);
  assert.equal(reportBody.analysis.summary.fullMistakes + reportBody.analysis.summary.halfMistakes, 1);
  assert.equal(reportBody.typedText, typedText);
  assert.equal(reportBody.referenceText, referenceText);
  assert.equal(reportBody.metrics.qualified, true);
  assert.equal(reportBody.inputMetrics.attemptMode, 'exam');

  // Editing the live passage after an attempt must not change its historical report.
  db.state.session.reference_text = 'A completely different passage published after this attempt.';
  const editedPassageReport = await authorizedRequest('/api/results/55/analysis', { method: 'GET' }, db);
  const editedPassageBody = await editedPassageReport.json();
  assert.equal(editedPassageBody.referenceText, referenceText);
  assert.equal(editedPassageBody.result.historical_integrity, 'verified');

  // A malformed rules snapshot must never fall back to the current exam configuration.
  db.state.session.attempt_rules_snapshot = '{malformed';
  const invalidSnapshotReport = await authorizedRequest('/api/results/55/analysis', { method: 'GET' }, db);
  const invalidSnapshotBody = await invalidSnapshotReport.json();
  assert.equal(invalidSnapshotBody.result.historical_integrity, 'snapshot_invalid');
  assert.equal(invalidSnapshotBody.result.reconstruction_available, false);
  assert.equal(invalidSnapshotBody.analysis, null);
  assert.equal(invalidSnapshotBody.result.gross_wpm, db.state.result.gross_wpm);
  assert.equal(invalidSnapshotBody.result.net_wpm, db.state.result.net_wpm);

  // A deleted passage without an immutable reference snapshot must not be
  // interpreted as an empty passage in the historical detail endpoint.
  db.state.session.reference_text_snapshot = null;
  db.state.session.reference_text = null;
  const missingReferenceReport = await authorizedRequest('/api/results/55/analysis', { method: 'GET' }, db);
  assert.equal(missingReferenceReport.status, 200);
  const missingReferenceBody = await missingReferenceReport.json();
  assert.equal(missingReferenceBody.referenceText, null);
  assert.equal(missingReferenceBody.typedText, typedText);
  assert.equal(missingReferenceBody.analysis, null);
  assert.equal(missingReferenceBody.result.typed_text_available, false);
});

test('result history and detail expose persisted-score drift while serving reconstructed metrics', async () => {
  const db = lifecycleDb();
  db.state.session.typed_text = typedText;
  db.state.result = {
    id: 55, student_id: 7, examination_profile_id: 3,
    examination_code: 'DELHI_POLICE_HCM_EN', passage_id: 9, passage_number: 1,
    gross_wpm: 1, net_wpm: 2, accuracy: 3, total_errors: 99,
    qualification: 'Qualified', time_taken: 600, source: 'exam',
    practice_session_id: 41, created_at: '2026-12-08 10:10:00'
  };

  const history = await authorizedRequest('/api/results?limit=10', {}, db);
  assert.equal(history.status, 200);
  const historyResult = (await history.json()).results[0];
  assert.equal(historyResult.stored_metrics_consistency, 'mismatch');
  assert.equal(historyResult.stored_gross_wpm, 1);
  assert.notEqual(historyResult.gross_wpm, historyResult.stored_gross_wpm);
  assert.deepEqual(Object.keys(historyResult.stored_metric_mismatches).sort(),
    ['accuracy', 'gross_wpm', 'net_wpm', 'total_errors']);

  const detail = await authorizedRequest('/api/results/55/analysis', {}, db);
  assert.equal(detail.status, 200);
  const detailResult = (await detail.json()).result;
  assert.equal(detailResult.stored_metrics_consistency, 'mismatch');
  assert.equal(detailResult.gross_wpm, historyResult.gross_wpm);
  assert.equal(detailResult.net_wpm, historyResult.net_wpm);
  assert.equal(detailResult.accuracy, historyResult.accuracy);
  assert.equal(detailResult.total_errors, historyResult.total_errors);
  assert.deepEqual(detailResult.stored_metric_mismatches, historyResult.stored_metric_mismatches);
});

test('Delhi Police HCM retype passes are included in server-authoritative result alignment', async () => {
  const db = lifecycleDb();
  const repeatedTranscript = referenceText + ' ' + referenceText;
  const response = await authorizedRequest('/api/practice/sessions/41', {
    method: 'PATCH',
    body: JSON.stringify({
      typedText: repeatedTranscript,
      inputMetrics: { textInputEvents: 800, backspacePresses: 0, deletePresses: 0, enterPresses: 0, tabPresses: 0, retypePasses: 1, completedPassLengths: [referenceText.length], displayMode: 'paper-to-screen' },
      status: 'completed'
    })
  }, db);

  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  assert.equal(body.score.errorCount, 0);
  assert.equal(body.score.typedWords, 800);
  assert.equal(body.score.correctWords, 800);
  assert.equal(body.score.accuracy, 100);
  assert.equal(JSON.parse(db.state.session.input_metrics).retypePasses, 1);
});

test('server RRB completion gate verifies pass boundaries and requires the final retype pass to be complete', async () => {
  const source = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(source, /Completed passage boundaries do not match the recorded retype count/);
  assert.match(source, /A recorded completed retype pass does not contain a complete passage attempt/);
  assert.match(source, /fullPassageCompleted = isCompleteRetypePass\(analysis\)/);
  assert.match(source, /an earlier completed pass cannot qualify an unfinished last pass/);
});

test('saved Delhi Police HCM retype report repeats the reference passage to align with every typed pass', async () => {
  const db = lifecycleDb();
  const repeatedTranscript = referenceText + ' ' + referenceText;
  const completed = await authorizedRequest('/api/practice/sessions/41', {
    method: 'PATCH',
    body: JSON.stringify({
      typedText: repeatedTranscript,
      inputMetrics: { textInputEvents: 800, backspacePresses: 0, deletePresses: 0, enterPresses: 0, tabPresses: 0, retypePasses: 1, completedPassLengths: [referenceText.length], displayMode: 'paper-to-screen' },
      status: 'completed'
    })
  }, db);
  assert.equal(completed.status, 200);

  db.state.result = {
    id: 55, student_id: 7, examination_profile_id: 3,
    examination_code: 'DELHI_POLICE_HCM_EN', passage_id: 9, passage_number: 1,
    gross_wpm: 80, net_wpm: 80, accuracy: 100, total_errors: 0,
    qualification: 'Qualified', time_taken: 600, source: 'exam',
    practice_session_id: 41, created_at: '2026-12-08 10:10:00'
  };

  const report = await authorizedRequest('/api/results/55/analysis', {}, db);
  assert.equal(report.status, 200);
  const reportBody = await report.json();
  assert.equal(reportBody.referenceText.trim().split(/\s+/u).length, 800);
  assert.equal(reportBody.analysis.wordStats.referenceWords, 800);
  assert.equal(reportBody.analysis.wordStats.typedWords, 800);
});

test('server rejects a retype completion when pass-boundary telemetry is missing', async () => {
  const db = lifecycleDb();
  const response = await authorizedRequest('/api/practice/sessions/41', {
    method: 'PATCH',
    body: JSON.stringify({
      typedText: referenceText + ' ' + referenceText,
      inputMetrics: {
        textInputEvents: 800,
        backspacePresses: 0,
        deletePresses: 0,
        enterPresses: 0,
        tabPresses: 0,
        retypePasses: 1,
        displayMode: 'paper-to-screen'
      },
      status: 'completed'
    })
  }, db);
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /pass-boundary telemetry/);
  assert.equal(db.state.session.status, 'active');
});

test('historical retype results without pass boundaries remain visible but are not falsely reconstructed', async () => {
  const db = lifecycleDb();
  db.state.session.input_metrics = JSON.stringify({ retypePasses: 1 });
  db.state.session.typed_text = typedText;
  db.state.result = {
    id: 55, student_id: 7, examination_profile_id: 3,
    examination_code: 'DELHI_POLICE_HCM_EN', passage_id: 9, passage_number: 1,
    gross_wpm: 80, net_wpm: 80, accuracy: 100, total_errors: 0,
    qualification: 'Qualified', time_taken: 600, source: 'exam',
    practice_session_id: 41, created_at: '2026-12-08 10:10:00'
  };
  const response = await authorizedRequest('/api/results/55/analysis', {}, db);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.result.historical_integrity, 'retype_unverified');
  assert.equal(body.result.reconstruction_available, false);
  assert.equal(body.analysis, null);
  assert.match(body.result.historical_integrity_reason, /pass-boundary telemetry/);
});

test('historical Delhi Police HCM attempts shorter than ten minutes are not scored as full tests', async () => {
  const db = lifecycleDb();
  db.state.session.typed_text = typedText;
  db.state.result = {
    id: 57, student_id: 7, examination_profile_id: 3,
    examination_code: 'DELHI_POLICE_HCM_EN', passage_id: 9, passage_number: 1,
    gross_wpm: 80, net_wpm: 80, accuracy: 100, total_errors: 0,
    qualification: 'Qualified', time_taken: 300, source: 'exam',
    practice_session_id: 41, created_at: '2026-12-08 10:10:00'
  };
  const response = await authorizedRequest('/api/results/57/analysis', {}, db);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.result.historical_integrity, 'timing_unverified');
  assert.equal(body.result.reconstruction_available, false);
  assert.equal(body.analysis, null);
  assert.match(body.result.historical_integrity_reason, /configured fixed examination duration/);
});

test('AIIMS insufficient input suppresses error reconstruction and reports Insufficient Attempt', async () => {
  const db = lifecycleDb();
  db.state.session.typed_text = 'x'.repeat(2000);
  db.state.session.attempt_rules_snapshot = JSON.stringify({
    snapshot_version: 1,
    code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_EN',
    profile_configuration: JSON.stringify({ aiims_cre_config: { durationSeconds: 900 } }),
    duration_minutes: 15,
    evaluation_mode: 'word',
    error_penalty: 50,
    max_errors: null,
    passing_wpm: 35,
    passing_accuracy: 0
  });
  db.state.result = {
    id: 56, student_id: 7, examination_profile_id: 3,
    examination_code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_EN', passage_id: 9, passage_number: 1,
    gross_wpm: 0, net_wpm: 0, accuracy: 0, total_errors: 0,
    qualification: 'Insufficient Attempt', time_taken: 900, source: 'exam',
    practice_session_id: 41, created_at: '2026-12-08 10:10:00'
  };
  const response = await authorizedRequest('/api/results/56/analysis', {}, db);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.result.qualification, 'Insufficient Attempt');
  assert.equal(body.result.error_checking_performed, false);
  assert.equal(body.result.net_wpm, null);
  assert.equal(body.result.accuracy, null);
  assert.equal(body.result.total_errors, null);
  assert.equal(body.analysis, null);
});

test('AHC early-submission history without server elapsed time is not assigned a fabricated full duration', async () => {
  const db = lifecycleDb();
  db.state.session.typed_text = typedText;
  db.state.session.attempt_rules_snapshot = JSON.stringify({
    snapshot_version: 1,
    code: 'AHC_RO_ARO_EN',
    profile_configuration: JSON.stringify({ ahc_typing_config: {
      durationSeconds: 1200, targetWords: 500, minimumNetWpm: 25,
      maximumMarks: 50, minimumMarks: 25, allowEarlySubmission: true
    }}),
    duration_minutes: 20,
    evaluation_mode: 'word',
    error_penalty: 0,
    max_errors: null,
    passing_wpm: 25,
    passing_accuracy: 0
  });
  db.state.result = {
    id: 55, student_id: 7, examination_profile_id: 3,
    examination_code: 'AHC_RO_ARO_EN', passage_id: 9, passage_number: 1,
    gross_wpm: 40, net_wpm: 35, accuracy: 90, total_errors: 4,
    qualification: 'Not Qualified', time_taken: null, source: 'exam',
    practice_session_id: 41, created_at: '2026-12-08 10:10:00'
  };
  const response = await authorizedRequest('/api/results/55/analysis', {}, db);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.result.historical_integrity, 'timing_unverified');
  assert.equal(body.result.reconstruction_available, false);
  assert.equal(body.analysis, null);
  assert.match(body.result.historical_integrity_reason, /invalid elapsed duration/);
});

test('server full-passage completion requires the final retype pass to be complete', async () => {
  const source = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(source, /fullPassageCompleted = isCompleteRetypePass\(analysis\);/);
  assert.doesNotMatch(source, /fullPassageCompleted = Boolean\(completedPassLengths\?\.length\)\s*\|\|/);
});

test('server rejects a claimed completed retype pass when its saved transcript segment is incomplete', async () => {
  const db = lifecycleDb();
  const response = await authorizedRequest('/api/practice/sessions/41', {
    method: 'PATCH',
    body: JSON.stringify({
      typedText: 'word0 word1',
      inputMetrics: {
        textInputEvents: 2,
        backspacePresses: 0,
        deletePresses: 0,
        enterPresses: 0,
        tabPresses: 0,
        retypePasses: 1,
        completedPassLengths: [10],
        displayMode: 'paper-to-screen'
      },
      status: 'completed'
    })
  }, db);
  assert.equal(response.status, 409);
  const body = await response.json();
  assert.match(body.error, /complete passage attempt/);
  assert.equal(db.state.session.status, 'active');
});

test('active attempt can complete from its immutable snapshot after its passage is deleted', async () => {
  const db = lifecycleDb();
  db.state.passageDeleted = true;
  const response = await authorizedRequest('/api/practice/sessions/41', {
    method: 'PATCH',
    body: JSON.stringify({ typedText, status: 'completed' })
  }, db);
  assert.equal(response.status, 200);
  assert.equal(db.state.session.status, 'completed');
  const lookup = db.state.statements.find(entry => entry.sql.includes('SELECT ps.id, ps.status, ps.attempt_mode, ps.typing_started_at'));
  assert.ok(lookup);
  assert.match(lookup.sql, /LEFT JOIN passages p/);
  assert.match(lookup.sql, /p\.id IS NULL/);
});

test('active attempts with malformed immutable rule snapshots cannot be completed', async () => {
  const db = lifecycleDb();
  db.state.session.attempt_rules_snapshot = '{malformed';
  const response = await authorizedRequest('/api/practice/sessions/41', {
    method: 'PATCH',
    body: JSON.stringify({ typedText, status: 'completed' })
  }, db);
  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.code, 'ATTEMPT_RULES_SNAPSHOT_INVALID');
  assert.equal(db.state.session.status, 'active');
  assert.equal(db.state.session.ended_at, undefined);
});

test('session endpoint rejects client-supplied score fields', async () => {
  const db = lifecycleDb();
  const response = await authorizedRequest('/api/practice/sessions/41', {
    method: 'PATCH',
    body: JSON.stringify({ grossWPM: 999, netWPM: 999, accuracy: 100, errors: 0, typedText, status: 'active' })
  }, db);
  assert.equal(response.status, 400);
  assert.equal(db.state.session.gross_wpm, undefined);
});

test('result endpoint rejects client-supplied metrics and requires a session reference', async () => {
  const db = lifecycleDb();
  const response = await authorizedRequest('/api/results', {
    method: 'POST',
    body: JSON.stringify({
      examinationProfileId: 3, examinationCode: 'DELHI_POLICE_HCM_EN', passageId: 9, passageNumber: 1,
      grossWPM: 999, netWPM: 999, accuracy: 100, errors: 0,
      qualification: 'Qualified', timeTaken: 600
    })
  }, db);
  assert.equal(response.status, 400);
  assert.equal(db.state.result, null);
});

test('completion eligibility uses the same D1 clock that is persisted for saved-result scoring', async () => {
  const db = lifecycleDb();
  db.state.serverNow = '2026-12-08 10:09:59';
  const originalNow = Date.now;
  Date.now = () => Date.parse('2026-12-08T10:10:02Z');
  let response;
  try {
    response = await authorizedRequest('/api/practice/sessions/41', {
      method: 'PATCH',
      body: JSON.stringify({ typedText, status: 'completed' })
    }, db);
  } finally {
    Date.now = originalNow;
  }

  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.reason, 'early-submission-blocked');
  assert.equal(body.remainingSeconds, 1);
  assert.equal(db.state.session.status, 'active');
  assert.equal(db.state.session.ended_at, undefined);
});


test('result history uses stable cursor pagination and remains scoped to the authenticated student', async () => {
  const db = lifecycleDb();
  db.state.historyRows = [
    { id: 103, student_id: 7, examination_profile_id: 3, created_at: '2026-12-10 10:00:00', examination_code: 'DELHI_POLICE_HCM_EN' },
    { id: 102, student_id: 7, examination_profile_id: 3, created_at: '2026-12-10 10:00:00', examination_code: 'DELHI_POLICE_HCM_EN' },
    { id: 101, student_id: 7, examination_profile_id: 3, created_at: '2026-12-09 10:00:00', examination_code: 'DELHI_POLICE_HCM_EN' }
  ];

  const first = await authorizedRequest('/api/results?limit=2&profileId=3', { method: 'GET' }, db);
  assert.equal(first.status, 200);
  const firstBody = await first.json();
  assert.deepEqual(firstBody.results.map(row => row.id), [103, 102]);
  assert.equal(firstBody.hasMore, true);
  assert.ok(firstBody.nextCursor);

  const second = await authorizedRequest('/api/results?limit=2&profileId=3&cursor=' + encodeURIComponent(firstBody.nextCursor), { method: 'GET' }, db);
  assert.equal(second.status, 200);
  const secondBody = await second.json();
  assert.deepEqual(secondBody.results.map(row => row.id), [101]);
  assert.equal(secondBody.hasMore, false);
  assert.equal(secondBody.nextCursor, null);

  const historyQuery = db.state.statements.filter(entry => entry.sql.includes('FROM results r')).at(-1);
  assert.ok(historyQuery);
  assert.match(historyQuery.sql, /r\.student_id = \?/);
  assert.match(historyQuery.sql, /r\.examination_profile_id = \?/);
  assert.match(historyQuery.sql, /r\.created_at DESC, r\.id DESC/);
  assert.match(historyQuery.sql, /ps\.attempt_mode AS attempt_mode/);
});

test('result history rejects malformed cursors', async () => {
  const db = lifecycleDb();
  const response = await authorizedRequest('/api/results?cursor=not-a-valid-cursor', { method: 'GET' }, db);
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /Invalid result-history cursor/);
});

test('practice-only saved reports preserve practice status in derived input metrics', async () => {
  const source = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(source, /practiceOnly: score\.practiceOnly === true/);
});

test('server accepts highlighted presentation for a screen-to-screen examination profile', async () => {
  const db = lifecycleDb();
  db.state.session.attempt_rules_snapshot = JSON.stringify({
    code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_EN',
    profile_configuration: JSON.stringify({ aiims_cre_config: { inputMode: 'screen-to-screen' } }),
    duration_minutes: 15,
    evaluation_mode: 'word',
    error_penalty: 50,
    max_errors: null,
    passing_wpm: 35,
    passing_accuracy: 0,
    input_mode: 'screen-to-screen'
  });
  const response = await authorizedRequest('/api/practice/sessions/41', {
    method: 'PATCH',
    body: JSON.stringify({
      inputMetrics: {
        textInputEvents: 10,
        backspacePresses: 0,
        deletePresses: 0,
        enterPresses: 0,
        tabPresses: 0,
        displayMode: 'highlighted'
      }
    })
  }, db);
  assert.equal(response.status, 200);
  assert.equal(JSON.parse(db.state.session.input_metrics).displayMode, 'highlighted');
});

test('server rejects highlighted presentation when an examination mandates paper-to-screen input', async () => {
  const db = lifecycleDb();
  const response = await authorizedRequest('/api/practice/sessions/41', {
    method: 'PATCH',
    body: JSON.stringify({
      inputMetrics: {
        textInputEvents: 10,
        backspacePresses: 0,
        deletePresses: 0,
        enterPresses: 0,
        tabPresses: 0,
        displayMode: 'highlighted'
      }
    })
  }, db);
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /interface is not permitted/);
});


test('short timed-practice attempts remain practice-only through completion, save, and report reconstruction', async () => {
  const db = lifecycleDb();
  db.state.session.attempt_mode = 'practice';
  db.state.session.typing_started_at = '2026-12-08 10:08:00';

  const completed = await authorizedRequest('/api/practice/sessions/41', {
    method: 'PATCH',
    body: JSON.stringify({ typedText, status: 'completed' })
  }, db);
  assert.equal(completed.status, 200, JSON.stringify(await completed.clone().json()));
  const completedBody = await completed.json();
  assert.equal(completedBody.score.practiceOnly, true);
  assert.equal(completedBody.score.qualified, false);
  assert.equal(completedBody.result.qualification, 'Practice Only');

  const saved = await authorizedRequest('/api/results', {
    method: 'POST',
    body: JSON.stringify({
      examinationProfileId: 3,
      examinationCode: 'DELHI_POLICE_HCM_EN',
      passageId: 9,
      passageNumber: 1,
      sessionId: 41
    })
  }, db);
  assert.equal(saved.status, 201, JSON.stringify(await saved.clone().json()));
  const savedBody = await saved.json();
  assert.equal(savedBody.result.source, 'practice');
  assert.equal(savedBody.result.qualification, 'Practice Only');

  // The historical result query intentionally need not select attempt_mode;
  // the persisted result source is sufficient to retain practice-only status.
  const report = await authorizedRequest('/api/results/55/analysis', {}, db);
  assert.equal(report.status, 200);
  const reportBody = await report.json();
  assert.equal(reportBody.result.qualification, 'Practice Only');
  assert.equal(reportBody.metrics.practiceOnly, true);
  assert.equal(reportBody.metrics.qualified, false);
  const analysisQuery = db.state.statements.find(entry => entry.sql.includes('ps.attempt_mode AS attempt_mode') && entry.sql.includes('WHERE r.id = ?'));
  assert.ok(analysisQuery);
});

test('student session and saved-result APIs do not disclose or mutate another student records', async () => {
  const db = lifecycleDb();
  db.state.result = {
    id: 55,
    student_id: 7,
    examination_profile_id: 3,
    examination_code: 'DELHI_POLICE_HCM_EN',
    passage_id: 9,
    passage_number: 1,
    gross_wpm: 40,
    net_wpm: 39,
    accuracy: 98,
    total_errors: 1,
    qualification: 'Qualified',
    time_taken: 600,
    source: 'exam',
    practice_session_id: 41
  };

  const start = await authorizedRequest('/api/practice/sessions/41/start', { method: 'POST' }, db, 8);
  assert.equal(start.status, 404);

  const update = await authorizedRequest('/api/practice/sessions/41', {
    method: 'PATCH',
    body: JSON.stringify({ typedText, status: 'completed' })
  }, db, 8);
  assert.equal(update.status, 404);

  const analysis = await authorizedRequest('/api/results/55/analysis', { method: 'GET' }, db, 8);
  assert.equal(analysis.status, 404);

  assert.equal(db.state.session.status, 'active');
  assert.equal(db.state.session.typed_text, undefined);
  assert.equal(db.state.result.student_id, 7);
  assert.equal(db.state.statements.some(entry =>
    entry.sql.includes('FROM practice_sessions WHERE id = ? AND student_id = ?') &&
    entry.values[1] === 8
  ), true);
  assert.equal(db.state.statements.some(entry =>
    entry.sql.includes('WHERE r.id = ? AND r.student_id = ?') &&
    entry.values[1] === 8
  ), true);
});

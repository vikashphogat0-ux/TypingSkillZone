import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/index.js';
import { signJWT } from '../src/middleware/auth.js';

const secret = 'test-secret-that-is-long-enough-for-hmac-256';
const referenceText = 'a'.repeat(500);
const typedText = 'b' + 'a'.repeat(499);

function lifecycleDb() {
  const state = {
    statements: [],
    session: {
      id: 41,
      student_id: 7,
      exam_profile_id: 3,
      passage_id: 9,
      passage_number: 1,
      status: 'active',
      attempt_mode: 'exam',
      typing_started_at: '2026-12-08 10:00:00',
      started_at: '2026-12-08 09:59:00'
    },
    result: null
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
          if (sql.includes('FROM user_sessions WHERE token_id = ?')) return { id: 99 };
          if (sql.includes('SELECT id, role, status FROM users WHERE id = ?')) {
            return { id: 7, role: 'USER', status: 'active' };
          }
          if (sql.includes('SELECT ps.id, ps.status, ps.attempt_mode, ps.typing_started_at, e.code, e.input_mode, e.profile_configuration, e.duration_minutes FROM practice_sessions ps')) {
            return { id: 41, status: state.session.status, attempt_mode: state.session.attempt_mode, typing_started_at: state.session.typing_started_at, code: 'TEST', input_mode: 'paper-to-screen', profile_configuration: '{}', duration_minutes: 10 };
          }
          if (sql.includes('SELECT sp.id, sp.exam_id, sp.plan, e.code FROM student_profiles')) {
            return { id: 3, exam_id: 5, plan: 'free', code: 'TEST' };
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
            if (!state.result || this.values[0] !== state.result.id || this.values[1] !== 7) return null;
            return {
              ...state.result,
              typed_text: state.session.typed_text,
              input_metrics: state.session.input_metrics,
              passage_title: 'Integration fixture',
              reference_text: referenceText,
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
            return state.result && this.values[0] === state.result.id && this.values[1] === 7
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
            const columns = [...sql.matchAll(/([a-z_]+) = \?/g)].map(match => match[1]);
            columns.forEach((column, index) => {
              state.session[column] = this.values[index];
            });
            if (sql.includes("status = 'completed'")) state.session.status = 'completed';
            state.session.ended_at = '2026-12-08 10:10:00';
            return { meta: { changes: 1 } };
          }
          if (sql.includes('INSERT INTO results')) {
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
          if (sql.includes('FROM results r') && state.result) {
            return {
              results: [{
                ...state.result,
                typed_text: state.session.typed_text,
                input_metrics: state.session.input_metrics,
                passage_title: 'Integration fixture',
                reference_text: referenceText,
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

async function authorizedRequest(path, init, db) {
  const token = await signJWT({
    userId: 7,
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

test('completed typing session persists its transcript and saved result report reproduces the score', async () => {
  const db = lifecycleDb();

  const completeSession = await authorizedRequest('/api/practice/sessions/41', {
    method: 'PATCH',
    body: JSON.stringify({
      grossWPM: 10,
      netWPM: 9,
      accuracy: 99.8,
      errors: 1,
      typedText,
      inputMetrics: {
        textInputEvents: 500,
        backspacePresses: 0,
        deletePresses: 0,
        enterPresses: 0,
        tabPresses: 0,
        displayMode: 'paper-to-screen',
        attemptMode: 'exam'
      },
      status: 'completed'
    })
  }, db);

  assert.equal(completeSession.status, 200);
  assert.equal(db.state.session.status, 'completed');
  assert.equal(db.state.session.typed_text, typedText);
  assert.equal(JSON.parse(db.state.session.input_metrics).attemptMode, 'exam');

  const saveResult = await authorizedRequest('/api/results', {
    method: 'POST',
    body: JSON.stringify({
      examinationProfileId: 3,
      examinationCode: 'TEST',
      passageId: 9,
      passageNumber: 1,
      grossWPM: 10,
      netWPM: 9,
      accuracy: 99.8,
      errors: 1,
      qualification: 'Qualified',
      timeTaken: 600,
      source: 'exam',
      sessionId: 41
    })
  }, db);

  assert.equal(saveResult.status, 201);
  const savedBody = await saveResult.json();
  assert.equal(savedBody.result.id, 55);
  assert.equal(db.state.result.practice_session_id, 41);
  assert.equal(db.state.result.total_errors, 1);
  assert.equal(db.state.result.qualification, 'Qualified');

  const history = await authorizedRequest('/api/results?limit=250', { method: 'GET' }, db);
  assert.equal(history.status, 200);
  const historyBody = await history.json();
  assert.equal(historyBody.results.length, 1);
  assert.equal(historyBody.results[0].id, 55);
  assert.equal(historyBody.results[0].typed_text_available, true);
  assert.equal(historyBody.results[0].typed_keystrokes, 500);
  assert.equal(historyBody.results[0].words_at_keystrokes, 100);
  assert.equal(historyBody.results[0].gross_wpm, 10);
  assert.equal(historyBody.results[0].net_wpm, 9);
  assert.equal(historyBody.results[0].total_errors, 1);
  assert.equal(historyBody.results[0].qualification, 'Qualified');
  assert.equal(historyBody.results[0].time_taken, 600);
  assert.equal(Object.hasOwn(historyBody.results[0], 'typed_text'), false);
  assert.equal(Object.hasOwn(historyBody.results[0], 'reference_text'), false);

  const report = await authorizedRequest('/api/results/55/analysis', { method: 'GET' }, db);
  assert.equal(report.status, 200);
  const reportBody = await report.json();

  assert.equal(reportBody.result.typed_text_available, true);
  assert.equal(reportBody.result.stored_gross_wpm, 10);
  assert.equal(reportBody.result.stored_net_wpm, 9);
  assert.equal(reportBody.result.gross_wpm, 10);
  assert.equal(reportBody.result.net_wpm, 9);
  assert.equal(reportBody.result.accuracy, 99.8);
  assert.equal(reportBody.result.total_errors, 1);
  assert.equal(reportBody.metrics.elapsed, 600);
  assert.equal(reportBody.metrics.qualified, true);
  assert.equal(reportBody.analysis.summary.fullMistakes, 0);
  assert.equal(reportBody.analysis.summary.halfMistakes, 1);
  assert.equal(reportBody.typedText, typedText);
  assert.equal(reportBody.inputMetrics.attemptMode, 'exam');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/index.js';
import { signJWT } from '../src/middleware/auth.js';

const secret = 'test-secret-that-is-long-enough-for-hmac-256';

const genericExam = { id: 2, language: 'English', keyboard: 'English (US)', name: 'General Typing Practice', code: 'GENERIC' };

function passageDb(options = {}) {
  const state = { statements: [], inserts: [], numberConflicts: new Set(), user: options.user || { id: 7, role: 'ADMIN', status: 'active' } };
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
          if (sql.includes('FROM roles r JOIN role_permissions')) {
            if (options.permission === null || state.user.role !== 'ADMIN' || (this.values[1] === 'roles.write' && !options.allowRoleWrite) || this.values[1] === 'audit.read') return null;
            return { code: this.values[1] };
          }
          if (sql.includes('FROM user_sessions WHERE token_id = ?')) return { id: 99 };
          if (sql.includes('SELECT id, role, status FROM users WHERE id = ?')) return state.user;
          if (sql.includes('SELECT sp.id, sp.exam_id, sp.plan, e.code AS exam_code')) return options.sessionProfile ?? { id: 5, exam_id: 2, plan: 'free', exam_code: 'UP_POLICE_COMPUTER_OPERATOR_EN', exam_name: 'UP Police Computer Operator', exam_language: 'English', input_mode: 'paper-to-screen', profile_configuration: '{}', duration_minutes: 15, evaluation_mode: 'word', error_penalty: 1, max_errors: null, passing_wpm: 30, passing_accuracy: 90 };
          if (sql.includes('SELECT id, passage_number, content, language, format, formatter_config FROM passages WHERE id = ?')) return Object.hasOwn(options, 'passage') ? options.passage : (options.sessionPassage ?? { id: 10, passage_number: 1, content: 'This passage contains enough text for a meaningful typing practice test.', language: 'English', format: 'continuous', formatter_config: '{}' });

          if (sql.includes('SELECT * FROM passage_source_versions WHERE id = ? AND passage_id = ?')) return options.sourceVersion ?? { id: 4, version_number: 1, source_content: 'Restored source text', source_filename: 'old.docx', source_mime_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', source_sha256: 'old-hash', source_format: 'docx' };
          if (sql.includes('SELECT id, language, name, code, profile_configuration FROM examinations') || sql.includes('SELECT id, language, name, code FROM examinations') || sql.includes('SELECT id, language FROM examinations') || sql.includes('SELECT id, language, keyboard, code, profile_configuration FROM examinations') || sql.includes('SELECT id, language, keyboard FROM examinations')) return options.exam ?? { id: 2, language: 'English', keyboard: 'English (US)', name: 'UP Police Computer Operator', code: 'UP_POLICE_COMPUTER_OPERATOR_EN' };
          if (sql.includes('SELECT id FROM examinations WHERE id = ?')) return { id: this.values[0] };
          if (sql.includes('SELECT id FROM institutes WHERE id = ?')) return { id: this.values[0] };
          if (sql.includes('SELECT MAX(passage_number) AS last_number')) return options.lastNumber ?? { last_number: 0 };
          if (sql.includes('SELECT id FROM passages WHERE id = ?')) return options.passageExists === false ? null : { id: 10 };
          if (sql.includes('SELECT (SELECT COUNT(*) FROM results WHERE passage_id = ?)')) return options.refs ?? { results: 0, sessions: 0 };
          if (sql.includes('SELECT id FROM passages WHERE exam_id = ? AND passage_number = ? LIMIT 1')) {
            return (options.occupiedNumbers || []).includes(this.values[1]) ? { id: 900 + this.values[1] } : null;
          }
          if (sql.includes('SELECT p.*, e.code AS exam_code')) return options.createdPassage ?? { id: 10, exam_id: 2, passage_number: 1, title: 'Imported passage' };
          if (sql.includes('SELECT id FROM passage_assignments WHERE passage_id = ?')) return options.hasAssignment ? { id: 1 } : null;
          if (sql.includes('SELECT pa.id FROM passage_assignments pa')) return options.assignmentMatch ? { id: 1 } : null;
          if (sql.includes('SELECT p.id, p.exam_id, p.passage_number, p.title, p.content')) return options.passageDetail ?? {
            id: 10, exam_id: 2, passage_number: 1, title: 'A saved passage', content: 'This passage contains enough text for a meaningful typing practice test.',
            language: 'English', format: 'continuous', difficulty: 'standard', word_count: 12, status: 'published',
            profile_id: 5, profile_plan: 'free'
          };
          if (sql.includes('SELECT id, exam_id, plan FROM student_profiles')) return Object.hasOwn(options, 'profile') ? options.profile : { id: 5, exam_id: 2, plan: 'free' };
          if (sql.includes('SELECT id FROM student_profiles WHERE user_id = ? AND exam_id = ?')) return options.existingProfile ?? null;
          if (sql.includes('SELECT id, exam_id FROM student_profiles')) return Object.hasOwn(options, 'profile') ? options.profile : { id: 5, exam_id: 2 };
          if (sql.includes('SELECT id, passage_number FROM passages WHERE id = ? AND exam_id = ?')) return Object.hasOwn(options, 'passage') ? options.passage : { id: 10, passage_number: 1 };
          if (sql.includes('SELECT sp.id AS profile_id')) return Object.hasOwn(options, 'profile') ? options.profile : { profile_id: 5, exam_id: 2 };
          if (sql.includes('SELECT p.*, e.language AS exam_language')) return options.currentPassage ?? { id: 10, language: 'English', exam_language: 'English' };
          if (sql.includes('SELECT * FROM passages WHERE id = ?')) return options.savedPassage ?? { id: 10, passage_number: 1, title: 'A saved passage' };
          if (sql.includes('SELECT (SELECT COUNT(*) FROM users)')) return options.counts ?? { users: 3, active_users: 2, pending_users: 1, examinations: 5, active_examinations: 5, institutes: 0, passages: 4, published_passages: 2, results: 8 };
          return null;
        },
        async run() {
          if (sql.includes('INSERT INTO passages') && (options.uniqueCollisionNumbers || []).includes(this.values[1]) && !state.numberConflicts.has(this.values[1])) {
            state.numberConflicts.add(this.values[1]);
            throw new Error('UNIQUE constraint failed: passages.exam_id, passages.passage_number');
          }
          if (sql.includes('INSERT INTO passages') && (options.failPassageNumbers || []).includes(this.values[1])) {
            throw new Error('Simulated passage insert failure');
          }
          if (sql.startsWith('UPDATE passages SET status =')) return { meta: { changes: options.bulkChanges ?? 1 } };
          if (sql.startsWith('DELETE FROM passages WHERE id = ? AND NOT EXISTS')) return { meta: { changes: options.deleteChanges ?? 1 } };
          if (sql.includes('INSERT INTO practice_sessions')) {
            state.inserts.push({ sql, values: this.values });
            return { meta: { changes: options.sessionInsertChanges ?? 1, last_row_id: 10 } };
          }
          if (sql.includes('INSERT INTO institute_memberships')) state.inserts.push({ sql, values: this.values });
          if (sql.includes('INSERT INTO passages') || sql.includes('passage_source_versions')) state.inserts.push({ sql, values: this.values });
          return { meta: { changes: 1, last_row_id: 10 } };
        },
        async all() {
          if (sql.includes('SELECT p.id, p.content, p.format, p.formatter_config') && sql.includes('FROM passages p JOIN examinations e')) return { results: options.bulkPassages || [] };
          if (sql.includes('SELECT id FROM users WHERE id IN')) return { results: this.values.map(id => ({ id })) };
          if (sql.includes('GROUP BY role')) return { results: [{ role: 'ADMIN', user_count: 1 }, { role: 'USER', user_count: 2 }] };
          return { results: [] };
        }
      };
      return statement;
    },
    async batch(statements) {
      const results = [];
      for (const statement of statements) {
        const sql = state.statements[state.statements.length - statements.length + results.length]?.sql || '';
        if (sql.includes('INTO passage_source_versions')) {
          const isRestore = sql.includes('SELECT id, ?, COALESCE(source_content, content)');
          const passageId = isRestore ? statement.values[3] : statement.values[3];
          const expectedVersion = isRestore ? statement.values[4] : statement.values[4];
          const current = options.savedPassage ?? { id: 10, source_version: 2, source_content: 'Current source text', source_filename: 'current.pdf', source_mime_type: 'application/pdf', source_sha256: 'current-hash', source_format: 'pdf' };
          if (Number(current.source_version || 1) !== Number(expectedVersion)) { results.push({ meta: { changes: 0 } }); continue; }
          state.inserts.push({ sql: "INSERT INTO passage_source_versions (batch)", values: statement.values });
          results.push({ meta: { changes: options.batchInsertChanges ?? 1 } });
        } else {
          const expectedVersion = statement.values[statement.values.length - 1];
          const current = options.savedPassage ?? { id: 10, source_version: 2 };
          const changes = Number(current.source_version || 1) === Number(expectedVersion) ? (options.batchUpdateChanges ?? 1) : 0;
          state.statements.push({ sql: sql.includes('source_version') ? "UPDATE passages SET source_content = (batch)" : sql, values: statement.values });
          results.push({ meta: { changes } });
        }
      }
      return results;
    }
  };
}

async function request(path, options = {}, db = passageDb(), userId = 7) {
  if ((path.startsWith('/api/student/') || path.startsWith('/api/practice/') || path.startsWith('/api/user/') || path.startsWith('/api/results')) && db.state.user.role === 'ADMIN') db.state.user.role = 'USER';
  const token = await signJWT({ userId, jti: 'passage-test-session-012345678901234567890123' }, secret);
  return app.request(path, {
    ...options,
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  }, {
    DB: db,
    JWT_SECRET: secret,
    FRONTEND_URL: 'https://typingskillzone.in'
  });
}

test('student profile creation rejects a language or keyboard that differs from the exam', async () => {
  const db = passageDb({ exam: { id: 2, language: 'English', keyboard: 'English (US)', name: 'SSC CHSL 2026', code: 'SSC_CHSL_2026_LDC_JSA_EN', status: 'active' } });
  const response = await request('/api/student/profiles', {
    method: 'POST',
    body: JSON.stringify({ examId: 2, language: 'Hindi', keyboard: 'Remington', priority: 2 })
  }, db);
  assert.equal(response.status, 400);
  assert.equal(db.state.inserts.length, 0);
});

test('student profile API accepts Delhi Police HCM and CAPF SSB Hindi layout choices', async () => {
  const delhiDb=passageDb({exam:{id:2,language:'Hindi',keyboard:'Mangal Inscript',name:'Delhi Police HCM Hindi',code:'DELHI_POLICE_HCM_HI',status:'active'}});
  const delhi=await request('/api/student/profiles',{method:'POST',body:JSON.stringify({examId:2,language:'Hindi',keyboard:'Remington GAIL',priority:1})},delhiDb);
  assert.equal(delhi.status,201);

  const capfDb=passageDb({exam:{id:2,language:'Hindi',keyboard:'Mangal InScript',name:'CAPF SSB HCM Hindi',code:'CAPF_DIRECT_2024_SSB_HCM_HI',status:'active'}});
  const capf=await request('/api/student/profiles',{method:'POST',body:JSON.stringify({examId:2,language:'Hindi',keyboard:'Mangal InScript',priority:1})},capfDb);
  assert.equal(capf.status,201);
});

test('branch-permitted Kruti Dev requires explicit permission only for flagged profile options', async () => {
  const exam={id:2,language:'Hindi',keyboard:'Mangal Inscript',name:'AIIMS CRE Hindi',code:'AIIMS_CRE_LDC_UDC_JAA_SAA_HI',status:'active',profile_configuration:JSON.stringify({aiims_cre_config:{branchPermittedKeyboardOptions:['Kruti Dev 010 (branch-permitted only)']}})};
  const denied=await request('/api/student/profiles',{method:'POST',body:JSON.stringify({examId:2,language:'Hindi',keyboard:'Kruti Dev 010',priority:1})},passageDb({exam}));
  assert.equal(denied.status,400);
  const allowed=await request('/api/student/profiles',{method:'POST',body:JSON.stringify({examId:2,language:'Hindi',keyboard:'Kruti Dev 010',krutiDevBranchPermitted:true,priority:1})},passageDb({exam}));
  assert.equal(allowed.status,201);
});

test('student cannot create a duplicate active exam profile', async () => {
  const db = passageDb({ existingProfile: { id: 12 }, exam: { id: 2, language: 'English', keyboard: 'English (US)', name: 'SSC CHSL 2026', code: 'SSC_CHSL_2026_LDC_JSA_EN', status: 'active' } });
  const response = await request('/api/student/profiles', {
    method: 'POST',
    body: JSON.stringify({ examId: 2, language: 'English', keyboard: 'English (US)', priority: 2 })
  }, db);
  assert.equal(response.status, 409);
  assert.equal(db.state.inserts.length, 0);
});

test('admin passage creation stores a word count and default publication fields', async () => {
  const db = passageDb({ exam: genericExam });
  const response = await request('/api/admin/passages', {
    method: 'POST',
    body: JSON.stringify({
      examId: 2,
      passageNumber: 1,
      title: 'A saved passage',
      content: 'This passage contains six words for a meaningful practice session.',
      language: 'English',
      format: 'continuous',
      difficulty: 'standard',
      status: 'published',
      displayOrder: 0
    })
  }, db);
  assert.equal(response.status, 201);
  const insert = db.state.inserts.find(entry => entry.sql.includes('INSERT INTO passages'));
  assert.ok(insert);
  assert.equal(insert.values[7], 10);
  assert.equal(insert.values[8], 'published');
});

test('admin passage creation rejects an examination language mismatch', async () => {
  const db = passageDb();
  const response = await request('/api/admin/passages', {
    method: 'POST',
    body: JSON.stringify({
      examId: 2,
      passageNumber: 1,
      title: 'Hindi passage',
      content: 'This sample text is long enough to satisfy the minimum content length.',
      language: 'Hindi',
      format: 'continuous',
      difficulty: 'standard',
      status: 'draft',
      displayOrder: 0
    })
  }, db);
  assert.equal(response.status, 400);
  assert.equal(db.state.inserts.length, 0);
});

test('practice session creation rejects a passage that is not published for the selected exam', async () => {
  const db = passageDb({ passage: null });
  const response = await request('/api/practice/sessions', {
    method: 'POST',
    body: JSON.stringify({ passageId: 99, passageNumber: 1, examProfileId: 5 })
  }, db);
  assert.equal(response.status, 404);
  assert.equal(db.state.inserts.length, 0);
});

test('practice session insertion rechecks that its passage remains published', async () => {
  const db = passageDb({ sessionInsertChanges: 0 });
  const response = await request('/api/practice/sessions', {
    method: 'POST',
    body: JSON.stringify({ passageId: 10, passageNumber: 1, examProfileId: 5 })
  }, db);
  assert.equal(response.status, 404);
  const insert = db.state.inserts.find(entry => entry.sql.includes('INSERT INTO practice_sessions'));
  assert.ok(insert);
  assert.match(insert.sql, /SELECT .*p\.content, p\.language, \? FROM passages p WHERE .*p\.status = 'published'/);
  const snapshot = JSON.parse(insert.values[3]);
  assert.equal(snapshot.code, 'UP_POLICE_COMPUTER_OPERATOR_EN');
  assert.equal(snapshot.duration_minutes, 15);
});

test('passage deletion archives rather than removes a passage with historical attempts', async () => {
  const db = passageDb({ deleteChanges: 0, refs: { results: 1, sessions: 0 } });
  const response = await request('/api/admin/passages/10', {
    method: 'DELETE',
    body: JSON.stringify({ confirm: true, reason: 'Retain history' })
  }, db);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).archived, true);
  assert.ok(db.state.statements.some(entry => entry.sql.startsWith('DELETE FROM passages WHERE id = ? AND NOT EXISTS')));
});

test('passage deletion removes a passage only when no attempts reference it', async () => {
  const db = passageDb({ deleteChanges: 1 });
  const response = await request('/api/admin/passages/10', {
    method: 'DELETE',
    body: JSON.stringify({ confirm: true })
  }, db);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).deleted, true);
});

test('student passage listing requires an owned active examination profile', async () => {
  const db = passageDb({ profile: null });
  const response = await request('/api/practice/passages?profileId=55', { method: 'GET' }, db);
  assert.equal(response.status, 404);
});

test('non-admin accounts cannot read the admin dashboard', async () => {
  const db = passageDb({ user: { id: 7, role: 'USER', status: 'active' } });
  const response = await request('/api/admin/dashboard', { method: 'GET' }, db);
  assert.equal(response.status, 403);
});

test('admin dashboard returns database counts and role totals', async () => {
  const db = passageDb();
  const response = await request('/api/admin/dashboard', { method: 'GET' }, db);
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.counts.users, 3);
  assert.equal(payload.counts.published_passages, 2);
  assert.deepEqual(payload.roles, [{ role: 'ADMIN', user_count: 1 }, { role: 'USER', user_count: 2 }]);
});

test('standard Admin cannot grant roles to another account', async () => {
  const db = passageDb();
  const response = await request('/api/admin/users/42/role', {
    method: 'PATCH',
    body: JSON.stringify({ role: 'ADMIN' })
  }, db);
  assert.equal(response.status, 403);
  assert.equal(db.state.inserts.length, 0);
});

test('account cannot change its own role even when requesting Super Admin', async () => {
  const db = passageDb({ user: { id: 7, role: 'SUPER_ADMIN', status: 'active' } });
  const response = await request('/api/admin/users/7/role', {
    method: 'PATCH',
    body: JSON.stringify({ role: 'SUPER_ADMIN' })
  }, db);
  assert.equal(response.status, 400);
});

test('standard Admin cannot read the restricted audit feed', async () => {
  const db = passageDb();
  const response = await request('/api/admin/audit-logs', { method: 'GET' }, db);
  assert.equal(response.status, 403);
});

test('Admin with an accidental roles.write grant still cannot promote another user', async () => {
  const db = passageDb({ allowRoleWrite: true });
  const response = await request('/api/admin/users/42/role', {
    method: 'PATCH',
    body: JSON.stringify({ role: 'SUPER_ADMIN' })
  }, db);
  assert.equal(response.status, 403);
});


test('bulk passage import stores immutable source text separately from formatted examination text', async () => {
  const db = passageDb({ exam: genericExam });
  const original = 'Original source has its own paragraph boundary.\n\nSecond source paragraph stays unchanged.';
  const formatted = 'Original source has its own paragraph boundary. Second source paragraph stays unchanged.';
  const response = await request('/api/admin/passages/import', {
    method: 'POST',
    body: JSON.stringify({
      examId: 2,
      language: 'English',
      format: 'continuous',
      files: [{
        title: 'Imported source passage',
        originalContent: original,
        content: formatted,
        sourceFilename: 'source.docx',
        sourceMimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        sourceFormat: 'docx',
        format: 'continuous'
      }]
    })
  }, db);
  assert.equal(response.status, 201);
  const payload = await response.json();
  assert.equal(payload.imported, 1);
  const insert = db.state.inserts.find(entry => entry.sql.includes('INSERT INTO passages'));
  assert.ok(insert);
  assert.equal(insert.values[3], formatted);
  assert.equal(insert.values[11], original);
  assert.equal(insert.values[8], 'draft');
  assert.equal(insert.values[12], 'source.docx');
});

test('source text cannot be replaced without explicit approval and a reason', async () => {
  const db = passageDb({
    currentPassage: {
      id: 10, language: 'English', exam_language: 'English',
      content: 'Existing examination text is retained while a source snapshot is stored.',
      source_content: 'Existing original source with more than forty characters.',
      source_version: 1, source_filename: 'original.txt'
    }
  });
  const response = await request('/api/admin/passages/10', {
    method: 'PATCH',
    body: JSON.stringify({ originalContent: 'A new original source passage with enough characters to be valid.' })
  }, db);
  assert.equal(response.status, 400);
  assert.equal(db.state.inserts.some(entry => entry.sql.includes('passage_source_versions')), false);
});

test('approved source replacement snapshots the previous original before updating it', async () => {
  const oldSource = 'Existing original source with more than forty characters.';
  const newSource = 'Corrected original source with enough content to be a valid passage.';
  const db = passageDb({
    currentPassage: {
      id: 10, language: 'English', exam_language: 'English',
      content: 'Existing examination text is retained while a source snapshot is stored.',
      source_content: oldSource,
      source_version: 1, source_filename: 'original.txt',
      source_mime_type: 'text/plain', source_sha256: null, source_format: 'txt'
    },
    savedPassage: { id: 10, source_version: 1 }
  });
  const response = await request('/api/admin/passages/10', {
    method: 'PATCH',
    body: JSON.stringify({
      originalContent: newSource,
      replaceSource: true,
      sourceChangeReason: 'Correct a transcription error in the imported document.'
    })
  }, db);
  assert.equal(response.status, 200);
  const snapshot = db.state.inserts.find(entry => entry.sql.includes('passage_source_versions'));
  assert.ok(snapshot);
  assert.equal(snapshot.values[0], 1);
  assert.equal(snapshot.values[1], 'Correct a transcription error in the imported document.');
  assert.ok(db.state.statements.some(entry => entry.sql.includes('UPDATE passages SET source_content = (batch)')));
});

test('source replacement rejects a stale concurrent update without changing the passage', async () => {
  const db = passageDb({
    currentPassage: {
      id: 10, language: 'English', exam_language: 'English',
      content: 'Existing examination text is retained while a source snapshot is stored.',
      source_content: 'Existing original source with more than forty characters.',
      source_version: 1, source_filename: 'original.txt', source_format: 'txt'
    },
    savedPassage: { id: 10, source_version: 2 },
    batchUpdateChanges: 0
  });
  const response = await request('/api/admin/passages/10', {
    method: 'PATCH',
    body: JSON.stringify({
      originalContent: 'Corrected original source with enough content to be a valid passage.',
      replaceSource: true,
      sourceChangeReason: 'Correct a transcription error in the imported document.'
    })
  }, db);
  assert.equal(response.status, 409);
});

test('direct passage access exposes published passages despite legacy assignment targets', async () => {
  const db = passageDb({ hasAssignment: true, assignmentMatch: false });
  const response = await request('/api/practice/passages/10?profileId=5', { method: 'GET' }, db);
  assert.equal(response.status, 200);
});

test('direct passage access allows a student matching an active assignment', async () => {
  const db = passageDb({ hasAssignment: true, assignmentMatch: true });
  const response = await request('/api/practice/passages/10?profileId=5', { method: 'GET' }, db);
  assert.equal(response.status, 200);
});

test('bulk passage import skips already occupied passage numbers', async () => {
  const db = passageDb({ exam: genericExam, occupiedNumbers: [1] });
  const response = await request('/api/admin/passages/import', {
    method: 'POST',
    body: JSON.stringify({
      examId: 2,
      language: 'English',
      passageNumber: 1,
      files: [{
        title: 'Number collision test',
        originalContent: 'Original passage content with sufficient words and more than forty characters.',
        content: 'Formatted passage content with sufficient words and more than forty characters.',
        sourceFilename: 'collision.txt',
        sourceFormat: 'txt',
        format: 'continuous'
      }]
    })
  }, db);
  assert.equal(response.status, 201);
  const insert = db.state.inserts.find(entry => entry.sql.includes('INSERT INTO passages'));
  assert.equal(insert.values[1], 2);
});

test('passage archive status can be updated and restored through the passage API', async () => {
  const db = passageDb({
    currentPassage: {
      id: 10, language: 'English', exam_language: 'English',
      content: 'The existing passage content is long enough for an edit operation.',
      source_content: 'The original passage source is retained as a separate snapshot.'
    }
  });
  const archived = await request('/api/admin/passages/10', {
    method: 'PATCH', body: JSON.stringify({ status: 'archived' })
  }, db);
  assert.equal(archived.status, 200);
  const archiveUpdate = db.state.statements.find(entry => entry.sql.includes("status = ?"));
  assert.ok(archiveUpdate);
  assert.equal(archiveUpdate.values[0], 'archived');

  const restored = await request('/api/admin/passages/10', {
    method: 'PATCH', body: JSON.stringify({ status: 'draft' })
  }, db);
  assert.equal(restored.status, 200);
});

test('institute membership uses a targetless conflict handler for nullable batch names', async () => {
  const db = passageDb();
  const response = await request('/api/admin/passages/memberships?instituteId=15', {
    method: 'POST',
    body: JSON.stringify({ userIds: [8] })
  }, db);
  assert.equal(response.status, 200);
  const upsert = db.state.inserts.find(entry => entry.sql.includes('INSERT INTO institute_memberships'));
  assert.ok(upsert);
  assert.match(upsert.sql, /ON CONFLICT DO UPDATE/);
  assert.equal(upsert.values[2], null);
});

test('partial multi-file import reports file indexes even when source filenames repeat', async () => {
  const db = passageDb({ exam: genericExam, failPassageNumbers: [2] });
  const content = 'This passage includes enough text to satisfy the validation length requirement.';
  const response = await request('/api/admin/passages/import', {
    method: 'POST',
    body: JSON.stringify({
      examId: 2,
      language: 'English',
      passageNumber: 1,
      files: [
        { title: 'First source', originalContent: content, content, sourceFilename: 'same.txt', sourceFormat: 'txt' },
        { title: 'Second source', originalContent: content, content, sourceFilename: 'same.txt', sourceFormat: 'txt' }
      ]
    })
  }, db);
  assert.equal(response.status, 207);
  const payload = await response.json();
  assert.equal(payload.imported, 1);
  assert.equal(payload.passages.length, 1);
  assert.equal(payload.rejected.length, 1);
  assert.equal(payload.rejected[0].index, 1);
  assert.equal(payload.rejected[0].filename, 'same.txt');
});


test('automatic import titles are generated from the selected exam and allocated passage number', async () => {
  const db = passageDb({ exam: { id: 2, language: 'English', name: 'Delhi Police HCM', code: 'DP_HCM' } });
  const content = 'A complete passage body with more than forty characters is retained for typing practice.';
  const response = await request('/api/admin/passages/import', {
    method: 'POST',
    body: JSON.stringify({
      examId: 2,
      language: 'English',
      files: [{
        titleMode: 'auto',
        originalContent: content,
        content,
        sourceFilename: 'source.txt',
        sourceFormat: 'txt'
      }]
    })
  }, db);
  assert.equal(response.status, 201);
  const insert = db.state.inserts.find(entry => entry.sql.includes('INSERT INTO passages'));
  assert.equal(insert.values[1], 1);
  assert.equal(insert.values[2], 'Delhi Police HCM - Passage 01');
});

test('manual source headings cannot replace the canonical examination and passage title', async () => {
  const db = passageDb({ exam: { id: 2, language: 'English', name: 'AIIMS CRE - LDC / UDC / JAA / SAA (English)', code: 'AIIMS_CRE_LDC' } });
  const content = 'A complete passage body with more than forty characters is retained for typing practice.';
  const response = await request('/api/admin/passages/import', {
    method: 'POST',
    body: JSON.stringify({ examId: 2, language: 'English', files: [{ title: 'Passage 2', titleMode: 'manual', originalContent: content, content, sourceFilename: 'passage-2.txt', sourceFormat: 'txt' }] })
  }, db);
  assert.equal(response.status, 201);
  const insert = db.state.inserts.find(entry => entry.sql.includes('INSERT INTO passages'));
  assert.equal(insert.values[2], 'AIIMS CRE - LDC / UDC / JAA / SAA (English) - Passage 01');
});

test('passage import retries a unique-number collision that occurs during the insert', async () => {
  const db = passageDb({ uniqueCollisionNumbers: [1], exam: { id: 2, language: 'English', name: 'SSC CGL', code: 'SSC_CGL' } });
  const content = 'A complete passage body with more than forty characters is retained for typing practice.';
  const response = await request('/api/admin/passages/import', {
    method: 'POST',
    body: JSON.stringify({
      examId: 2,
      language: 'English',
      files: [{
        titleMode: 'auto',
        originalContent: content,
        content,
        sourceFilename: 'race.txt',
        sourceFormat: 'txt'
      }]
    })
  }, db);
  assert.equal(response.status, 201);
  const insert = db.state.inserts.find(entry => entry.sql.includes('INSERT INTO passages'));
  assert.equal(insert.values[1], 2);
  assert.equal(insert.values[2], 'SSC CGL - Passage 02');
});


test('admin next-number lookup starts a new examination profile at one', async () => {
  const db = passageDb({ lastNumber: { last_number: null } });
  const response = await request('/api/admin/passages/next-number?examId=2', { method: 'GET' }, db);
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.nextNumber, 1);
});

test('admin next-number lookup advances from the maximum saved passage number', async () => {
  const db = passageDb({ lastNumber: { last_number: 8 } });
  const response = await request('/api/admin/passages/next-number?examId=2', { method: 'GET' }, db);
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.nextNumber, 9);
});
test('admin passage creation rejects scheduled status without a future publication time', async () => {
  const db = passageDb({ exam: genericExam });
  const response = await request('/api/admin/passages', {
    method: 'POST',
    body: JSON.stringify({
      examId: 2, passageNumber: 1, title: 'Scheduled passage',
      content: 'This passage contains enough text for a meaningful typing practice session.',
      language: 'English', format: 'continuous', difficulty: 'standard', status: 'scheduled'
    })
  }, db);
  assert.equal(response.status, 400);
  assert.equal(db.state.inserts.some(entry => entry.sql.includes('INSERT INTO passages')), false);
});

test('admin passage update rejects scheduled status without a future publication time', async () => {
  const db = passageDb({ currentPassage: {
    id: 10, language: 'English', exam_language: 'English',
    content: 'This existing passage contains enough text for a meaningful typing practice session.',
    format: 'continuous', status: 'draft'
  } });
  const response = await request('/api/admin/passages/10', {
    method: 'PATCH', body: JSON.stringify({ status: 'scheduled' })
  }, db);
  assert.equal(response.status, 400);
  assert.equal(db.state.statements.some(entry => entry.sql.startsWith('UPDATE passages SET')), false);
});

test('admin passage update accepts a future schedule and stores its UTC timestamp', async () => {
  const db = passageDb({ currentPassage: {
    id: 10, language: 'English', exam_language: 'English',
    content: 'This existing passage contains enough text for a meaningful typing practice session.',
    format: 'continuous', status: 'draft'
  } });
  const scheduledAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const response = await request('/api/admin/passages/10', {
    method: 'PATCH', body: JSON.stringify({ scheduledAt })
  }, db);
  assert.equal(response.status, 200);
  const update = db.state.statements.find(entry => entry.sql.startsWith('UPDATE passages SET'));
  assert.ok(update);
  assert.match(update.sql, /scheduled_at = \?/);
  assert.match(update.sql, /status = 'scheduled'/);
  assert.ok(update.values.includes(scheduledAt.slice(0, 19).replace('T', ' ')));
});

test('admin passage update rejects a past publication timestamp', async () => {
  const db = passageDb({ currentPassage: {
    id: 10, language: 'English', exam_language: 'English',
    content: 'This existing passage contains enough text for a meaningful typing practice session.',
    format: 'continuous', status: 'draft'
  } });
  const response = await request('/api/admin/passages/10', {
    method: 'PATCH', body: JSON.stringify({ scheduledAt: new Date(Date.now() - 60 * 1000).toISOString() })
  }, db);
  assert.equal(response.status, 400);
  assert.equal(db.state.statements.some(entry => entry.sql.startsWith('UPDATE passages SET')), false);
});


test('bulk passage status rejects missing passage IDs without changing any records', async () => {
  const db = passageDb({ bulkPassages: [{ id: 10, content: 'A sufficiently long passage for the bulk status regression test.', format: 'continuous' }] });
  const response = await request('/api/admin/passages/bulk-status', {
    method: 'POST',
    body: JSON.stringify({ passageIds: [10, 11], status: 'archived' })
  }, db);
  assert.equal(response.status, 404);
  const payload = await response.json();
  assert.deepEqual(payload.missing, [11]);
  assert.equal(db.state.statements.some(item => item.sql.startsWith('UPDATE passages SET status =')), false);
});

test('bulk passage status rejects duplicate passage IDs', async () => {
  const db = passageDb();
  const response = await request('/api/admin/passages/bulk-status', {
    method: 'POST',
    body: JSON.stringify({ passageIds: [10, 10], status: 'archived' })
  }, db);
  assert.equal(response.status, 400);
  assert.equal(db.state.statements.some(item => item.sql.startsWith('UPDATE passages SET status =')), false);
});

test('bulk passage status updates all validated passages in one database update', async () => {
  const db = passageDb({ bulkChanges: 2, bulkPassages: [
    { id: 10, content: 'A sufficiently long passage for the bulk status regression test.', format: 'continuous' },
    { id: 11, content: 'Another sufficiently long passage for the bulk status regression test.', format: 'continuous' }
  ] });
  const response = await request('/api/admin/passages/bulk-status', {
    method: 'POST',
    body: JSON.stringify({ passageIds: [10, 11], status: 'archived' })
  }, db);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, updated: 2 });
  assert.equal(db.state.statements.filter(item => item.sql.startsWith('UPDATE passages SET status =')).length, 1);
});


test('source restoration restores the historical source format and snapshots the current format', async () => {
  const db = passageDb({
    sourceVersion: {
      id: 4, version_number: 1, source_content: 'Restored source text',
      source_filename: 'old.docx', source_mime_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      source_sha256: 'old-hash', source_format: 'docx'
    },
    savedPassage: {
      id: 10, content: 'Current formatted passage text', source_content: 'Current source text',
      source_filename: 'current.pdf', source_mime_type: 'application/pdf', source_sha256: 'current-hash',
      source_format: 'pdf', source_version: 2
    }
  });
  const response = await request('/api/admin/passages/10/restore-source/4', { method: 'POST' }, db);
  assert.equal(response.status, 200);
  const snapshot = db.state.inserts.find(entry => entry.sql.includes('INTO passage_source_versions'));
  assert.ok(snapshot);
  assert.equal(snapshot.values[0], 2);
  const restore = db.state.statements.find(entry => entry.sql.includes('UPDATE passages SET source_content = (batch)'));
  assert.ok(restore);
  assert.equal(restore.values[0], 'Restored source text');
  assert.equal(restore.values[4], 'docx');
  assert.equal(restore.values[5], 3);
});

test('source restoration rejects a stale concurrent update without applying the restore', async () => {
  const db = passageDb({
    sourceVersion: { id: 4, version_number: 1, source_content: 'Old source', source_filename: 'old.txt', source_format: 'txt' },
    savedPassage: { id: 10, source_version: 3, source_content: 'Newer source', source_filename: 'new.txt', source_format: 'txt' },
    batchInsertChanges: 0,
    batchUpdateChanges: 0
  });
  const response = await request('/api/admin/passages/10/restore-source/4', { method: 'POST' }, db);
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error, 'The passage source changed during restoration. Reload the source history and try again.');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { registerArExamProfileRoutes } from '../src/routes/ar-exam-profiles.js';

const TEMPLATE_ID = '11111111-1111-4111-8111-111111111111';

function createProfile(overrides = {}) {
  return {
    id: 'profile-1', source_platform: 'ar_typing_platform',
    source_profile_slug: 'english-test', source_profile_url: 'https://example.test/english-test',
    title: 'English Typing Test', language: 'English',
    ar_practice_configuration: {
      duration: '00:10:00', passage_quantity: 450, passage_unit: 'words',
      scoring_unit: 'words', display_mode: 'highlighted',
      keyboard_layout_and_font: 'English QWERTY', target_speed_wpm: 35,
      scoring_formula: 'standard', backspace_rule: 'allowed',
      error_limit_percentage: 5, full_half_ignored_errors: 'full errors',
      paragraphs_enabled: false, retyping_required: false, marks_based: false
    },
    official_rules: { status: 'not stated' }, guide_url: null,
    canonical_template_id: null, verification_status: 'needs_review',
    source_notes: null, created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z', ...overrides
  };
}

class FakeStatement {
  constructor(db, sql) { this.db = db; this.sql = sql; this.values = []; }
  bind(...values) { this.values = values; return this; }
  async first() {
    if (this.sql.includes('FROM exam_source_profiles p')) {
      return this.db.profile.source_profile_slug === this.values[0] || this.db.profile.id === this.values[0] ? structuredClone(this.db.profile) : null;
    }
    if (this.sql.includes('FROM examinations')) {
      return structuredClone(this.db.examinations.find(item => String(item.id) === String(this.values[0])) || null);
    }
    if (this.sql.includes('FROM exam_templates')) {
      const value = String(this.values[0] ?? '');
      const template = this.db.templates.find(item =>
        String(item.id) === value || String(item.legacy_exam_id ?? '') === value || String(item.slug) === value
      );
      if (!template) return null;
      const exam = this.db.examinations.find(item => String(item.id) === String(template.legacy_exam_id));
      return structuredClone({
        ...template,
        examination_status: template.examination_status || exam?.status || null,
        examination_language: exam?.language || null,
        examination_duration_minutes: exam?.duration_minutes ?? null,
        examination_keyboard: exam?.keyboard || null,
        examination_evaluation_mode: exam?.evaluation_mode || null,
        examination_input_mode: exam?.input_mode || null,
        examination_passage_format: exam?.passage_format || null,
        examination_backspace_allowed: exam?.backspace_allowed ?? null
      });
    }
    return null;
  }
  async all() {
    if (this.sql.includes('FROM exam_popular_groups')) return { results: [{
      id: 'group-1', slug: 'group-a', name: 'Group A', display_order: 1,
      source_url: 'https://example.test/exams', profile_count: 1
    }] };
    if (this.sql.includes('FROM exam_source_profiles p')) return { results: [{
      ...structuredClone(this.db.profile),
      slug: this.db.profile.source_profile_slug,
      source_url: this.db.profile.source_profile_url,
      group_slug: 'group-a',
      group_name: 'Group A'
    }] };
    if (this.sql.includes('FROM exam_popular_group_profiles')) return { results: [] };
    if (this.sql.includes('FROM exam_templates')) return { results: this.db.templates.map(template => {
      const exam = this.db.examinations.find(item => String(item.id) === String(template.legacy_exam_id));
      return structuredClone({
        ...template, examination_status: template.examination_status || exam?.status || null,
        examination_name: exam?.name || null, examination_language: exam?.language || null
      });
    }) };
    return { results: [] };
  }
}

function createDatabase({
  profile = createProfile(), template = null, templates = null, examinations = null, failAudit = false
} = {}) {
  return {
    profile: structuredClone(profile),
    templates: structuredClone(templates || (template ? [template] : [])),
    examinations: structuredClone(examinations || [{
      id: 1, code: 'SSC_CGL', name: 'SSC CGL', description: 'SSC CGL English typing',
      language: 'English', keyboard: 'QWERTY', duration_minutes: 10, passing_wpm: 35,
      passing_accuracy: 90, evaluation_mode: 'character', error_penalty: 1, max_errors: null,
      backspace_allowed: 1, delete_allowed: 0, arrow_keys_allowed: 0, paste_disabled: 1,
      show_errors_live: 1, passage_format: 'continuous', input_mode: 'paper-to-screen', status: 'active'
    }]),
    audit: [], batches: 0,
    prepare(sql) { return new FakeStatement(this, sql); },
    async batch(statements) {
      this.batches += 1;
      const update = statements.find(item => item.sql.includes('UPDATE exam_source_profiles'));
      const insertTemplate = statements.find(item => item.sql.includes('INSERT INTO exam_templates'));
      const audit = statements.find(item => item.sql.includes('INSERT INTO admin_audit_logs'));
      assert.ok(audit, 'audit insert statement must be included in batch');
      if (failAudit) throw new Error('simulated audit insert failure');
      if (update) {
        const [configuration, rules, status, templateId] = update.values;
        this.profile = {
          ...this.profile, ar_practice_configuration: JSON.parse(configuration),
          official_rules: JSON.parse(rules), verification_status: status,
          canonical_template_id: templateId
        };
      }
      if (insertTemplate) {
        const [id, slug, name, language, isActive, durationSec, displayMode, backspace,
          scoring, description, passageLayout, enterKeyPolicy, tabKeyPolicy, fontSize,
          fontFamily, alignment, lineSpacing, paragraphSpacing, pageSize, category, examId] = insertTemplate.values;
        this.templates.push({
          id, slug, name, language, is_active: isActive, duration_sec: durationSec,
          display_mode: displayMode, backspace, scoring: JSON.parse(scoring), description,
          passage_layout: passageLayout, enter_key_policy: enterKeyPolicy, tab_key_policy: tabKeyPolicy,
          font_size_pt: fontSize, passage_font_family: fontFamily, passage_alignment: alignment,
          passage_line_spacing: lineSpacing, passage_paragraph_spacing: paragraphSpacing,
          print_page_size: pageSize, category, legacy_exam_id: examId, examination_status: 'active'
        });
      }
      this.audit.push({ values: audit.values });
      return [];
    }
  };
}

function createApp(db) {
  const app = new Hono();
  app.use('*', async (c, next) => { c.set('db', db); await next(); });
  const authMiddleware = async (c, next) => {
    if (c.req.header('authorization') !== 'Bearer test-token') return c.json({ error: 'Unauthorized' }, 401);
    c.set('user', { userId: 42 }); await next();
  };
  const adminMiddleware = async (c, next) => {
    if (c.req.header('x-test-role') !== 'admin') return c.json({ error: 'Forbidden' }, 403);
    await next();
  };
  registerArExamProfileRoutes(app, { authMiddleware, adminMiddleware, zValidator, z });
  return app;
}

const adminHeaders = {
  authorization: 'Bearer test-token', 'x-test-role': 'admin',
  'content-type': 'application/json'
};

test('public TypingSkillZone catalogue returns branded profiles without third-party attribution', async () => {
  const db = createDatabase(), app = createApp(db);
  const response = await app.request('/api/popular-exams');
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.success, true);
  assert.equal(body.profiles.length, 1);
  assert.equal(body.profiles[0].slug, 'english-test');
  assert.equal(body.source, 'TypingSkillZone');
  assert.equal(body.profiles[0].sourceUrl, undefined);
  assert.equal(body.profiles[0].source_platform, undefined);
  assert.deepEqual(body.profiles[0].groups, [{ slug: 'group-a', name: 'Group A' }]);
});

test('public profile detail removes third-party source and guide URLs', async () => {
  const profile = createProfile({
    guide_url: 'https://example.test/private-guide',
    official_rules: {
      status: 'verified_user_supplied_ruleset',
      source_url: 'https://example.test/private-source',
      guide_url: 'https://example.test/private-guide'
    }
  });
  const app = createApp(createDatabase({ profile }));
  const response = await app.request('/api/source-profiles/english-test');
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.profile.source_platform, 'TypingSkillZone');
  assert.equal(body.profile.source_profile_url, undefined);
  assert.equal(body.profile.guide_url, undefined);
  assert.equal(body.profile.official_rules.source_url, undefined);
  assert.equal(body.profile.official_rules.guide_url, undefined);
});

test('AR admin API rejects unauthenticated and non-admin requests', async () => {
  const db = createDatabase(), app = createApp(db);
  assert.equal((await app.request('/api/admin/ar-exam-profiles')).status, 401);
  assert.equal((await app.request('/api/admin/ar-exam-profiles', {
    headers: { authorization: 'Bearer test-token', 'x-test-role': 'student' }
  })).status, 403);
});

test('AR admin API loads source profiles and templates for an authorized admin', async () => {
  const db = createDatabase(), app = createApp(db);
  const response = await app.request('/api/admin/ar-exam-profiles', { headers: adminHeaders });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.success, true);
  assert.equal(body.profiles.length, 1);
  assert.equal(body.profiles[0].source_profile_slug, 'english-test');
  assert.equal(body.summary.needsReview, 1);
});

test('AR review rejects verification with unresolved blockers without writing', async () => {
  const blockedProfile = createProfile({
    ar_practice_configuration: { ...createProfile().ar_practice_configuration, display_mode: 'normal' }
  });
  const db = createDatabase({ profile: blockedProfile }), app = createApp(db);
  const response = await app.request('/api/admin/ar-exam-profiles/english-test', {
    method: 'PATCH', headers: adminHeaders,
    body: JSON.stringify({ verificationStatus: 'verified' })
  });
  assert.equal(response.status, 409);
  assert.equal(db.batches, 0);
  assert.equal(db.profile.verification_status, 'needs_review');
  assert.equal(db.audit.length, 0);
});

test('AR review persists profile changes and audit details in one atomic batch', async () => {
  const db = createDatabase(), app = createApp(db);
  const response = await app.request('/api/admin/ar-exam-profiles/english-test', {
    method: 'PATCH', headers: adminHeaders,
    body: JSON.stringify({
      verificationStatus: 'provisional', reviewNote: 'Reviewed against the source profile.',
      arPracticeConfiguration: { ...db.profile.ar_practice_configuration, target_speed_wpm: 40 }
    })
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.success, true);
  assert.equal(body.profile.ar_practice_configuration.target_speed_wpm, 40);
  assert.equal(db.profile.verification_status, 'provisional');
  assert.equal(db.batches, 1);
  assert.equal(db.audit.length, 1);
  assert.equal(db.audit[0].values[1], 'review_ar_exam_source_profile');
  const after = JSON.parse(db.audit[0].values[5]);
  assert.equal(after.reviewNote, 'Reviewed against the source profile.');
  assert.equal(after.arPracticeConfiguration.target_speed_wpm, 40);
});

test('AR review leaves the profile unchanged when its atomic audit batch fails', async () => {
  const original = createProfile(), db = createDatabase({ profile: original, failAudit: true });
  const app = createApp(db);
  const response = await app.request('/api/admin/ar-exam-profiles/english-test', {
    method: 'PATCH', headers: adminHeaders,
    body: JSON.stringify({ verificationStatus: 'provisional' })
  });
  assert.equal(response.status, 500);
  assert.equal(db.profile.verification_status, 'needs_review');
  assert.deepEqual(db.profile.ar_practice_configuration, original.ar_practice_configuration);
  assert.equal(db.audit.length, 0);
});

test('AR review rejects inactive canonical templates without profile or audit writes', async () => {
  const profile = createProfile({ verification_status: 'verified' });
  const db = createDatabase({
    profile, template: { id: TEMPLATE_ID, language: 'en', is_active: false }
  });
  const app = createApp(db);
  const response = await app.request('/api/admin/ar-exam-profiles/english-test', {
    method: 'PATCH', headers: adminHeaders,
    body: JSON.stringify({ canonicalTemplateId: TEMPLATE_ID })
  });
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /template is inactive/i);
  assert.equal(db.batches, 0);
  assert.equal(db.profile.canonical_template_id, null);
  assert.equal(db.audit.length, 0);
});

test('AR review rejects malformed payload fields without database writes', async () => {
  const db = createDatabase(), app = createApp(db);
  const response = await app.request('/api/admin/ar-exam-profiles/english-test', {
    method: 'PATCH', headers: adminHeaders,
    body: JSON.stringify({ unexpectedField: true })
  });
  assert.equal(response.status, 400);
  assert.equal(db.batches, 0);
  assert.equal(db.audit.length, 0);
});


test('admin can create a canonical template from an existing active examination without changing that examination', async () => {
  const db = createDatabase(), app = createApp(db);
  const before = structuredClone(db.examinations[0]);
  const response = await app.request('/api/admin/ar-exam-profiles/templates/from-examination', {
    method: 'POST', headers: adminHeaders, body: JSON.stringify({ examinationId: 1 })
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.success, true);
  assert.equal(body.template.slug, 'ssc-cgl-en-canonical');
  assert.equal(body.template.language, 'en');
  assert.equal(body.template.legacy_exam_id, 1);
  assert.equal(body.template.is_active, 1);
  assert.equal(body.template.duration_sec, 600);
  assert.equal(body.template.scoring.evaluationMode, 'character');
  assert.deepEqual(db.examinations[0], before);
  assert.equal(db.profile.canonical_template_id, null);
  assert.equal(db.batches, 1);
  assert.equal(db.audit.length, 1);
  assert.equal(db.audit[0].values[1], 'create_canonical_exam_template');
});

test('canonical template creation rejects inactive examinations without writes', async () => {
  const db = createDatabase({ examinations: [{ ...createDatabase().examinations[0], status: 'inactive' }] });
  const app = createApp(db);
  const response = await app.request('/api/admin/ar-exam-profiles/templates/from-examination', {
    method: 'POST', headers: adminHeaders, body: JSON.stringify({ examinationId: 1 })
  });
  assert.equal(response.status, 409);
  assert.equal(db.templates.length, 0);
  assert.equal(db.batches, 0);
  assert.equal(db.audit.length, 0);
});

test('canonical template creation rejects a second template for the same examination', async () => {
  const existing = { id: TEMPLATE_ID, slug: 'ssc-cgl-en-canonical', name: 'SSC CGL', language: 'en', is_active: 1, legacy_exam_id: 1 };
  const db = createDatabase({ template: existing }), app = createApp(db);
  const response = await app.request('/api/admin/ar-exam-profiles/templates/from-examination', {
    method: 'POST', headers: adminHeaders, body: JSON.stringify({ examinationId: 1 })
  });
  assert.equal(response.status, 409);
  assert.equal(db.templates.length, 1);
  assert.equal(db.batches, 0);
});

test('verified compatible AR source profile can be manually linked to an active same-language canonical template', async () => {
  const profile = createProfile({ verification_status: 'verified' });
  const template = {
    id: TEMPLATE_ID, slug: 'ssc-cgl-en-canonical', name: 'SSC CGL',
    language: 'en', is_active: 1, legacy_exam_id: 1, examination_status: 'active',
    duration_sec: 600, display_mode: 'highlighted', backspace: 'full',
    scoring: { unit: 'words', evaluationMode: 'character', keyboard: 'QWERTY', inputMode: 'paper-to-screen' },
    passage_layout: 'continuous'
  };
  const db = createDatabase({ profile, template }), app = createApp(db);
  const response = await app.request('/api/admin/ar-exam-profiles/english-test', {
    method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ canonicalTemplateId: TEMPLATE_ID })
  });
  assert.equal(response.status, 200);
  assert.equal(db.profile.canonical_template_id, TEMPLATE_ID);
  assert.equal(db.audit.length, 1);
  assert.equal(db.audit[0].values[1], 'review_ar_exam_source_profile');
});

test('AR source profile cannot link to a canonical template for another language', async () => {
  const profile = createProfile({ verification_status: 'verified' });
  const template = { id: TEMPLATE_ID, slug: 'hindi-canonical', name: 'Hindi', language: 'hi', is_active: 1, legacy_exam_id: 1, examination_status: 'active' };
  const db = createDatabase({ profile, template }), app = createApp(db);
  const response = await app.request('/api/admin/ar-exam-profiles/english-test', {
    method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ canonicalTemplateId: TEMPLATE_ID })
  });
  assert.equal(response.status, 409);
  assert.equal(db.profile.canonical_template_id, null);
  assert.equal(db.batches, 0);
  assert.equal(db.audit.length, 0);
});


test('AR source profile cannot link when its duration differs from the canonical template', async () => {
  const profile = createProfile({ verification_status: 'verified' });
  const template = {
    id: TEMPLATE_ID, slug: 'ssc-cgl-en-canonical', name: 'SSC CGL',
    language: 'en', is_active: 1, legacy_exam_id: 1, examination_status: 'active',
    duration_sec: 300, display_mode: 'highlighted', backspace: 'full',
    scoring: { unit: 'words', evaluationMode: 'character', keyboard: 'QWERTY', inputMode: 'paper-to-screen' }, passage_layout: 'continuous'
  };
  const examination = { ...createDatabase().examinations[0], duration_minutes: 5 };
  const db = createDatabase({ profile, template, examinations: [examination] }), app = createApp(db);
  const response = await app.request('/api/admin/ar-exam-profiles/english-test', {
    method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ canonicalTemplateId: TEMPLATE_ID })
  });
  assert.equal(response.status, 409);
  const body = await response.json();
  assert.match(body.blockers.join(' '), /duration does not match/i);
  assert.equal(db.profile.canonical_template_id, null);
  assert.equal(db.batches, 0);
  assert.equal(db.audit.length, 0);
});

test('AR source profile cannot link when scoring units conflict with canonical template scoring unit', async () => {
  const profile = createProfile({
    verification_status: 'verified',
    ar_practice_configuration: {
      ...createProfile().ar_practice_configuration,
      passage_unit: 'keys',
      scoring_unit: 'keys'
    }
  });
  const template = {
    id: TEMPLATE_ID, slug: 'ssc-cgl-en-canonical', name: 'SSC CGL',
    language: 'en', is_active: 1, legacy_exam_id: 1, examination_status: 'active',
    duration_sec: 600, display_mode: 'highlighted', backspace: 'full',
    scoring: { unit: 'keys', evaluationMode: 'character', keyboard: 'QWERTY' }, passage_layout: 'continuous'
  };
  const db = createDatabase({ profile, template }), app = createApp(db);
  const response = await app.request('/api/admin/ar-exam-profiles/english-test', {
    method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ canonicalTemplateId: TEMPLATE_ID })
  });
  assert.equal(response.status, 409);
  const body = await response.json();
  assert.match(body.blockers.join(' '), /scoring unit does not match/i);
  assert.equal(db.profile.canonical_template_id, null);
  assert.equal(db.batches, 0);
  assert.equal(db.audit.length, 0);
});

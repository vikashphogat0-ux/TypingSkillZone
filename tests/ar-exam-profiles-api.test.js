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
    if (this.sql.includes('FROM exam_templates')) {
      return this.db.template?.id === this.values[0] ? structuredClone(this.db.template) : null;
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
    if (this.sql.includes('FROM exam_templates')) return { results: this.db.template ? [structuredClone(this.db.template)] : [] };
    return { results: [] };
  }
}

function createDatabase({ profile = createProfile(), template = null, failAudit = false } = {}) {
  return {
    profile: structuredClone(profile), template: structuredClone(template),
    audit: [], batches: 0,
    prepare(sql) { return new FakeStatement(this, sql); },
    async batch(statements) {
      this.batches += 1;
      const update = statements.find(item => item.sql.includes('UPDATE exam_source_profiles'));
      const audit = statements.find(item => item.sql.includes('INSERT INTO admin_audit_logs'));
      assert.ok(update, 'profile update statement must be included in batch');
      assert.ok(audit, 'audit insert statement must be included in batch');
      if (failAudit) throw new Error('simulated audit insert failure');
      const [configuration, rules, status, templateId] = update.values;
      this.profile = {
        ...this.profile, ar_practice_configuration: JSON.parse(configuration),
        official_rules: JSON.parse(rules), verification_status: status,
        canonical_template_id: templateId
      };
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

test('public AR catalogue returns the source slug used by profile detail links', async () => {
  const db = createDatabase(), app = createApp(db);
  const response = await app.request('/api/popular-exams');
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.success, true);
  assert.equal(body.profiles.length, 1);
  assert.equal(body.profiles[0].slug, 'english-test');
  assert.equal(body.profiles[0].sourceUrl, 'https://example.test/english-test');
  assert.deepEqual(body.profiles[0].groups, [{ slug: 'group-a', name: 'Group A' }]);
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

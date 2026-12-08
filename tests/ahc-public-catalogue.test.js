import test from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { registerArExamProfileRoutes } from '../src/routes/ar-exam-profiles.js';
import { AHC_TYPING_PROFILES } from '../src/ahc-typing-config.js';

function practiceConfig({ duration, words, speed, maximumMarks, minimumMarks, keyboard }) {
  return {
    duration,
    passage_quantity: words,
    passage_unit: 'words',
    scoring_unit: 'words',
    display_mode: 'unhighlighted',
    keyboard_layout_and_font: keyboard,
    backspace_rule: 'full',
    scoring_formula: 'Maximum marks - ((wrong words + omitted words) * maximum marks / actual passage words)',
    marks_based: true,
    maximum_marks: maximumMarks,
    minimum_marks: minimumMarks,
    target_words: words,
    target_speed_wpm: speed,
    minimum_net_wpm: speed,
    input_mode: 'screen-to-screen',
    error_limit_percentage: null,
    error_relaxation_policy: 'No automatic error relaxation is specified.',
    full_half_ignored_errors: 'Not used; AHC practice scoring applies one word-level deduction per wrong or omitted word.',
    passage_format: 'continuous, paragraph or tabbed',
    passage_formats: ['continuous', 'paragraph', 'tabbed'],
    paragraphs_enabled: true,
    retyping_required: false
  };
}

const sourceProfiles = [
  {
    id: 'ahc-en',
    slug: 'allahabad-high-court-english-typing-ahc',
    title: 'TypingSkillZone AHC Group C / Stenographer Typing Practice (English)',
    language: 'English',
    config: practiceConfig({
      duration: '00:10:00', words: 300, speed: 30, maximumMarks: 25, minimumMarks: 10,
      keyboard: 'English keyboard layout not specifically prescribed in this TypingSkillZone practice configuration.'
    })
  },
  {
    id: 'ahc-hi',
    slug: 'allahabad-high-court-hindi-typing-ahc',
    title: 'TypingSkillZone AHC Group C / Stenographer Typing Practice (Hindi - Mangal Inscript)',
    language: 'Hindi - Mangal Inscript',
    config: practiceConfig({
      duration: '00:10:00', words: 250, speed: 25, maximumMarks: 25, minimumMarks: 10,
      keyboard: 'Mangal Unicode font with Mangal Inscript keyboard layout only.'
    })
  },
  {
    id: 'ahc-ro',
    slug: 'allahabad-high-court-ro-aro-english-typing-ahc',
    title: 'TypingSkillZone AHC RO / ARO / Computer Assistant Typing Practice (English)',
    language: 'English',
    config: practiceConfig({
      duration: '00:20:00', words: 500, speed: 25, maximumMarks: 50, minimumMarks: 25,
      keyboard: 'English keyboard layout not specifically prescribed in this TypingSkillZone practice configuration.'
    })
  }
];

const nativeExams = Object.entries(AHC_TYPING_PROFILES).map(([code, config], index) => ({
  id: index + 10,
  code,
  name: code,
  language: config.language,
  status: 'active',
  profile_configuration: JSON.stringify({ ahc_typing_config: config })
}));

function createDatabase() {
  return {
    prepare(sql) {
      return {
        async all() {
          if (sql.includes('FROM exam_popular_groups')) {
            return { results: [{ id: 'allahabad-group', slug: 'allahabad', name: 'Allahabad', display_order: 2, profile_count: 3 }] };
          }
          if (sql.includes('FROM exam_source_profiles p')) {
            return {
              results: sourceProfiles.map(profile => ({
                id: profile.id,
                slug: profile.slug,
                source_profile_slug: profile.slug,
                title: profile.title,
                language: profile.language,
                ar_practice_configuration: JSON.stringify(profile.config),
                official_rules: '{}',
                guide_url: null,
                canonical_template_id: null,
                verification_status: 'provisional',
                ...(sql.includes('p.source_notes') ? {
                  source_notes: JSON.stringify({ practice_configuration_status: 'verified' })
                } : {}),
                group_display_order: 2,
                group_slug: 'allahabad',
                group_name: 'Allahabad'
              }))
            };
          }
          if (sql.includes('FROM examinations') && sql.includes("code LIKE 'AIIMS_CRE_%'")) return { results: [] };
          if (sql.includes('FROM examinations') && sql.includes("code LIKE 'AHC_%'")) return { results: nativeExams };
          return { results: [] };
        }
      };
    }
  };
}

test('public AHC catalogue reports native timed-practice activation for all three source profiles', async () => {
  const app = new Hono();
  const db = createDatabase();
  app.use('*', async (context, next) => { context.set('db', db); await next(); });
  const authMiddleware = async (_context, next) => next();
  const adminMiddleware = async (_context, next) => next();
  registerArExamProfileRoutes(app, { authMiddleware, adminMiddleware, zValidator, z });

  const response = await app.request('/api/popular-exams?group=allahabad');
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.success, true);
  assert.equal(body.profiles.length, 3);
  for (const profile of body.profiles) {
    assert.equal(profile.verificationStatus, 'provisional');
    assert.equal(profile.canActivate, true, profile.slug);
  }
});

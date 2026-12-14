import { assessArPracticeCompatibility, normalizeArSourceProfile, parseArDurationSeconds } from '../ar-exam-profile-config.js';
import { getAhcTypingProfile } from '../ahc-typing-config.js';
import { getDelhiPoliceHcmProfile } from '../delhi-police-hcm-config.js';

const jsonObject = value => {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try { const parsed = JSON.parse(value); return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}; }
    catch { return {}; }
  }
  return {};
};

const profileSelect = `SELECT p.id, p.source_platform, p.source_profile_slug, p.source_profile_url,
  p.title, p.language, p.ar_practice_configuration, p.official_rules, p.guide_url,
  p.canonical_template_id, p.verification_status, p.source_notes, p.created_at, p.updated_at
  FROM exam_source_profiles p`;

export async function getNativeAiimsPracticeRuntime(db, profile) {
  const slug = String(profile?.source_profile_slug || profile?.slug || '');
  if (!slug.startsWith('aiims-cre-')) return { nativePracticeEngine: false, nativePracticeProfiles: [] };
  const isEnglish = slug.includes('english');
  const expected = isEnglish
    ? ['AIIMS_CRE_LDC_UDC_JAA_SAA_EN', 'AIIMS_CRE_DEO_GRADE_A_EN']
    : ['AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL', 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI', 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI'];
  const rows = await db.prepare("SELECT id, code, name, language, status, profile_configuration FROM examinations WHERE code LIKE 'AIIMS_CRE_%' AND status = 'active' ORDER BY id").all();
  const byCode = new Map((rows.results || []).map(row => [row.code, row]));
  const source = jsonObject(profile.ar_practice_configuration);
  const postRules = jsonObject(source.post_specific_requirements);
  const standard = jsonObject(postRules.standard_posts);
  const deo = jsonObject(postRules.deo_grade_a);
  const expectedDuration = parseArDurationSeconds(source.duration);
  const expectedPenalty = Number(source.penalty_strokes_per_total_mistake);
  const formats = Array.isArray(source.passage_formats) ? source.passage_formats : [];
  const sourceSettingsCompatible = source.passage_unit === 'keys' && source.scoring_unit === 'keys'
    && source.display_mode === 'unhighlighted' && String(source.backspace_rule || '').toLowerCase() === 'full'
    && formats.length > 0;
  const profiles = [];
  for (const code of expected) {
    const exam = byCode.get(code);
    if (!exam) continue;
    const stored = jsonObject(exam.profile_configuration);
    const config = jsonObject(stored.aiims_cre_config);
    const isDeo = code === 'AIIMS_CRE_DEO_GRADE_A_EN';
    const requiredKeys = Number(isDeo ? deo.minimum_keystrokes : standard.minimum_keystrokes);
    const requiredWpm = isDeo ? null : Number(standard.minimum_speed_wpm);
    const requiredPosts = isDeo ? ['DEO Grade A'] : ['LDC', 'UDC', 'JAA', 'SAA'];
    const nativePosts = Array.isArray(config.posts) ? config.posts : [];
    const postsCompatible = requiredPosts.every(post => nativePosts.includes(post));
    const nativeWpm = config.minimumNetWpm === null ? null : Number(config.minimumNetWpm);
    const nativeFormats = Array.isArray(config.passageFormats) ? config.passageFormats : [];
    const keyboardOptions = Array.isArray(config.keyboardOptions) ? config.keyboardOptions : [];
    const keyboardCompatible = keyboardOptions.every(option => String(source.keyboard_layout_and_font || '').toLowerCase().includes(String(option).toLowerCase().replace(' (branch-permitted only)', '')));
    const valid = sourceSettingsCompatible
      && postsCompatible
      && Number(config.durationSeconds) === expectedDuration
      && Number(config.minimumKeystrokes) === requiredKeys
      && nativeWpm === requiredWpm
      && Number(config.penaltyStrokesPerMistake) === expectedPenalty
      && config.backspaceAllowed === true
      && config.wordHighlightingEnabled === false
      && config.errorHighlightingEnabled === false
      && config.autoScrollEnabled === false
      && formats.every(format => nativeFormats.includes(format))
      && keyboardCompatible;
    if (valid) profiles.push({ id: Number(exam.id), code: exam.code, name: exam.name, language: exam.language });
  }
  return { nativePracticeEngine: profiles.length === expected.length, nativePracticeProfiles: profiles };
}

export async function getNativeAhcPracticeRuntime(db, profile) {
  const slug = String(profile?.source_profile_slug || profile?.slug || '');
  const expectedBySlug = {
    'allahabad-high-court-english-typing-ahc': ['AHC_JA_PA_EN', 'AHC_STENO_EN'],
    'allahabad-high-court-hindi-typing-ahc': ['AHC_JA_PA_HI_MANGAL', 'AHC_STENO_HI_MANGAL'],
    'allahabad-high-court-ro-aro-english-typing-ahc': ['AHC_RO_ARO_CA_EN']
  };
  const expected = expectedBySlug[slug];
  if (!expected) return { nativePracticeEngine: false, nativePracticeProfiles: [] };
  const rows = await db.prepare("SELECT id, code, name, language, status, profile_configuration FROM examinations WHERE code LIKE 'AHC_%' AND status = 'active' ORDER BY id").all();
  const byCode = new Map((rows.results || []).map(row => [row.code, row]));
  const source = jsonObject(profile.ar_practice_configuration);
  const expectedDuration = parseArDurationSeconds(source.duration);
  const sourceSettingsCompatible = source.passage_unit === 'words' && source.scoring_unit === 'words'
    && source.display_mode === 'unhighlighted' && String(source.backspace_rule || '').toLowerCase() === 'full'
    && String(source.input_mode || '').toLowerCase() === 'screen-to-screen'
    && Number(source.passage_quantity) === Number(source.target_words)
    && Number(source.maximum_marks) > 0 && Number(source.minimum_marks) >= 0
    && Number(source.minimum_marks) <= Number(source.maximum_marks)
    && Number(source.target_speed_wpm) > 0;
  const isHindi = String(profile.language || '').toLowerCase().includes('hindi');
  const keyboardCompatible = !isHindi || String(source.keyboard_layout_and_font || '').includes('Mangal Inscript');
  const profiles = [];
  for (const code of expected) {
    const exam = byCode.get(code);
    if (!exam) continue;
    const config = getAhcTypingProfile(exam);
    if (!config) continue;
    const valid = sourceSettingsCompatible && keyboardCompatible
      && config.durationSeconds === expectedDuration
      && config.targetWords === Number(source.target_words)
      && config.minimumNetWpm === Number(source.minimum_net_wpm)
      && config.maximumMarks === Number(source.maximum_marks)
      && config.minimumMarks === Number(source.minimum_marks)
      && config.inputMode === 'screen-to-screen'
      && config.backspaceAllowed === true
      && config.wordHighlightingEnabled === false
      && config.errorHighlightingEnabled === false
      && config.autoScrollEnabled === false
      && (!isHindi || config.keyboardOptions.includes('Mangal Inscript'));
    if (valid) profiles.push({ id: Number(exam.id), code: exam.code, name: exam.name, language: exam.language });
  }
  return { nativePracticeEngine: profiles.length === expected.length, nativePracticeProfiles: profiles };
}


export async function getNativeDelhiPoliceHcmPracticeRuntime(db, profile) {
  const slug = String(profile?.source_profile_slug || profile?.slug || '');
  const expectedBySlug = {
    'delhi-police-hcm-english-typing-skill-test': ['DELHI_POLICE_HCM_EN'],
    'delhi-police-hcm-hindi-typing-skill-test': ['DELHI_POLICE_HCM_HI']
  };
  const expected = expectedBySlug[slug];
  if (!expected) return { nativePracticeEngine: false, nativePracticeProfiles: [] };
  const rows = await db.prepare("SELECT id, code, name, language, status, profile_configuration FROM examinations WHERE code LIKE 'DELHI_POLICE_HCM_%' AND status = 'active' ORDER BY id").all();
  const byCode = new Map((rows.results || []).map(row => [row.code, row]));
  const source = jsonObject(profile.ar_practice_configuration);
  const expectedDuration = parseArDurationSeconds(source.duration);
  const sourceKeyboard = String(source.keyboard_layout_and_font || '').toLowerCase();
  const sourceSettingsCompatible = source.passage_unit === 'words'
    && source.scoring_unit === 'words'
    && source.display_mode === 'unhighlighted'
    && String(source.backspace_rule || '').toLowerCase() === 'full'
    && String(source.input_mode || '').toLowerCase() === 'paper-to-screen'
    && Number(source.passage_quantity) === Number(source.target_words)
    && Number(source.maximum_marks) === 25
    && Number(source.minimum_marks) === 10
    && Number(source.error_penalty_wpm) === 1
    && Number(source.minimum_net_wpm) > 0
    && source.gross_wpm_formula === '(total keystrokes / 5) / 10'
    && source.net_wpm_formula === 'gross WPM - whole-word error count'
    && source.error_counting_unit === 'affected whole word'
    && source.error_display_during_test === 'hidden'
    && source.retyping_allowed === true
    && Array.isArray(source.error_categories)
    && ['omissions','substitutions','extra words','punctuation','capitalization','spacing and gaps','paragraph errors'].every(item => source.error_categories.includes(item))
    && Array.isArray(source.passage_formats) && source.passage_formats.length > 0;
  const isHindi = slug.endsWith('-hindi-typing-skill-test');
  const sourceSlabs = Array.isArray(source.marks_slabs) ? source.marks_slabs : [];
  const profiles = [];
  for (const code of expected) {
    const exam = byCode.get(code);
    if (!exam) continue;
    const config = getDelhiPoliceHcmProfile(exam);
    if (!config) continue;
    const keyboardCompatible = config.keyboardOptions.every(option => sourceKeyboard.includes(String(option).toLowerCase()));
    const valid = sourceSettingsCompatible
      && Number(config.durationSeconds) === expectedDuration
      && Number(config.minimumWords) === Number(source.target_words)
      && Number(config.minimumKeystrokes) === Number(source.minimum_keystrokes)
      && Number(config.minimumNetWpm) === Number(source.minimum_net_wpm)
      && Number(config.maximumMarks) === Number(source.maximum_marks)
      && Number(config.minimumMarks) === Number(source.minimum_marks)
      && config.inputMode === 'paper-to-screen'
      && config.backspaceAllowed === true
      && config.retypeAllowed === true
      && config.evaluationMode === 'whole-word'
      && Number(config.errorPenaltyWpm) === Number(source.error_penalty_wpm)
      && JSON.stringify(sourceSlabs.map(item => ({ min: Number(item.min), maxExclusive: item.maxExclusive === null ? null : Number(item.maxExclusive), marks: Number(item.marks) }))) === JSON.stringify(config.marksSlabs.map(item => ({ min: item.min, maxExclusive: Number.isFinite(item.maxExclusive) ? item.maxExclusive : null, marks: item.marks })))
      && config.configurationValid === true
      && keyboardCompatible
      && (isHindi ? config.language === 'Hindi' : config.language === 'English');
    if (valid) profiles.push({ id: Number(exam.id), code: exam.code, name: exam.name, language: exam.language });
  }
  return { nativePracticeEngine: profiles.length === expected.length, nativePracticeProfiles: profiles };
}

async function getNativePracticeRuntime(db, profile) {
  const aiims = await getNativeAiimsPracticeRuntime(db, profile);
  if (aiims.nativePracticeEngine) return aiims;
  const ahc = await getNativeAhcPracticeRuntime(db, profile);
  if (ahc.nativePracticeEngine) return ahc;
  const hcm = await getNativeDelhiPoliceHcmPracticeRuntime(db, profile);
  return hcm.nativePracticeEngine ? hcm : aiims;
}

const activeGroupFilter = "LOWER(CAST(g.is_active AS TEXT)) IN ('1','true','t')";
function normalizeBackspaceRule(value) {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (!normalized) return null;
  if (/word/.test(normalized)) return 'word';
  if (/disabled|not allowed|blocked|disallow/.test(normalized)) return 'disabled';
  if (/allowed|enabled|full/.test(normalized)) return 'full';
  return null;
}

function assessCanonicalTemplateCompatibility(profile, template) {
  const config = jsonObject(profile.ar_practice_configuration);
  const scoring = jsonObject(template.scoring);
  const blockers = [];
  const sourceDuration = parseArDurationSeconds(config.duration);
  if (sourceDuration && (!Number(template.duration_sec) || Number(template.duration_sec) !== sourceDuration)) {
    blockers.push('Source duration does not match the selected canonical template duration.');
  }

  const sourceDisplayMode = String(config.display_mode ?? '').trim().toLowerCase();
  const templateDisplayMode = String(template.display_mode ?? '').trim().toLowerCase();
  if (sourceDisplayMode && templateDisplayMode && sourceDisplayMode !== templateDisplayMode) {
    blockers.push('Source display mode does not match the selected canonical template.');
  }

  const sourceBackspace = normalizeBackspaceRule(config.backspace_rule);
  const templateBackspace = String(template.backspace ?? '').trim().toLowerCase();
  if (sourceBackspace && templateBackspace && sourceBackspace !== templateBackspace) {
    blockers.push('Source backspace rule does not match the selected canonical template.');
  }

  const sourceScoringUnit = String(config.scoring_unit ?? '').trim().toLowerCase();
  const templateScoringUnit = String(scoring.unit ?? '').trim().toLowerCase();
  if (sourceScoringUnit && !templateScoringUnit) {
    blockers.push('Canonical template scoring unit is not specified.');
  } else if (sourceScoringUnit && sourceScoringUnit !== templateScoringUnit) {
    blockers.push('Source scoring unit does not match the canonical template scoring unit.');
  }

  const normalizeKeyboard = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const sourceKeyboard = normalizeKeyboard(config.keyboard_layout_and_font);
  const templateKeyboard = normalizeKeyboard(scoring.keyboard || scoring.legacyKeyboard);
  if (sourceKeyboard && !templateKeyboard) {
    blockers.push('Canonical template keyboard layout is not specified.');
  } else if (sourceKeyboard && !sourceKeyboard.includes(templateKeyboard) && !templateKeyboard.includes(sourceKeyboard)) {
    blockers.push('Source keyboard layout does not match the selected canonical template keyboard.');
  }

  const sourceInputMode = String(config.input_mode ?? '').trim().toLowerCase();
  const templateInputMode = String(scoring.inputMode || scoring.legacyInputMode || '').trim().toLowerCase();
  if (sourceInputMode && !templateInputMode) {
    blockers.push('Canonical template input mode is not specified.');
  } else if (sourceInputMode && sourceInputMode !== templateInputMode) {
    blockers.push('Source input mode does not match the selected canonical template.');
  }

  const sourcePassageLayout = String(config.passage_format ?? '').trim().toLowerCase();
  const templatePassageLayout = String(template.passage_layout ?? '').trim().toLowerCase();
  if (sourcePassageLayout && templatePassageLayout && sourcePassageLayout !== templatePassageLayout) {
    blockers.push('Source passage layout does not match the selected canonical template.');
  }
  return blockers;
}


export function registerArExamProfileRoutes(app, { authMiddleware, adminMiddleware, zValidator, z }) {
  const templateCreateSchema = z.object({
    examinationId: z.number().int().positive()
  }).strict();

  const reviewSchema = z.object({
    verificationStatus: z.enum(['needs_review', 'provisional', 'verified']).optional(),
    canonicalTemplateId: z.string().uuid().nullable().optional(),
    arPracticeConfiguration: z.record(z.string(), z.unknown()).optional(),
    officialRules: z.record(z.string(), z.unknown()).optional(),
    reviewNote: z.string().trim().max(1200).optional()
  }).strict().refine(data => Object.keys(data).length > 0, { message: 'At least one review field is required.' });

  app.get('/api/popular-exams', async c => {
    const db = c.get('db');
    const groupRows = await db.prepare(`SELECT g.id, g.source_group_slug AS slug, g.name, g.display_order,
      COUNT(gp.source_profile_id) AS profile_count
      FROM exam_popular_groups g
      LEFT JOIN exam_popular_group_profiles gp ON gp.group_id = g.id
      WHERE ${activeGroupFilter}
      GROUP BY g.id, g.source_group_slug, g.name, g.display_order
      ORDER BY g.display_order, g.name`).all();
    const group = String(c.req.query('group') || '').trim();
    const profileSql = `SELECT p.id, p.source_profile_slug AS slug, p.title, p.language,
      p.ar_practice_configuration,
      p.official_rules, p.guide_url, p.canonical_template_id, p.verification_status, p.source_notes,
      gp.display_order AS group_display_order, g.source_group_slug AS group_slug,
      g.name AS group_name
      FROM exam_source_profiles p
      JOIN exam_popular_group_profiles gp ON gp.source_profile_id = p.id
      JOIN exam_popular_groups g ON g.id = gp.group_id
      WHERE ${activeGroupFilter}
      ORDER BY g.display_order, gp.display_order, p.title`;
    const profileRows = await db.prepare(profileSql).all();
    const uniqueProfiles = new Map();
    for (const row of profileRows.results || []) {
      let item = uniqueProfiles.get(row.id);
      if (!item) {
        const runtime = await getNativePracticeRuntime(db, row);
        const normalized = normalizeArSourceProfile({ ...row, ...runtime });
        item = {
          id: normalized.id,
          // The catalogue SELECT aliases source_profile_slug/source_profile_url.
          // Preserve both aliased and canonical column names during normalization.
          slug: normalized.source_profile_slug || normalized.slug || row.slug || row.source_profile_slug,
          title: normalized.title,
          language: normalized.language,
          groups: [],
          durationSec: normalized.practiceCompatibility.durationSec,
          passageQuantity: normalized.practiceCompatibility.passageQuantity,
          passageUnit: normalized.practiceCompatibility.passageUnit,
          verificationStatus: normalized.verification_status,
          canActivate: normalized.practiceCompatibility.canActivate
        };
        uniqueProfiles.set(row.id, item);
      }
      if (!item.groups.some(entry => entry.slug === row.group_slug)) {
        item.groups.push({ slug: row.group_slug, name: row.group_name });
      }
    }
    const profiles = Array.from(uniqueProfiles.values());
    const selected = group ? profiles.filter(item => item.groups.some(entry => entry.slug === group)) : profiles;
    return c.json({
      success: true,
      source: 'TypingSkillZone',
      groups: groupRows.results || [],
      profiles: selected,
      totalProfiles: profiles.length
    });
  });

  app.get('/api/source-profiles/:slug', async c => {
    const profile = await c.get('db').prepare(
      profileSelect + ' WHERE p.source_profile_slug = ?'
    ).bind(c.req.param('slug')).first();
    if (!profile) return c.json({ error: 'Examination profile not found.' }, 404);
    const memberships = await c.get('db').prepare(`SELECT g.source_group_slug AS slug, g.name
      FROM exam_popular_group_profiles gp
      JOIN exam_popular_groups g ON g.id = gp.group_id
      WHERE gp.source_profile_id = ? AND ${activeGroupFilter}
      ORDER BY g.display_order, gp.display_order`).bind(profile.id).all();
    const runtime = await getNativePracticeRuntime(c.get('db'), profile);
    const normalized = normalizeArSourceProfile({ ...profile, ...runtime });
    const publicProfile = { ...normalized, source_platform: 'TypingSkillZone' };
    delete publicProfile.source_profile_url;
    delete publicProfile.source_platform_url;
    delete publicProfile.guide_url;
    publicProfile.official_rules = { ...(publicProfile.official_rules || {}) };
    delete publicProfile.official_rules.source_url;
    delete publicProfile.official_rules.guide_url;
    return c.json({ success: true, profile: publicProfile, groups: memberships.results || [] });
  });

  app.get('/api/admin/ar-exam-profiles', authMiddleware, adminMiddleware, async c => {
    const db = c.get('db');
    const [groupRows, profileRows, templateRows] = await Promise.all([
      db.prepare('SELECT id, source_group_slug AS slug, name, display_order FROM exam_popular_groups ORDER BY display_order').all(),
      db.prepare(profileSelect + ' ORDER BY p.title').all(),
      db.prepare(`SELECT t.id, t.slug, t.name, t.language, t.is_active, t.legacy_exam_id, e.code AS examination_code, e.name AS examination_name, e.language AS examination_language, e.status AS examination_status FROM exam_templates t LEFT JOIN examinations e ON e.id = t.legacy_exam_id ORDER BY t.name`).all()
    ]);
    const memberships = await db.prepare(`SELECT gp.source_profile_id, g.source_group_slug AS group_slug, g.name AS group_name
      FROM exam_popular_group_profiles gp JOIN exam_popular_groups g ON g.id = gp.group_id
      ORDER BY g.display_order, gp.display_order`).all();
    const byProfile = new Map();
    for (const item of memberships.results || []) {
      const list = byProfile.get(item.source_profile_id) || [];
      list.push({ slug: item.group_slug, name: item.group_name });
      byProfile.set(item.source_profile_id, list);
    }
    const profiles = await Promise.all((profileRows.results || []).map(async row => {
      const runtime = await getNativePracticeRuntime(db, row);
      const normalized = normalizeArSourceProfile({ ...row, ...runtime });
      const safeProfile = { ...normalized, source_platform: 'TypingSkillZone', groups: byProfile.get(row.id) || [] };
      delete safeProfile.source_profile_url;
      delete safeProfile.source_platform_url;
      delete safeProfile.guide_url;
      safeProfile.official_rules = { ...(safeProfile.official_rules || {}) };
      delete safeProfile.official_rules.source_url;
      delete safeProfile.official_rules.guide_url;
      return safeProfile;
    }));
    return c.json({
      success: true,
      groups: groupRows.results || [],
      profiles,
      templates: templateRows.results || [],
      summary: {
        groups: (groupRows.results || []).length,
        profiles: profiles.length,
        needsReview: profiles.filter(item => item.verification_status === 'needs_review').length,
        provisional: profiles.filter(item => item.verification_status === 'provisional').length,
        verified: profiles.filter(item => item.verification_status === 'verified').length,
        activatable: profiles.filter(item => item.practiceCompatibility.canActivate).length
      }
    });
  });

  app.post('/api/admin/ar-exam-profiles/templates/from-examination',
    authMiddleware, adminMiddleware, zValidator('json', templateCreateSchema), async c => {
      const db = c.get('db');
      const { examinationId } = c.req.valid('json');
      const examination = await db.prepare('SELECT * FROM examinations WHERE id = ?')
        .bind(examinationId).first();
      if (!examination) return c.json({ error: 'The selected examination does not exist.' }, 404);
      if (String(examination.status || '').toLowerCase() !== 'active') {
        return c.json({ error: 'Only an active examination can be used to create a canonical template.' }, 409);
      }

      const language = String(examination.language || '').trim().toLowerCase();
      const templateLanguage = language === 'english' || language === 'en'
        ? 'en'
        : language === 'hindi' || language === 'hi' ? 'hi' : null;
      if (!templateLanguage) {
        return c.json({ error: 'Canonical templates currently support only explicitly identified English or Hindi examinations.' }, 409);
      }

      const existing = await db.prepare(
        'SELECT id, slug, name, language, is_active FROM exam_templates WHERE legacy_exam_id = ?'
      ).bind(examination.id).first();
      if (existing) {
        return c.json({
          error: 'A canonical template already references this examination.',
          template: existing
        }, 409);
      }

      const slugBase = String(examination.code || examination.name || '')
        .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const slug = slugBase + '-' + templateLanguage + '-canonical';
      const slugCollision = await db.prepare('SELECT id FROM exam_templates WHERE slug = ?')
        .bind(slug).first();
      if (slugCollision) return c.json({ error: 'A canonical template already uses this slug.' }, 409);

      const templateId = crypto.randomUUID();
      const durationSec = Math.max(1, Number(examination.duration_minutes || 10) * 60);
      const backspace = Number(examination.backspace_allowed) === 1 || examination.backspace_allowed === true
        ? 'full' : 'disabled';
      const passageLayout = ['continuous', 'paragraph', 'tabbed'].includes(examination.passage_format)
        ? examination.passage_format : 'continuous';
      const scoring = {
        unit: 'words',
        evaluationMode: examination.evaluation_mode || 'character',
        errorPenalty: Number(examination.error_penalty ?? 1),
        maxErrors: examination.max_errors === null || examination.max_errors === undefined
          ? null : Number(examination.max_errors),
        passingWpm: Number(examination.passing_wpm ?? 30),
        passingAccuracy: Number(examination.passing_accuracy ?? 90),
        keyboard: examination.keyboard,
        inputMode: examination.input_mode || 'paper-to-screen',
        backspaceAllowed: backspace === 'full',
        deleteAllowed: Number(examination.delete_allowed) === 1 || examination.delete_allowed === true,
        arrowKeysAllowed: Number(examination.arrow_keys_allowed) === 1 || examination.arrow_keys_allowed === true,
        pasteDisabled: Number(examination.paste_disabled) === 1 || examination.paste_disabled === true,
        showErrorsLive: Number(examination.show_errors_live) === 1 || examination.show_errors_live === true,
        passageFormat: passageLayout
      };

      const insertTemplate = db.prepare(`INSERT INTO exam_templates
        (id, slug, name, language, is_active, duration_sec, display_mode, backspace, scoring,
         description, passage_layout, enter_key_policy, tab_key_policy, font_size_pt,
         passage_font_family, passage_alignment, passage_line_spacing, passage_paragraph_spacing,
         print_page_size, category, legacy_exam_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`).bind(
          templateId, slug, examination.name, templateLanguage, 1, durationSec,
          'highlighted', backspace, JSON.stringify(scoring), examination.description || null,
          passageLayout, 'newline', 'blocked', 12, 'system', 'left', 1.5, 8, 'A4',
          'TypingSkillZone canonical examination', examination.id
        );
      const audit = db.prepare(`INSERT INTO admin_audit_logs
        (actor_user_id, action, resource_type, resource_id, before_data, after_data, ip_address, user_agent, correlation_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`).bind(
          c.get('user').userId,
          'create_canonical_exam_template',
          'exam_template',
          templateId,
          null,
          JSON.stringify({
            templateId, slug, name: examination.name, language: templateLanguage,
            examinationId: examination.id, examinationCode: examination.code,
            scoring, durationSec, passageLayout, backspace
          }),
          c.req.header('cf-connecting-ip') || null,
          c.req.header('user-agent') || null,
          c.get('requestId') || null
        );

      await db.batch([insertTemplate, audit]);
      const template = await db.prepare(`SELECT t.id, t.slug, t.name, t.language, t.is_active,
        t.legacy_exam_id, e.code AS examination_code, e.name AS examination_name, e.language AS examination_language, e.status AS examination_status
        FROM exam_templates t LEFT JOIN examinations e ON e.id = t.legacy_exam_id
        WHERE t.id = ?`).bind(templateId).first();
      return c.json({ success: true, template }, 201);
    });

  app.patch('/api/admin/ar-exam-profiles/:slug', authMiddleware, adminMiddleware,
    zValidator('json', reviewSchema), async c => {
      const db = c.get('db');
      const slug = c.req.param('slug');
      const current = await db.prepare(profileSelect + ' WHERE p.source_profile_slug = ?').bind(slug).first();
      if (!current) return c.json({ error: 'Examination profile not found.' }, 404);
      const changes = c.req.valid('json');
      const next = {
        ...current,
        ar_practice_configuration: changes.arPracticeConfiguration ?? jsonObject(current.ar_practice_configuration),
        official_rules: changes.officialRules ?? jsonObject(current.official_rules),
        verification_status: changes.verificationStatus ?? current.verification_status,
        canonical_template_id: changes.canonicalTemplateId === undefined ? current.canonical_template_id : changes.canonicalTemplateId
      };
      const runtime = await getNativePracticeRuntime(db, next);
      Object.assign(next, runtime);
      const compatibility = assessArPracticeCompatibility(next);
      if (next.verification_status === 'verified' && compatibility.blockers.length) {
        return c.json({ error: 'This profile cannot be verified while practice-configuration blockers remain.', blockers: compatibility.blockers }, 409);
      }
      if (next.canonical_template_id) {
        if (next.verification_status !== 'verified' || compatibility.blockers.length) {
          return c.json({ error: 'A canonical template can only be linked after the source profile is verified and all blockers are resolved.', blockers: compatibility.blockers }, 409);
        }
        const template = await db.prepare(`SELECT t.id, t.language, t.is_active, t.legacy_exam_id, t.display_mode, e.status AS examination_status, e.language AS examination_language, e.duration_minutes AS examination_duration_minutes, e.keyboard AS examination_keyboard, e.evaluation_mode AS examination_evaluation_mode, e.input_mode AS examination_input_mode, e.passage_format AS examination_passage_format, e.backspace_allowed AS examination_backspace_allowed FROM exam_templates t LEFT JOIN examinations e ON e.id = t.legacy_exam_id WHERE t.id = ?`).bind(next.canonical_template_id).first();
        if (!template) return c.json({ error: 'The selected canonical template does not exist.' }, 400);
        const templateIsActive = template.is_active === true || template.is_active === 1 || String(template.is_active).toLowerCase() === 'true';
        if (!templateIsActive || !template.legacy_exam_id
          || String(template.examination_status || '').toLowerCase() !== 'active') {
          return c.json({ error: 'The selected canonical template is inactive or its linked examination is inactive.' }, 409);
        }
        const sourceLanguage = String(next.language || '').toLowerCase();
        const requiredLanguage = sourceLanguage.includes('english') ? 'en' : sourceLanguage.includes('hindi') ? 'hi' : null;
        const examinationLanguage = String(template.examination_language || '').trim().toLowerCase();
        const examinationLanguageCode = examinationLanguage === 'english' || examinationLanguage === 'en'
          ? 'en' : examinationLanguage === 'hindi' || examinationLanguage === 'hi' ? 'hi' : null;
        if (!requiredLanguage || String(template.language || '').toLowerCase() !== requiredLanguage
          || examinationLanguageCode !== requiredLanguage) {
          return c.json({ error: 'The selected canonical template language does not match the source profile language.' }, 409);
        }
        const liveTemplateConfiguration = {
          duration_sec: Number(template.examination_duration_minutes || 0) * 60,
          display_mode: template.display_mode,
          backspace: Number(template.examination_backspace_allowed) === 1 || template.examination_backspace_allowed === true
            ? 'full' : 'disabled',
          scoring: {
            unit: 'words',
            evaluationMode: template.examination_evaluation_mode,
            keyboard: template.examination_keyboard,
            inputMode: template.examination_input_mode
          },
          passage_layout: template.examination_passage_format
        };
        const templateBlockers = assessCanonicalTemplateCompatibility(next, liveTemplateConfiguration);
        if (templateBlockers.length) {
          return c.json({
            error: 'The source profile configuration is not compatible with the selected canonical template.',
            blockers: templateBlockers
          }, 409);
        }
      }

      const before = {
        verificationStatus: current.verification_status,
        canonicalTemplateId: current.canonical_template_id,
        arPracticeConfiguration: jsonObject(current.ar_practice_configuration),
        officialRules: jsonObject(current.official_rules)
      };
      const after = {
        verificationStatus: next.verification_status,
        canonicalTemplateId: next.canonical_template_id,
        arPracticeConfiguration: next.ar_practice_configuration,
        officialRules: next.official_rules,
        reviewNote: changes.reviewNote || null,
        compatibility
      };
      const updateStatement = db.prepare(`UPDATE exam_source_profiles SET ar_practice_configuration = ?,
        official_rules = ?, verification_status = ?, canonical_template_id = ?,
        updated_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(
          JSON.stringify(next.ar_practice_configuration),
          JSON.stringify(next.official_rules),
          next.verification_status,
          next.canonical_template_id,
          current.id
        );
      const auditStatement = db.prepare(`INSERT INTO admin_audit_logs
        (actor_user_id, action, resource_type, resource_id, before_data, after_data, ip_address, user_agent, correlation_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`).bind(
          c.get('user').userId,
          'review_ar_exam_source_profile',
          'exam_source_profile',
          current.id,
          JSON.stringify(before),
          JSON.stringify(after),
          c.req.header('cf-connecting-ip') || null,
          c.req.header('user-agent') || null,
          c.get('requestId') || null
        );

      // D1 batch and the Neon adapter both execute these statements atomically.
      await db.batch([updateStatement, auditStatement]);
      const updated = await db.prepare(profileSelect + ' WHERE p.id = ?').bind(current.id).first();
      const updatedRuntime = await getNativePracticeRuntime(db, updated);
      return c.json({ success: true, profile: normalizeArSourceProfile({ ...updated, ...updatedRuntime }) });
    });
}

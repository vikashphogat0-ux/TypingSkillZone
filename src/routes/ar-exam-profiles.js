import { assessArPracticeCompatibility, normalizeArSourceProfile } from '../ar-exam-profile-config.js';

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
const activeGroupFilter = "LOWER(CAST(g.is_active AS TEXT)) IN ('1','true','t')";

export function registerArExamProfileRoutes(app, { authMiddleware, adminMiddleware, zValidator, z }) {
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
      g.source_url, COUNT(gp.source_profile_id) AS profile_count
      FROM exam_popular_groups g
      LEFT JOIN exam_popular_group_profiles gp ON gp.group_id = g.id
      WHERE ${activeGroupFilter}
      GROUP BY g.id, g.source_group_slug, g.name, g.display_order, g.source_url
      ORDER BY g.display_order, g.name`).all();
    const group = String(c.req.query('group') || '').trim();
    const profileSql = `SELECT p.id, p.source_profile_slug AS slug, p.title, p.language,
      p.source_profile_url AS source_url, p.ar_practice_configuration,
      p.official_rules, p.guide_url, p.canonical_template_id, p.verification_status,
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
        const normalized = normalizeArSourceProfile(row);
        item = {
          id: normalized.id,
          // The catalogue SELECT aliases source_profile_slug/source_profile_url.
          // Preserve both aliased and canonical column names during normalization.
          slug: normalized.source_profile_slug || normalized.slug || row.slug || row.source_profile_slug,
          title: normalized.title,
          language: normalized.language,
          sourceUrl: normalized.source_profile_url || normalized.source_url || row.source_url || row.source_profile_url,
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
      source: 'AR Typing Platform',
      sourceUrl: 'https://www.artypingplatform.com/pages-home3/exams',
      groups: groupRows.results || [],
      profiles: selected,
      totalProfiles: profiles.length
    });
  });

  app.get('/api/source-profiles/:slug', async c => {
    const profile = await c.get('db').prepare(
      profileSelect + ' WHERE p.source_profile_slug = ?'
    ).bind(c.req.param('slug')).first();
    if (!profile) return c.json({ error: 'AR source profile not found.' }, 404);
    const memberships = await c.get('db').prepare(`SELECT g.source_group_slug AS slug, g.name
      FROM exam_popular_group_profiles gp
      JOIN exam_popular_groups g ON g.id = gp.group_id
      WHERE gp.source_profile_id = ? AND ${activeGroupFilter}
      ORDER BY g.display_order, gp.display_order`).bind(profile.id).all();
    const normalized = normalizeArSourceProfile(profile);
    return c.json({ success: true, profile: normalized, groups: memberships.results || [] });
  });

  app.get('/api/admin/ar-exam-profiles', authMiddleware, adminMiddleware, async c => {
    const db = c.get('db');
    const [groupRows, profileRows, templateRows] = await Promise.all([
      db.prepare('SELECT id, source_group_slug AS slug, name, display_order FROM exam_popular_groups ORDER BY display_order').all(),
      db.prepare(profileSelect + ' ORDER BY p.title').all(),
      db.prepare('SELECT id, slug, name, language, is_active FROM exam_templates ORDER BY name').all()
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
    const profiles = (profileRows.results || []).map(row => {
      const normalized = normalizeArSourceProfile(row);
      return { ...normalized, groups: byProfile.get(row.id) || [] };
    });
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

  app.patch('/api/admin/ar-exam-profiles/:slug', authMiddleware, adminMiddleware,
    zValidator('json', reviewSchema), async c => {
      const db = c.get('db');
      const slug = c.req.param('slug');
      const current = await db.prepare(profileSelect + ' WHERE p.source_profile_slug = ?').bind(slug).first();
      if (!current) return c.json({ error: 'AR source profile not found.' }, 404);
      const changes = c.req.valid('json');
      const next = {
        ...current,
        ar_practice_configuration: changes.arPracticeConfiguration ?? jsonObject(current.ar_practice_configuration),
        official_rules: changes.officialRules ?? jsonObject(current.official_rules),
        verification_status: changes.verificationStatus ?? current.verification_status,
        canonical_template_id: changes.canonicalTemplateId === undefined ? current.canonical_template_id : changes.canonicalTemplateId
      };
      const compatibility = assessArPracticeCompatibility(next);
      if (next.verification_status === 'verified' && compatibility.blockers.length) {
        return c.json({ error: 'This profile cannot be verified while practice-configuration blockers remain.', blockers: compatibility.blockers }, 409);
      }
      if (next.canonical_template_id) {
        if (next.verification_status !== 'verified' || compatibility.blockers.length) {
          return c.json({ error: 'A canonical template can only be linked after the source profile is verified and all blockers are resolved.', blockers: compatibility.blockers }, 409);
        }
        const template = await db.prepare('SELECT id, language, is_active FROM exam_templates WHERE id = ?').bind(next.canonical_template_id).first();
        if (!template) return c.json({ error: 'The selected canonical template does not exist.' }, 400);
        const templateIsActive = template.is_active === true || template.is_active === 1 || String(template.is_active).toLowerCase() === 'true';
        if (!templateIsActive) {
          return c.json({ error: 'The selected canonical template is inactive. Activate or create an approved template before linking this source profile.' }, 409);
        }
        const sourceLanguage = String(next.language || '').toLowerCase();
        const requiredLanguage = sourceLanguage.includes('english') ? 'en' : sourceLanguage.includes('hindi') ? 'hi' : null;
        if (!requiredLanguage || String(template.language || '').toLowerCase() !== requiredLanguage) {
          return c.json({ error: 'The selected canonical template language does not match the source profile language.' }, 409);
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
      return c.json({ success: true, profile: normalizeArSourceProfile(updated) });
    });
}

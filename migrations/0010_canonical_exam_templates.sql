-- Additive D1 migration: canonical template references for existing examinations.
-- Existing examinations remain the source of truth. Templates reference their exact
-- examination row; no examination rules, student profiles, results or AR profile links
-- are modified by this migration.
ALTER TABLE exam_templates ADD COLUMN duration_sec INTEGER NOT NULL DEFAULT 600;
ALTER TABLE exam_templates ADD COLUMN display_mode TEXT NOT NULL DEFAULT 'highlighted';
ALTER TABLE exam_templates ADD COLUMN backspace TEXT NOT NULL DEFAULT 'full';
ALTER TABLE exam_templates ADD COLUMN scoring TEXT NOT NULL DEFAULT '{}';
ALTER TABLE exam_templates ADD COLUMN description TEXT;
ALTER TABLE exam_templates ADD COLUMN passage_layout TEXT NOT NULL DEFAULT 'continuous';
ALTER TABLE exam_templates ADD COLUMN enter_key_policy TEXT NOT NULL DEFAULT 'newline';
ALTER TABLE exam_templates ADD COLUMN tab_key_policy TEXT NOT NULL DEFAULT 'blocked';
ALTER TABLE exam_templates ADD COLUMN font_size_pt REAL NOT NULL DEFAULT 12;
ALTER TABLE exam_templates ADD COLUMN passage_font_family TEXT NOT NULL DEFAULT 'system';
ALTER TABLE exam_templates ADD COLUMN passage_alignment TEXT NOT NULL DEFAULT 'left';
ALTER TABLE exam_templates ADD COLUMN passage_line_spacing REAL NOT NULL DEFAULT 1.5;
ALTER TABLE exam_templates ADD COLUMN passage_paragraph_spacing REAL NOT NULL DEFAULT 8;
ALTER TABLE exam_templates ADD COLUMN print_page_size TEXT NOT NULL DEFAULT 'A4';
ALTER TABLE exam_templates ADD COLUMN category TEXT;
ALTER TABLE exam_templates ADD COLUMN legacy_exam_id INTEGER REFERENCES examinations(id) ON DELETE SET NULL;
ALTER TABLE exam_templates ADD COLUMN created_at TEXT NOT NULL DEFAULT '';
ALTER TABLE exam_templates ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';

UPDATE exam_templates SET created_at = CURRENT_TIMESTAMP WHERE created_at = '';
UPDATE exam_templates SET updated_at = CURRENT_TIMESTAMP WHERE updated_at = '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_exam_templates_legacy_exam_id
  ON exam_templates(legacy_exam_id) WHERE legacy_exam_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_exam_templates_active_name
  ON exam_templates(is_active, name);

-- Create one active canonical template for each already-active English/Hindi exam.
-- These are references to existing live examination rows, not inferred AR profile
-- mappings. No exam_source_profiles row is linked or activated here.
INSERT INTO exam_templates (
  id, slug, name, language, is_active, duration_sec, display_mode, backspace, scoring,
  description, passage_layout, enter_key_policy, tab_key_policy, font_size_pt,
  passage_font_family, passage_alignment, passage_line_spacing, passage_paragraph_spacing,
  print_page_size, category, legacy_exam_id, created_at, updated_at
)
SELECT
  lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
    substr(hex(randomblob(2)), 2, 3) || '-a' ||
    substr(hex(randomblob(2)), 2, 3) || '-' || hex(randomblob(6))),
  lower(replace(e.code, '_', '-')) || '-' ||
    CASE WHEN lower(trim(e.language)) IN ('hindi', 'hi') THEN 'hi' ELSE 'en' END || '-canonical',
  e.name,
  CASE WHEN lower(trim(e.language)) IN ('hindi', 'hi') THEN 'hi' ELSE 'en' END,
  1,
  max(1, coalesce(e.duration_minutes, 10) * 60),
  'highlighted',
  CASE WHEN coalesce(e.backspace_allowed, 1) = 1 THEN 'full' ELSE 'disabled' END,
  json_object(
    'unit', 'words',
    'evaluationMode', coalesce(e.evaluation_mode, 'character'),
    'errorPenalty', coalesce(e.error_penalty, 1),
    'maxErrors', e.max_errors,
    'passingWpm', coalesce(e.passing_wpm, 30),
    'passingAccuracy', coalesce(e.passing_accuracy, 90),
    'keyboard', e.keyboard,
    'inputMode', coalesce(e.input_mode, 'paper-to-screen'),
    'backspaceAllowed', coalesce(e.backspace_allowed, 1),
    'deleteAllowed', coalesce(e.delete_allowed, 0),
    'arrowKeysAllowed', coalesce(e.arrow_keys_allowed, 0),
    'pasteDisabled', coalesce(e.paste_disabled, 1),
    'showErrorsLive', coalesce(e.show_errors_live, 1),
    'passageFormat', coalesce(e.passage_format, 'continuous')
  ),
  e.description,
  CASE WHEN e.passage_format IN ('continuous', 'paragraph', 'tabbed')
    THEN e.passage_format ELSE 'continuous' END,
  'newline',
  'blocked',
  12,
  'system',
  'left',
  1.5,
  8,
  'A4',
  'TypingSkillZone canonical examination',
  e.id,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM examinations e
WHERE lower(trim(e.status)) = 'active'
  AND lower(trim(e.language)) IN ('english', 'en', 'hindi', 'hi')
  AND NOT EXISTS (
    SELECT 1 FROM exam_templates t
    WHERE t.legacy_exam_id = e.id
       OR t.slug = lower(replace(e.code, '_', '-')) || '-' ||
         CASE WHEN lower(trim(e.language)) IN ('hindi', 'hi') THEN 'hi' ELSE 'en' END || '-canonical'
  );

-- Keep all examination catalogue records under TypingSkillZone identity.
-- Original source URLs and evidence notes remain stored privately for audit provenance.
-- No student, examination, passage, result, payment, subscription or authentication rows are changed.
UPDATE exam_popular_groups
SET source_platform = 'TypingSkillZone', updated_at = CURRENT_TIMESTAMP;
UPDATE exam_source_profiles
SET source_platform = 'TypingSkillZone', updated_at = CURRENT_TIMESTAMP;

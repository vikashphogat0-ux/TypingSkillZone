-- TypingSkillZone-branded Allahabad High Court practice profiles.
-- Additive catalogue/configuration change only. No passages, students or results are created or modified.
INSERT OR IGNORE INTO examinations (
  code, name, description, language, keyboard, duration_minutes, passing_wpm,
  passing_accuracy, evaluation_mode, error_penalty, max_errors, backspace_allowed,
  delete_allowed, arrow_keys_allowed, paste_disabled, show_errors_live,
  passage_format, input_mode, status, display_order, profile_configuration
) VALUES
(
  'AHC_JA_PA_EN',
  'AHC Group C - Junior Assistant / Paid Apprentice (English)',
  'TypingSkillZone AHC practice profile. 10 minutes, 300-word target, 30 net WPM, 25 marks; minimum 10 marks.',
  'English', 'English (layout not specified)', 10, 30, 0, 'word', 0, NULL,
  1, 0, 0, 1, 0, 'continuous', 'screen-to-screen', 'active', 9101,
  '{"ahc_typing_config":{"group":"AHC Group C","posts":["Junior Assistant","Paid Apprentice"],"language":"English","durationSeconds":600,"targetWords":300,"minimumNetWpm":30,"maximumMarks":25,"minimumMarks":10,"keyboardOptions":[],"passageFormats":["normal","continuous","paragraph","tabbed"],"wordHighlightingEnabled":false,"errorHighlightingEnabled":false,"autoScrollEnabled":false,"backspaceAllowed":true,"inputMode":"screen-to-screen","shorthandComponent":null}}'
),
(
  'AHC_JA_PA_HI_MANGAL',
  'AHC Group C - Junior Assistant / Paid Apprentice (Hindi - Mangal Inscript)',
  'TypingSkillZone AHC practice profile. 10 minutes, 250-word target, 25 net WPM, 25 marks; minimum 10 marks. Mangal Inscript only.',
  'Hindi', 'Mangal Inscript', 10, 25, 0, 'word', 0, NULL,
  1, 0, 0, 1, 0, 'continuous', 'screen-to-screen', 'active', 9102,
  '{"ahc_typing_config":{"group":"AHC Group C","posts":["Junior Assistant","Paid Apprentice"],"language":"Hindi","durationSeconds":600,"targetWords":250,"minimumNetWpm":25,"maximumMarks":25,"minimumMarks":10,"keyboardOptions":["Mangal Inscript"],"passageFormats":["normal","continuous","paragraph","tabbed"],"wordHighlightingEnabled":false,"errorHighlightingEnabled":false,"autoScrollEnabled":false,"backspaceAllowed":true,"inputMode":"screen-to-screen","shorthandComponent":null}}'
),
(
  'AHC_STENO_EN',
  'AHC Stenographer Grade III - Typing (English)',
  'TypingSkillZone AHC typing-practice component only. 10 minutes, 300-word target, 30 net WPM, 25 marks; shorthand component is a separate pending module.',
  'English', 'English (layout not specified)', 10, 30, 0, 'word', 0, NULL,
  1, 0, 0, 1, 0, 'continuous', 'screen-to-screen', 'active', 9103,
  '{"ahc_typing_config":{"group":"AHC Stenographer Grade III","posts":["Stenographer Grade III"],"language":"English","durationSeconds":600,"targetWords":300,"minimumNetWpm":30,"maximumMarks":25,"minimumMarks":10,"keyboardOptions":[],"passageFormats":["normal","continuous","paragraph","tabbed"],"wordHighlightingEnabled":false,"errorHighlightingEnabled":false,"autoScrollEnabled":false,"backspaceAllowed":true,"inputMode":"screen-to-screen","shorthandComponent":{"status":"pending","maximumMarks":50}}}'
),
(
  'AHC_STENO_HI_MANGAL',
  'AHC Stenographer Grade III - Typing (Hindi - Mangal Inscript)',
  'TypingSkillZone AHC typing-practice component only. 10 minutes, 250-word target, 25 net WPM, 25 marks; shorthand component is a separate pending module.',
  'Hindi', 'Mangal Inscript', 10, 25, 0, 'word', 0, NULL,
  1, 0, 0, 1, 0, 'continuous', 'screen-to-screen', 'active', 9104,
  '{"ahc_typing_config":{"group":"AHC Stenographer Grade III","posts":["Stenographer Grade III"],"language":"Hindi","durationSeconds":600,"targetWords":250,"minimumNetWpm":25,"maximumMarks":25,"minimumMarks":10,"keyboardOptions":["Mangal Inscript"],"passageFormats":["normal","continuous","paragraph","tabbed"],"wordHighlightingEnabled":false,"errorHighlightingEnabled":false,"autoScrollEnabled":false,"backspaceAllowed":true,"inputMode":"screen-to-screen","shorthandComponent":{"status":"pending","maximumMarks":50}}}'
),
(
  'AHC_RO_ARO_CA_EN',
  'AHC RO / ARO / Computer Assistant - English',
  'TypingSkillZone AHC practice profile. 20 minutes, 500-word target, 25 net WPM, 50 marks; minimum 25 marks.',
  'English', 'English (layout not specified)', 20, 25, 0, 'word', 0, NULL,
  1, 0, 0, 1, 0, 'continuous', 'screen-to-screen', 'active', 9105,
  '{"ahc_typing_config":{"group":"AHC High Court Cadre","posts":["Review Officer","Assistant Review Officer","Computer Assistant"],"language":"English","durationSeconds":1200,"targetWords":500,"minimumNetWpm":25,"maximumMarks":50,"minimumMarks":25,"keyboardOptions":[],"passageFormats":["normal","continuous","paragraph","tabbed"],"wordHighlightingEnabled":false,"errorHighlightingEnabled":false,"autoScrollEnabled":false,"backspaceAllowed":true,"inputMode":"screen-to-screen","shorthandComponent":null}}'
);

-- Existing AHC source-catalogue records are aligned to the TypingSkillZone practice
-- specification. This is a practice-configuration verification, not an official
-- recruitment endorsement. The official_rules JSON remains separate and unchanged.
UPDATE exam_source_profiles
SET
  title = 'TypingSkillZone AHC Group C / Stenographer Typing Practice (English)',
  ar_practice_configuration = '{"duration":"00:10:00","passage_quantity":300,"passage_unit":"words","scoring_unit":"words","display_mode":"unhighlighted","keyboard_layout_and_font":"English keyboard layout not specifically prescribed in this TypingSkillZone practice configuration.","backspace_rule":"full","scoring_formula":"Marks = maximum marks - ((wrong words + omitted words) * maximum marks / actual passage words).","marks_based":true,"maximum_marks":25,"minimum_marks":10,"target_words":300,"target_speed_wpm":30,"minimum_net_wpm":30,"input_mode":"screen-to-screen","error_limit_percentage":null,"error_relaxation_policy":"No automatic error relaxation is specified; each wrong or omitted word attracts the configured word-level marks deduction.","full_half_ignored_errors":"Not used; AHC practice scoring applies one word-level deduction per wrong or omitted word.","passage_format":"normal, continuous, paragraph or tabbed","passage_formats":["normal","continuous","paragraph","tabbed"],"paragraphs_enabled":true,"retyping_required":false,"stenography_component":"Pending separate shorthand timing, speed and transcription rules; only typing is active."}',
  verification_status = 'provisional',
  source_notes = json_patch(COALESCE(source_notes, '{}'), '{"practice_brand":"TypingSkillZone","practice_configuration_status":"verified","practice_configuration_note":"Custom TypingSkillZone AHC practice settings; not an official endorsement or a claim that every setting is mandated by the High Court.","native_profile_codes":["AHC_JA_PA_EN","AHC_STENO_EN"],"practice_posts":["Junior Assistant","Paid Apprentice","Stenographer Grade III"],"stenography_component":"Pending separate shorthand timing, speed and transcription rules; only typing is active."}'),
  updated_at = datetime('now')
WHERE source_profile_slug = 'allahabad-high-court-english-typing-ahc';

UPDATE exam_source_profiles
SET
  title = 'TypingSkillZone AHC Group C / Stenographer Typing Practice (Hindi - Mangal Inscript)',
  ar_practice_configuration = '{"duration":"00:10:00","passage_quantity":250,"passage_unit":"words","scoring_unit":"words","display_mode":"unhighlighted","keyboard_layout_and_font":"Mangal Unicode font with Mangal Inscript keyboard layout only.","backspace_rule":"full","scoring_formula":"Marks = maximum marks - ((wrong words + omitted words) * maximum marks / actual passage words).","marks_based":true,"maximum_marks":25,"minimum_marks":10,"target_words":250,"target_speed_wpm":25,"minimum_net_wpm":25,"input_mode":"screen-to-screen","error_limit_percentage":null,"error_relaxation_policy":"No automatic error relaxation is specified; each wrong or omitted word attracts the configured word-level marks deduction.","full_half_ignored_errors":"Not used; AHC practice scoring applies one word-level deduction per wrong or omitted word.","passage_format":"normal, continuous, paragraph or tabbed","passage_formats":["normal","continuous","paragraph","tabbed"],"paragraphs_enabled":true,"retyping_required":false,"stenography_component":"Pending separate shorthand timing, speed and transcription rules; only typing is active."}',
  verification_status = 'provisional',
  source_notes = json_patch(COALESCE(source_notes, '{}'), '{"practice_brand":"TypingSkillZone","practice_configuration_status":"verified","practice_configuration_note":"Custom TypingSkillZone AHC practice settings; Mangal Inscript only. Not an official endorsement.","native_profile_codes":["AHC_JA_PA_HI_MANGAL","AHC_STENO_HI_MANGAL"],"practice_posts":["Junior Assistant","Paid Apprentice","Stenographer Grade III"],"stenography_component":"Pending separate shorthand timing, speed and transcription rules; only typing is active."}'),
  updated_at = datetime('now')
WHERE source_profile_slug = 'allahabad-high-court-hindi-typing-ahc';

UPDATE exam_source_profiles
SET
  title = 'TypingSkillZone AHC RO / ARO / Computer Assistant Typing Practice (English)',
  ar_practice_configuration = '{"duration":"00:20:00","passage_quantity":500,"passage_unit":"words","scoring_unit":"words","display_mode":"unhighlighted","keyboard_layout_and_font":"English keyboard layout not specifically prescribed in this TypingSkillZone practice configuration.","backspace_rule":"full","scoring_formula":"Marks = maximum marks - ((wrong words + omitted words) * maximum marks / actual passage words).","marks_based":true,"maximum_marks":50,"minimum_marks":25,"target_words":500,"target_speed_wpm":25,"minimum_net_wpm":25,"input_mode":"screen-to-screen","error_limit_percentage":null,"error_relaxation_policy":"No automatic error relaxation is specified; each wrong or omitted word attracts the configured word-level marks deduction.","full_half_ignored_errors":"Not used; AHC practice scoring applies one word-level deduction per wrong or omitted word.","passage_format":"normal, continuous, paragraph or tabbed","passage_formats":["normal","continuous","paragraph","tabbed"],"paragraphs_enabled":true,"retyping_required":false,"stenography_component":"Pending separate shorthand timing, speed and transcription rules; only typing is active."}',
  verification_status = 'provisional',
  source_notes = json_patch(COALESCE(source_notes, '{}'), '{"practice_brand":"TypingSkillZone","practice_configuration_status":"verified","practice_configuration_note":"Custom TypingSkillZone AHC practice settings; not an official endorsement or a claim that every setting is mandated by the High Court.","native_profile_codes":["AHC_RO_ARO_CA_EN"],"practice_posts":["Review Officer","Assistant Review Officer","Computer Assistant"]}'),
  updated_at = datetime('now')
WHERE source_profile_slug = 'allahabad-high-court-ro-aro-english-typing-ahc';

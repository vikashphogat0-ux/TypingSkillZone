-- Final document-scoped exam catalogue.
-- The only active groups are AIIMS CRE, Allahabad High Court, CAPF HCM,
-- Delhi Police HCM, SSC CHSL/CGL, RRB NTPC and UP Police.
-- Historical attempts/results are retained; out-of-scope exam rows are deactivated, not deleted.

-- Separate AHC RO/ARO and Computer Assistant because the supplied rules list them as
-- distinct native profiles even though their timing, speed and marks formula match.
INSERT INTO examinations (
  code, name, description, language, keyboard, duration_minutes, passing_wpm,
  passing_accuracy, evaluation_mode, error_penalty, max_errors, backspace_allowed,
  delete_allowed, arrow_keys_allowed, paste_disabled, show_errors_live,
  passage_format, input_mode, status, display_order, profile_configuration
) VALUES
('AHC_RO_ARO_EN','Allahabad High Court RO/ARO English','AHC Review Officer and Assistant Review Officer English computer knowledge typing component; 20 minutes, 25 WPM and 50 marks','English','English (US)',20,25,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',5001,'{"ahc_typing_config":{"durationSeconds":1200,"targetWords":500,"minimumNetWpm":25,"maximumMarks":50,"minimumMarks":25,"keyboardOptions":[],"passageFormats":["normal","continuous","paragraph","tabbed"],"inputMode":"screen-to-screen"}}'),
('AHC_COMPUTER_ASSISTANT_EN','Allahabad High Court Computer Assistant English','AHC Computer Assistant English computer knowledge typing component; 20 minutes, 25 WPM and 50 marks','English','English (US)',20,25,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',5002,'{"ahc_typing_config":{"durationSeconds":1200,"targetWords":500,"minimumNetWpm":25,"maximumMarks":50,"minimumMarks":25,"keyboardOptions":[],"passageFormats":["normal","continuous","paragraph","tabbed"],"inputMode":"screen-to-screen"}}')
ON CONFLICT(code) DO UPDATE SET
  name = excluded.name,
  description = excluded.description,
  language = excluded.language,
  keyboard = excluded.keyboard,
  duration_minutes = excluded.duration_minutes,
  passing_wpm = excluded.passing_wpm,
  passing_accuracy = excluded.passing_accuracy,
  evaluation_mode = excluded.evaluation_mode,
  backspace_allowed = excluded.backspace_allowed,
  delete_allowed = excluded.delete_allowed,
  arrow_keys_allowed = excluded.arrow_keys_allowed,
  paste_disabled = excluded.paste_disabled,
  show_errors_live = excluded.show_errors_live,
  passage_format = excluded.passage_format,
  input_mode = excluded.input_mode,
  status = 'active',
  profile_configuration = excluded.profile_configuration;

INSERT INTO examinations (
  code, name, description, language, keyboard, duration_minutes, passing_wpm,
  passing_accuracy, evaluation_mode, error_penalty, max_errors, backspace_allowed,
  delete_allowed, arrow_keys_allowed, paste_disabled, show_errors_live,
  passage_format, input_mode, status, display_order, profile_configuration
) VALUES
('CAPF_DIRECT_2024_AR_HAV_CLERK_EN','Assam Rifles Havildar (Clerk) English','CAPF direct recruitment 2024 Assam Rifles Havildar (Clerk) English typing skill test','English','English (US)',10,35,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',6001,'{"native_exam_profile":"CAPF_DIRECT_2024_AR_HAV_CLERK_EN","profile_version":1,"cycle":"CAPF Direct Recruitment 2024","family":"CAPF","force":"AR","post":"Havildar (Clerk)"}'),
('CAPF_DIRECT_2024_AR_HAV_CLERK_HI','Assam Rifles Havildar (Clerk) Hindi','CAPF direct recruitment 2024 Assam Rifles Havildar (Clerk) Hindi typing skill test','Hindi','Mangal InScript',10,30,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',6002,'{"native_exam_profile":"CAPF_DIRECT_2024_AR_HAV_CLERK_HI","profile_version":1,"cycle":"CAPF Direct Recruitment 2024","family":"CAPF","force":"AR","post":"Havildar (Clerk)"}'),
('CAPF_JOINT_HCM_EN','CAPF Joint HCM English','Joint CAPF Head Constable Ministerial English typing skill test using the BSF nodal-engine preset','English','English (US)',10,35,0,'word',0,NULL,0,0,0,1,0,'continuous','screen-to-screen','active',6003,'{"native_exam_profile":"CAPF_JOINT_HCM_EN","profile_version":1,"cycle":"CAPF Joint HCM","family":"CAPF","force":"CAPF Joint","backspace_allowed":false,"half_mistakes":false,"error_allowance_percentage":5,"excess_error_penalty_words":10}'),
('CAPF_JOINT_HCM_HI','CAPF Joint HCM Hindi','Joint CAPF Head Constable Ministerial Hindi typing skill test using the BSF nodal-engine preset','Hindi','Mangal InScript',10,30,0,'word',0,NULL,0,0,0,1,0,'continuous','screen-to-screen','active',6004,'{"native_exam_profile":"CAPF_JOINT_HCM_HI","profile_version":1,"cycle":"CAPF Joint HCM","family":"CAPF","force":"CAPF Joint","backspace_allowed":false,"half_mistakes":false,"error_allowance_percentage":5,"excess_error_penalty_words":10}'),
('UP_POLICE_COMPUTER_OPERATOR_EN','UP Police Computer Operator Grade A English','UPPRPB Computer Operator Grade A English typing test; 15 minutes, 30 WPM and 85 percent accuracy','English','English (US)',15,30,85,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',7001,'{"up_police_typing_config":{"durationSeconds":900,"minimumNetWpm":30,"accuracyThreshold":85,"targetWords":500,"inputMode":"screen-to-screen"}}'),
('UP_POLICE_COMPUTER_OPERATOR_HI','UP Police Computer Operator Grade A Hindi','UPPRPB Computer Operator Grade A Hindi typing test; Unicode Inscript, 15 minutes, 25 WPM and 85 percent accuracy','Hindi','Unicode Inscript',15,25,85,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',7002,'{"up_police_typing_config":{"durationSeconds":900,"minimumNetWpm":25,"accuracyThreshold":85,"targetWords":400,"keyboardOptions":["Unicode Inscript"],"inputMode":"screen-to-screen"}}'),
('UP_POLICE_SI_CONFIDENTIAL_EN','UP Police Sub Inspector Confidential English','UPPRPB Sub Inspector Confidential English typing test; 15 minutes, 30 WPM and 85 percent accuracy','English','English (US)',15,30,85,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',7003,'{"up_police_typing_config":{"durationSeconds":900,"minimumNetWpm":30,"accuracyThreshold":85,"targetWords":500,"inputMode":"screen-to-screen","separateAssessment":{"type":"Hindi shorthand","minimumWpm":80,"includedInTypingScore":false}}}'),
('UP_POLICE_SI_CONFIDENTIAL_HI','UP Police Sub Inspector Confidential Hindi','UPPRPB Sub Inspector Confidential Hindi typing test; Unicode Inscript, 15 minutes, 25 WPM and 85 percent accuracy','Hindi','Unicode Inscript',15,25,85,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',7004,'{"up_police_typing_config":{"durationSeconds":900,"minimumNetWpm":25,"accuracyThreshold":85,"targetWords":400,"keyboardOptions":["Unicode Inscript"],"inputMode":"screen-to-screen","separateAssessment":{"type":"Hindi shorthand","minimumWpm":80,"includedInTypingScore":false}}}'),
('UP_POLICE_ASI_CLERK_EN','UP Police Assistant Sub Inspector Clerk English','UPPRPB Assistant Sub Inspector Clerk English typing test; 15 minutes, 30 WPM and 85 percent accuracy','English','English (US)',15,30,85,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',7005,'{"up_police_typing_config":{"durationSeconds":900,"minimumNetWpm":30,"accuracyThreshold":85,"targetWords":500,"inputMode":"screen-to-screen"}}'),
('UP_POLICE_ASI_CLERK_HI','UP Police Assistant Sub Inspector Clerk Hindi','UPPRPB Assistant Sub Inspector Clerk Hindi typing test; Unicode Inscript, 15 minutes, 25 WPM and 85 percent accuracy','Hindi','Unicode Inscript',15,25,85,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',7006,'{"up_police_typing_config":{"durationSeconds":900,"minimumNetWpm":25,"accuracyThreshold":85,"targetWords":400,"keyboardOptions":["Unicode Inscript"],"inputMode":"screen-to-screen"}}'),
('UP_POLICE_ASI_ACCOUNTANT_HI','UP Police Assistant Sub Inspector Accounts Hindi','UPPRPB Assistant Sub Inspector Accounts Hindi typing test; Unicode Inscript, 15 minutes, 15 WPM and 85 percent accuracy','Hindi','Unicode Inscript',15,15,85,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',7007,'{"up_police_typing_config":{"durationSeconds":900,"minimumNetWpm":15,"accuracyThreshold":85,"targetWords":400,"keyboardOptions":["Unicode Inscript"],"inputMode":"screen-to-screen"}}')
ON CONFLICT(code) DO UPDATE SET
  name = excluded.name,
  description = excluded.description,
  language = excluded.language,
  keyboard = excluded.keyboard,
  duration_minutes = excluded.duration_minutes,
  passing_wpm = excluded.passing_wpm,
  passing_accuracy = excluded.passing_accuracy,
  evaluation_mode = excluded.evaluation_mode,
  backspace_allowed = excluded.backspace_allowed,
  delete_allowed = excluded.delete_allowed,
  arrow_keys_allowed = excluded.arrow_keys_allowed,
  paste_disabled = excluded.paste_disabled,
  show_errors_live = excluded.show_errors_live,
  passage_format = excluded.passage_format,
  input_mode = excluded.input_mode,
  status = 'active',
  profile_configuration = excluded.profile_configuration;

-- Apply the standalone CAPF force-specific simulator presets supplied in the rules document.
-- The common 2024 notice verifies speed, duration and the 5%/10-word rule; editing and
-- presentation differences below are simulator presets and must not be represented as
-- universally mandated by the common notice.
UPDATE examinations SET
  input_mode = 'paper-to-screen', backspace_allowed = 0, delete_allowed = 0, arrow_keys_allowed = 0,
  keyboard = CASE WHEN language = 'Hindi' THEN 'Mangal InScript' ELSE 'English (US)' END,
  status = 'active'
WHERE code IN ('CAPF_DIRECT_2024_BSF_HCM_EN','CAPF_DIRECT_2024_BSF_HCM_HI',
               'CAPF_DIRECT_2024_CRPF_HCM_EN','CAPF_DIRECT_2024_CRPF_HCM_HI');

UPDATE examinations SET
  input_mode = 'screen-to-screen', backspace_allowed = 1, delete_allowed = 1, arrow_keys_allowed = 1,
  keyboard = CASE WHEN language = 'Hindi' THEN 'Mangal InScript' ELSE 'English (US)' END,
  status = 'active'
WHERE code IN ('CAPF_DIRECT_2024_CISF_HCM_EN','CAPF_DIRECT_2024_CISF_HCM_HI',
               'CAPF_DIRECT_2024_SSB_HCM_EN','CAPF_DIRECT_2024_SSB_HCM_HI');

UPDATE examinations SET
  input_mode = 'screen-to-screen', backspace_allowed = 1, delete_allowed = 0, arrow_keys_allowed = 0,
  keyboard = CASE WHEN language = 'Hindi' THEN 'Mangal InScript' ELSE 'English (US)' END,
  status = 'active'
WHERE code IN ('CAPF_DIRECT_2024_ITBP_HCM_EN','CAPF_DIRECT_2024_ITBP_HCM_HI');

-- Reactivate only the profile codes whose rules are represented in the supplied document.
UPDATE examinations SET status = 'active'
WHERE code IN (
  'AIIMS_CRE_LDC_UDC_JAA_SAA_EN',
  'AIIMS_CRE_LDC_UDC_JAA_SAA_HI',
  'AIIMS_CRE_DEO_GRADE_A_EN',
  'AHC_JA_PA_EN','AHC_JA_PA_HI_MANGAL','AHC_STENO_EN','AHC_STENO_HI_MANGAL','AHC_RO_ARO_EN','AHC_COMPUTER_ASSISTANT_EN',
  'DELHI_POLICE_HCM_EN','DELHI_POLICE_HCM_HI',
  'SSC_CHSL_2026_LDC_JSA_EN','SSC_CHSL_2026_LDC_JSA_HI',
  'SSC_CHSL_2026_DEO_EN','SSC_CHSL_2026_DEO_A_EN','SSC_CGL_2026_DEST_EN',
  'SSC_CHSL_2025_LDC_JSA_EN','SSC_CHSL_2025_LDC_JSA_HI','SSC_CHSL_2025_DEO_EN','SSC_CHSL_2025_DEO_A_EN',
  'RRB_NTPC_2025_CEN06_CBTST_EN','RRB_NTPC_2025_CEN06_CBTST_HI',
  'RRB_NTPC_2025_CEN07_CBTST_EN','RRB_NTPC_2025_CEN07_CBTST_HI',
  'CAPF_DIRECT_2024_BSF_HCM_EN','CAPF_DIRECT_2024_BSF_HCM_HI',
  'CAPF_DIRECT_2024_CRPF_HCM_EN','CAPF_DIRECT_2024_CRPF_HCM_HI',
  'CAPF_DIRECT_2024_CISF_HCM_EN','CAPF_DIRECT_2024_CISF_HCM_HI',
  'CAPF_DIRECT_2024_ITBP_HCM_EN','CAPF_DIRECT_2024_ITBP_HCM_HI',
  'CAPF_DIRECT_2024_SSB_HCM_EN','CAPF_DIRECT_2024_SSB_HCM_HI',
  'CAPF_DIRECT_2024_AR_HAV_CLERK_EN','CAPF_DIRECT_2024_AR_HAV_CLERK_HI',
  'CAPF_JOINT_HCM_EN','CAPF_JOINT_HCM_HI',
  'UP_POLICE_COMPUTER_OPERATOR_EN','UP_POLICE_COMPUTER_OPERATOR_HI',
  'UP_POLICE_SI_CONFIDENTIAL_EN','UP_POLICE_SI_CONFIDENTIAL_HI',
  'UP_POLICE_ASI_CLERK_EN','UP_POLICE_ASI_CLERK_HI','UP_POLICE_ASI_ACCOUNTANT_HI'
);

-- Deactivate every exam profile outside the exact approved document scope.
-- Do not delete examination rows or any associated passages, sessions, transcripts or results.
UPDATE examinations SET status = 'inactive'
WHERE code NOT IN (
  'AIIMS_CRE_LDC_UDC_JAA_SAA_EN',
  'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL',
  'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI',
  'AIIMS_CRE_LDC_UDC_JAA_SAA_HI',
  'AIIMS_CRE_DEO_GRADE_A_EN',
  'AHC_JA_PA_EN','AHC_JA_PA_HI_MANGAL','AHC_STENO_EN','AHC_STENO_HI_MANGAL','AHC_RO_ARO_CA_EN',
  'DELHI_POLICE_HCM_EN','DELHI_POLICE_HCM_HI',
  'SSC_CHSL_2026_LDC_JSA_EN','SSC_CHSL_2026_LDC_JSA_HI',
  'SSC_CHSL_2026_DEO_EN','SSC_CHSL_2026_DEO_A_EN','SSC_CGL_2026_DEST_EN',
  'SSC_CHSL_2025_LDC_JSA_EN','SSC_CHSL_2025_LDC_JSA_HI','SSC_CHSL_2025_DEO_EN','SSC_CHSL_2025_DEO_A_EN',
  'RRB_NTPC_2025_CEN06_CBTST_EN','RRB_NTPC_2025_CEN06_CBTST_HI',
  'RRB_NTPC_2025_CEN07_CBTST_EN','RRB_NTPC_2025_CEN07_CBTST_HI',
  'CAPF_DIRECT_2024_BSF_HCM_EN','CAPF_DIRECT_2024_BSF_HCM_HI',
  'CAPF_DIRECT_2024_CRPF_HCM_EN','CAPF_DIRECT_2024_CRPF_HCM_HI',
  'CAPF_DIRECT_2024_CISF_HCM_EN','CAPF_DIRECT_2024_CISF_HCM_HI',
  'CAPF_DIRECT_2024_ITBP_HCM_EN','CAPF_DIRECT_2024_ITBP_HCM_HI',
  'CAPF_DIRECT_2024_SSB_HCM_EN','CAPF_DIRECT_2024_SSB_HCM_HI',
  'CAPF_DIRECT_2024_AR_HAV_CLERK_EN','CAPF_DIRECT_2024_AR_HAV_CLERK_HI',
  'CAPF_JOINT_HCM_EN','CAPF_JOINT_HCM_HI',
  'UP_POLICE_COMPUTER_OPERATOR_EN','UP_POLICE_COMPUTER_OPERATOR_HI',
  'UP_POLICE_SI_CONFIDENTIAL_EN','UP_POLICE_SI_CONFIDENTIAL_HI',
  'UP_POLICE_ASI_CLERK_EN','UP_POLICE_ASI_CLERK_HI','UP_POLICE_ASI_ACCOUNTANT_HI'
);

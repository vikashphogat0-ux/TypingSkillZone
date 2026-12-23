-- Scoped exam-profile seed: SSC CHSL/CGL, Delhi Police AWO/TPO, RRB NTPC and CAPF HC(M).
-- Delhi Police HCM already has a dedicated configuration and is not duplicated.
-- Adds cycle-specific catalogue records and deactivates historical/unavailable profile rows.
-- Existing passages, attempts, transcripts and saved results are not deleted or rewritten.
INSERT INTO examinations (
  code, name, description, language, keyboard, duration_minutes, passing_wpm,
  passing_accuracy, evaluation_mode, error_penalty, max_errors, backspace_allowed,
  delete_allowed, arrow_keys_allowed, paste_disabled, show_errors_live,
  passage_format, input_mode, status, display_order, profile_configuration
) VALUES
('SSC_CHSL_2025_LDC_JSA_EN','SSC CHSL LDC/JSA English','SSC CHSL 2025 English typing skill test','English','English (US)',10,35,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',1,'{"native_exam_profile":"SSC_CHSL_2025_LDC_JSA_EN","profile_version":1,"cycle":"CHSLE 2025","family":"SSC"}'),
('SSC_CHSL_2025_LDC_JSA_HI','SSC CHSL LDC/JSA Hindi','SSC CHSL 2025 Hindi typing skill test','Hindi','Mangal InScript',10,30,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',2,'{"native_exam_profile":"SSC_CHSL_2025_LDC_JSA_HI","profile_version":1,"cycle":"CHSLE 2025","family":"SSC"}'),
('SSC_CHSL_2025_DEO_A_EN','SSC CHSL DEO Grade A English','SSC CHSL 2025 DEO Grade A data entry skill test','English','English (US)',15,0,0,'character',0,NULL,1,1,1,1,0,'continuous','paper-to-screen','active',3,'{"native_exam_profile":"SSC_CHSL_2025_DEO_A_EN","profile_version":1,"cycle":"CHSLE 2025","family":"SSC"}'),
('RRB_NTPC_2024_CBTST_EN','RRB NTPC CBTST English','RRB NTPC 2024 English typing skill test','English','English (US)',10,30,0,'word',0,NULL,0,0,0,1,0,'continuous','screen-to-screen','active',4,'{"native_exam_profile":"RRB_NTPC_2024_CBTST_EN","profile_version":1,"cycle":"CEN 05/2024 and CEN 06/2024","family":"RAILWAY"}'),
('RRB_NTPC_2024_CBTST_HI','RRB NTPC CBTST Hindi','RRB NTPC 2024 Hindi typing skill test','Hindi','Mangal',10,25,0,'word',0,NULL,0,0,0,1,0,'continuous','screen-to-screen','active',5,'{"native_exam_profile":"RRB_NTPC_2024_CBTST_HI","profile_version":1,"cycle":"CEN 05/2024 and CEN 06/2024","family":"RAILWAY"}'),
('CAPF_LDCE_2024_CRPF_HCM_EN','CRPF HC(M) LDCE English','CAPF LDCE 2024 CRPF Head Constable Ministerial English typing test','English','English (US)',10,35,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',6,'{"native_exam_profile":"CAPF_LDCE_2024_CRPF_HCM_EN","profile_version":1,"cycle":"CAPF LDCE 2024","family":"CAPF","force":"CRPF"}'),
('CAPF_LDCE_2024_CRPF_HCM_HI','CRPF HC(M) LDCE Hindi','CAPF LDCE 2024 CRPF Head Constable Ministerial Hindi typing test','Hindi','Mangal InScript',10,30,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',7,'{"native_exam_profile":"CAPF_LDCE_2024_CRPF_HCM_HI","profile_version":1,"cycle":"CAPF LDCE 2024","family":"CAPF","force":"CRPF"}'),
('CAPF_LDCE_2024_BSF_HCM_EN','BSF HC(M) LDCE English','CAPF LDCE 2024 BSF Head Constable Ministerial English typing test','English','English (US)',10,35,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',8,'{"native_exam_profile":"CAPF_LDCE_2024_BSF_HCM_EN","profile_version":1,"cycle":"CAPF LDCE 2024","family":"CAPF","force":"BSF"}'),
('CAPF_LDCE_2024_BSF_HCM_HI','BSF HC(M) LDCE Hindi','CAPF LDCE 2024 BSF Head Constable Ministerial Hindi typing test','Hindi','Mangal InScript',10,30,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',9,'{"native_exam_profile":"CAPF_LDCE_2024_BSF_HCM_HI","profile_version":1,"cycle":"CAPF LDCE 2024","family":"CAPF","force":"BSF"}'),
('CAPF_LDCE_2024_CISF_HCM_EN','CISF HC(M) LDCE English','CAPF LDCE 2024 CISF Head Constable Ministerial English typing test','English','English (US)',10,35,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',10,'{"native_exam_profile":"CAPF_LDCE_2024_CISF_HCM_EN","profile_version":1,"cycle":"CAPF LDCE 2024","family":"CAPF","force":"CISF"}'),
('CAPF_LDCE_2024_CISF_HCM_HI','CISF HC(M) LDCE Hindi','CAPF LDCE 2024 CISF Head Constable Ministerial Hindi typing test','Hindi','Mangal InScript',10,30,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',11,'{"native_exam_profile":"CAPF_LDCE_2024_CISF_HCM_HI","profile_version":1,"cycle":"CAPF LDCE 2024","family":"CAPF","force":"CISF"}'),
('CAPF_LDCE_2024_ITBP_HCM_EN','ITBP HC(M) LDCE English','CAPF LDCE 2024 ITBP Head Constable Ministerial English typing test','English','English (US)',10,35,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',12,'{"native_exam_profile":"CAPF_LDCE_2024_ITBP_HCM_EN","profile_version":1,"cycle":"CAPF LDCE 2024","family":"CAPF","force":"ITBP"}'),
('CAPF_LDCE_2024_ITBP_HCM_HI','ITBP HC(M) LDCE Hindi','CAPF LDCE 2024 ITBP Head Constable Ministerial Hindi typing test','Hindi','Mangal InScript',10,30,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',13,'{"native_exam_profile":"CAPF_LDCE_2024_ITBP_HCM_HI","profile_version":1,"cycle":"CAPF LDCE 2024","family":"CAPF","force":"ITBP"}'),
('CAPF_LDCE_2024_SSB_HCM_EN','SSB HC(M) LDCE English','CAPF LDCE 2024 SSB Head Constable Ministerial English typing test','English','English (US)',10,35,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',14,'{"native_exam_profile":"CAPF_LDCE_2024_SSB_HCM_EN","profile_version":1,"cycle":"CAPF LDCE 2024","family":"CAPF","force":"SSB","vacancy_note":"No SSB HC(M) vacancies were listed in the 2024 LDCE notice."}'),
('CAPF_LDCE_2024_SSB_HCM_HI','SSB HC(M) LDCE Hindi','CAPF LDCE 2024 SSB Head Constable Ministerial Hindi typing test','Hindi','Mangal InScript',10,30,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',15,'{"native_exam_profile":"CAPF_LDCE_2024_SSB_HCM_HI","profile_version":1,"cycle":"CAPF LDCE 2024","family":"CAPF","force":"SSB","vacancy_note":"No SSB HC(M) vacancies were listed in the 2024 LDCE notice."}'),
('CAPF_DIRECT_2023_CRPF_HCM_EN','CRPF HC(M) Direct English','CRPF 2023 direct recruitment Head Constable Ministerial English typing test','English','English (US)',10,35,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',16,'{"native_exam_profile":"CAPF_DIRECT_2023_CRPF_HCM_EN","profile_version":1,"cycle":"CRPF Direct Recruitment 2023","family":"CAPF","force":"CRPF"}'),
('CAPF_DIRECT_2023_CRPF_HCM_HI','CRPF HC(M) Direct Hindi','CRPF 2023 direct recruitment Head Constable Ministerial Hindi typing test','Hindi','Remington GAIL',10,30,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',17,'{"native_exam_profile":"CAPF_DIRECT_2023_CRPF_HCM_HI","profile_version":1,"cycle":"CRPF Direct Recruitment 2023","family":"CAPF","force":"CRPF"}'),
('SSC_CHSL_2025_DEO_EN','SSC CHSL DEO English','SSC CHSL 2025 DEO standard English data entry skill test','English','English (US)',15,0,0,'character',0,NULL,1,1,1,1,0,'continuous','paper-to-screen','active',18,'{"native_exam_profile":"SSC_CHSL_2025_DEO_EN","profile_version":1,"cycle":"CHSLE 2025","family":"SSC"}'),
('SSC_CHSL_2026_LDC_JSA_EN','SSC CHSL 2026 LDC/JSA English','SSC CHSL 2026 English typing test','English','English (US)',10,35,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',19,'{"native_exam_profile":"SSC_CHSL_2026_LDC_JSA_EN","profile_version":1,"cycle":"CHSLE 2026","family":"SSC","minimum_kph":10500,"scribe_duration_seconds":900}'),
('SSC_CHSL_2026_LDC_JSA_HI','SSC CHSL 2026 LDC/JSA Hindi','SSC CHSL 2026 Hindi typing test — Mangal font only','Hindi','Mangal',10,30,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',20,'{"native_exam_profile":"SSC_CHSL_2026_LDC_JSA_HI","profile_version":1,"cycle":"CHSLE 2026","family":"SSC","minimum_kph":9000,"keyboard":"Mangal","scribe_duration_seconds":900}'),
('SSC_CHSL_2026_DEO_EN','SSC CHSL 2026 DEO English','SSC CHSL 2026 DEO standard 8,000 KDPH skill test','English','English (US)',15,0,0,'character',0,NULL,1,1,1,1,0,'continuous','paper-to-screen','active',21,'{"native_exam_profile":"SSC_CHSL_2026_DEO_EN","profile_version":1,"cycle":"CHSLE 2026","family":"SSC","minimum_kph":8000,"target_passage_keystrokes":{"min":2000,"max":2200},"scribe_duration_seconds":1200}'),
('SSC_CHSL_2026_DEO_A_EN','SSC CHSL 2026 DEO Grade A English','SSC CHSL 2026 DEO Grade A 15,000 KDPH skill test','English','English (US)',15,0,0,'character',0,NULL,1,1,1,1,0,'continuous','paper-to-screen','active',22,'{"native_exam_profile":"SSC_CHSL_2026_DEO_A_EN","profile_version":1,"cycle":"CHSLE 2026","family":"SSC","minimum_kph":15000,"target_passage_keystrokes":{"min":3700,"max":4000},"scribe_duration_seconds":1200}'),
('RRB_NTPC_2025_CBTST_EN','RRB NTPC 2025 CBTST English','RRB NTPC CEN 06/2025 and 07/2025 English typing skill test','English','English (US)',10,30,0,'word',0,NULL,0,0,0,1,0,'continuous','screen-to-screen','active',23,'{"native_exam_profile":"RRB_NTPC_2025_CBTST_EN","profile_version":1,"cycle":"CEN 06/2025 and CEN 07/2025","family":"RAILWAY","minimum_words":300,"warmup_seconds":60,"break_seconds":300,"retype_allowed":true}'),
('RRB_NTPC_2025_CBTST_HI','RRB NTPC 2025 CBTST Hindi','RRB NTPC CEN 06/2025 and 07/2025 Hindi typing skill test','Hindi','Mangal',10,25,0,'word',0,NULL,0,0,0,1,0,'continuous','screen-to-screen','active',24,'{"native_exam_profile":"RRB_NTPC_2025_CBTST_HI","profile_version":1,"cycle":"CEN 06/2025 and CEN 07/2025","family":"RAILWAY","minimum_words":250,"warmup_seconds":60,"break_seconds":300,"retype_allowed":true,"keyboard_options":["Kruti Dev","Mangal"]}'),
('CAPF_DIRECT_2024_BSF_HCM_EN','BSF Head Constable (Ministerial) English','CAPF 2024 direct recruitment BSF Head Constable (Ministerial) English typing skill test','English','English (US)',10,35,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',29,'{"native_exam_profile":"CAPF_DIRECT_2024_BSF_HCM_EN","profile_version":1,"cycle":"CAPF Direct Recruitment 2024","family":"CAPF","force":"BSF","post":"Head Constable (Ministerial)","keyboard_policy":"English keyboard"}'),
('CAPF_DIRECT_2024_BSF_HCM_HI','BSF Head Constable (Ministerial) Hindi','CAPF 2024 direct recruitment BSF Head Constable (Ministerial) Hindi typing skill test','Hindi','Mangal',10,30,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',30,'{"native_exam_profile":"CAPF_DIRECT_2024_BSF_HCM_HI","profile_version":1,"cycle":"CAPF Direct Recruitment 2024","family":"CAPF","force":"BSF","post":"Head Constable (Ministerial)","keyboard_policy":"Mangal font only"}'),
('CAPF_DIRECT_2024_CRPF_HCM_EN','CRPF Head Constable (Ministerial) English','CAPF 2024 direct recruitment CRPF Head Constable (Ministerial) English typing skill test','English','English (US)',10,35,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',31,'{"native_exam_profile":"CAPF_DIRECT_2024_CRPF_HCM_EN","profile_version":1,"cycle":"CAPF Direct Recruitment 2024","family":"CAPF","force":"CRPF","post":"Head Constable (Ministerial)","keyboard_policy":"English keyboard"}'),
('CAPF_DIRECT_2024_CRPF_HCM_HI','CRPF Head Constable (Ministerial) Hindi','CAPF 2024 direct recruitment CRPF Head Constable (Ministerial) Hindi typing skill test','Hindi','Mangal',10,30,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',32,'{"native_exam_profile":"CAPF_DIRECT_2024_CRPF_HCM_HI","profile_version":1,"cycle":"CAPF Direct Recruitment 2024","family":"CAPF","force":"CRPF","post":"Head Constable (Ministerial)","keyboard_policy":"Mangal font only"}'),
('CAPF_DIRECT_2024_ITBP_HCM_EN','ITBP Head Constable (Ministerial) English','CAPF 2024 direct recruitment ITBP Head Constable (Ministerial) English typing skill test','English','English (US)',10,35,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',33,'{"native_exam_profile":"CAPF_DIRECT_2024_ITBP_HCM_EN","profile_version":1,"cycle":"CAPF Direct Recruitment 2024","family":"CAPF","force":"ITBP","post":"Head Constable (Ministerial)","keyboard_policy":"English keyboard"}'),
('CAPF_DIRECT_2024_ITBP_HCM_HI','ITBP Head Constable (Ministerial) Hindi','CAPF 2024 direct recruitment ITBP Head Constable (Ministerial) Hindi typing skill test','Hindi','Mangal',10,30,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',34,'{"native_exam_profile":"CAPF_DIRECT_2024_ITBP_HCM_HI","profile_version":1,"cycle":"CAPF Direct Recruitment 2024","family":"CAPF","force":"ITBP","post":"Head Constable (Ministerial)","keyboard_policy":"Mangal font only"}'),
('CAPF_DIRECT_2024_CISF_HCM_EN','CISF Head Constable (Ministerial) English','CAPF 2024 direct recruitment CISF Head Constable (Ministerial) English typing skill test','English','English (US)',10,35,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',35,'{"native_exam_profile":"CAPF_DIRECT_2024_CISF_HCM_EN","profile_version":1,"cycle":"CAPF Direct Recruitment 2024","family":"CAPF","force":"CISF","post":"Head Constable (Ministerial)","keyboard_policy":"English keyboard"}'),
('CAPF_DIRECT_2024_CISF_HCM_HI','CISF Head Constable (Ministerial) Hindi','CAPF 2024 direct recruitment CISF Head Constable (Ministerial) Hindi typing skill test','Hindi','Mangal',10,30,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',36,'{"native_exam_profile":"CAPF_DIRECT_2024_CISF_HCM_HI","profile_version":1,"cycle":"CAPF Direct Recruitment 2024","family":"CAPF","force":"CISF","post":"Head Constable (Ministerial)","keyboard_policy":"Mangal font only"}'),
('CAPF_DIRECT_2024_SSB_HCM_EN','SSB Head Constable (Ministerial) English','CAPF 2024 direct recruitment SSB Head Constable (Ministerial) English typing skill test','English','English (US)',10,35,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',37,'{"native_exam_profile":"CAPF_DIRECT_2024_SSB_HCM_EN","profile_version":1,"cycle":"CAPF Direct Recruitment 2024","family":"CAPF","force":"SSB","post":"Head Constable (Ministerial)","keyboard_policy":"English keyboard"}'),
('CAPF_DIRECT_2024_SSB_HCM_HI','SSB Head Constable (Ministerial) Hindi','CAPF 2024 direct recruitment SSB Head Constable (Ministerial) Hindi typing skill test','Hindi','Mangal',10,30,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',38,'{"native_exam_profile":"CAPF_DIRECT_2024_SSB_HCM_HI","profile_version":1,"cycle":"CAPF Direct Recruitment 2024","family":"CAPF","force":"SSB","post":"Head Constable (Ministerial)","keyboard_policy":"Mangal font only"}'),
('SSC_CHSL_2026_LDC_JSA_EN_SCRIBE','SSC CHSL 2026 LDC/JSA English Scribe','SSC CHSL 2026 English typing test with official scribe compensatory time','English','English (US)',15,35,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',25,'{"native_exam_profile":"SSC_CHSL_2026_LDC_JSA_EN_SCRIBE","profile_version":1,"cycle":"CHSLE 2026","family":"SSC","minimum_kph":10500,"scribe_accommodation":true,"eligibility_required":true}'),
('SSC_CHSL_2026_LDC_JSA_HI_SCRIBE','SSC CHSL 2026 LDC/JSA Hindi Scribe','SSC CHSL 2026 Hindi typing test with Mangal font and official scribe compensatory time','Hindi','Mangal',15,30,0,'word',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',26,'{"native_exam_profile":"SSC_CHSL_2026_LDC_JSA_HI_SCRIBE","profile_version":1,"cycle":"CHSLE 2026","family":"SSC","minimum_kph":9000,"keyboard":"Mangal","scribe_accommodation":true,"eligibility_required":true}'),
('SSC_CHSL_2026_DEO_EN_SCRIBE','SSC CHSL 2026 DEO English Scribe','SSC CHSL 2026 DEO standard 8,000 KDPH skill test with scribe time','English','English (US)',20,0,0,'character',0,NULL,1,1,1,1,0,'continuous','paper-to-screen','active',27,'{"native_exam_profile":"SSC_CHSL_2026_DEO_EN_SCRIBE","profile_version":1,"cycle":"CHSLE 2026","family":"SSC","minimum_kph":8000,"target_passage_keystrokes":{"min":2000,"max":2200},"scribe_accommodation":true,"eligibility_required":true}'),
('SSC_CHSL_2026_DEO_A_EN_SCRIBE','SSC CHSL 2026 DEO Grade A English Scribe','SSC CHSL 2026 DEO Grade A 15,000 KDPH skill test with scribe time','English','English (US)',20,0,0,'character',0,NULL,1,1,1,1,0,'continuous','paper-to-screen','active',28,'{"native_exam_profile":"SSC_CHSL_2026_DEO_A_EN_SCRIBE","profile_version":1,"cycle":"CHSLE 2026","family":"SSC","minimum_kph":15000,"target_passage_keystrokes":{"min":3700,"max":4000},"scribe_accommodation":true,"eligibility_required":true}'),
('SSC_CGL_2026_DEST_EN','SSC CGL 2026 DEST English','SSC CGL 2026 15-minute DEST practice task; qualifying threshold pending regional instructions','English','English (US)',15,0,0,'character',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',41,'{"native_exam_profile":"SSC_CGL_2026_DEST_EN","profile_version":1,"cycle":"CGLE 2026","family":"SSC","practice_only":true,"eligibility_required":false,"qualification_status":"pending_region_specific_DEST_evaluation_instructions","target_passage_keystrokes":2000}'),
('SSC_CGL_2026_DEST_EN_SCRIBE','SSC CGL 2026 DEST English Scribe','SSC CGL 2026 20-minute DEST practice task for eligible scribe candidates','English','English (US)',20,0,0,'character',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',42,'{"native_exam_profile":"SSC_CGL_2026_DEST_EN_SCRIBE","profile_version":1,"cycle":"CGLE 2026","family":"SSC","practice_only":true,"eligibility_required":true,"qualification_status":"pending_region_specific_DEST_evaluation_instructions","target_passage_keystrokes":2000}'),
('RRB_NTPC_2024_CBTST_UG_EN','RRB NTPC CEN 06/2024 CBTST Undergraduate English','RRB NTPC CEN 06/2024 undergraduate English typing skill test','English','English (US)',10,30,0,'word',0,NULL,0,0,0,1,0,'continuous','screen-to-screen','active',43,'{"native_exam_profile":"RRB_NTPC_2024_CBTST_UG_EN","profile_version":1,"cycle":"CEN 06/2024 Undergraduate","family":"RAILWAY","minimum_words":300,"warmup_seconds":60,"break_seconds":300,"retype_allowed":true}'),
('RRB_NTPC_2024_CBTST_UG_HI','RRB NTPC CEN 06/2024 CBTST Undergraduate Hindi','RRB NTPC CEN 06/2024 undergraduate Hindi typing skill test','Hindi','Mangal',10,25,0,'word',0,NULL,0,0,0,1,0,'continuous','screen-to-screen','active',44,'{"native_exam_profile":"RRB_NTPC_2024_CBTST_UG_HI","profile_version":1,"cycle":"CEN 06/2024 Undergraduate","family":"RAILWAY","minimum_words":250,"warmup_seconds":60,"break_seconds":300,"retype_allowed":true}'),
('DELHI_POLICE_HC_AWOTPO_2025_EN','Delhi Police HC AWO/TPO 2025 English Word Processing','Delhi Police Head Constable AWO/TPO English word processing test: 1000 key depressions in 15 minutes','English','English (US)',15,0,0,'character',0,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',45,'{"delhi_police_awotpo_profile":"DELHI_POLICE_HC_AWOTPO_2025_EN","profile_version":1,"cycle":"Delhi Police HC AWO/TPO 2025","family":"DELHI_POLICE","duration_seconds":900,"minimum_key_depressions":1000,"entry_format":"MS Word","input_mode":"screen-to-screen","input_mode_status":"not_specified_by_official_notice_simulator_default","error_policy_status":"no_separate_error_cutoff_or_deduction_formula_specified","qualification":"qualifying_only","source_url":"https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_DPHCT_2025.pdf","source_status":"official_ssc_dphct_2025_notice_verified_paragraph_9","editing_controls_status":"not_specified_by_notice_simulator_defaults_only","retyping_status":"not_specified_by_notice"}'),
('RRB_NTPC_2025_CEN06_CBTST_EN','RRB NTPC CEN 06/2025 Graduate CBTST English','RRB NTPC CEN 06/2025 Graduate English typing skill test','English','English (US)',10,30,0,'word',0,NULL,0,0,0,1,0,'continuous','screen-to-screen','active',46,'{"native_exam_profile":"RRB_NTPC_2025_CEN06_CBTST_EN","profile_version":1,"cycle":"CEN 06/2025 Graduate","family":"RAILWAY","practice_only":true,"warmup_seconds":60,"break_seconds":300,"minimum_words":300,"error_relaxation_percentage":5,"retype_allowed":true,"source_status":"primary_RRB_special_instruction_notice_not_located"}'),
('RRB_NTPC_2025_CEN06_CBTST_HI','RRB NTPC CEN 06/2025 Graduate CBTST Hindi','RRB NTPC CEN 06/2025 Graduate Hindi typing skill test','Hindi','Mangal',10,25,0,'word',0,NULL,0,0,0,1,0,'continuous','screen-to-screen','active',47,'{"native_exam_profile":"RRB_NTPC_2025_CEN06_CBTST_HI","profile_version":1,"cycle":"CEN 06/2025 Graduate","family":"RAILWAY","practice_only":true,"warmup_seconds":60,"break_seconds":300,"minimum_words":250,"error_relaxation_percentage":5,"retype_allowed":true,"source_status":"primary_RRB_special_instruction_notice_not_located"}'),
('RRB_NTPC_2025_CEN07_CBTST_EN','RRB NTPC CEN 07/2025 Undergraduate CBTST English','RRB NTPC CEN 07/2025 Undergraduate English typing skill test','English','English (US)',10,30,0,'word',0,NULL,0,0,0,1,0,'continuous','screen-to-screen','active',48,'{"native_exam_profile":"RRB_NTPC_2025_CEN07_CBTST_EN","profile_version":1,"cycle":"CEN 07/2025 Undergraduate","family":"RAILWAY","practice_only":true,"warmup_seconds":60,"break_seconds":300,"minimum_words":300,"error_relaxation_percentage":5,"retype_allowed":true,"source_status":"primary_RRB_special_instruction_notice_not_located"}'),
('RRB_NTPC_2025_CEN07_CBTST_HI','RRB NTPC CEN 07/2025 Undergraduate CBTST Hindi','RRB NTPC CEN 07/2025 Undergraduate Hindi typing skill test','Hindi','Mangal',10,25,0,'word',0,NULL,0,0,0,1,0,'continuous','screen-to-screen','active',49,'{"native_exam_profile":"RRB_NTPC_2025_CEN07_CBTST_HI","profile_version":1,"cycle":"CEN 07/2025 Undergraduate","family":"RAILWAY","practice_only":true,"warmup_seconds":60,"break_seconds":300,"minimum_words":250,"error_relaxation_percentage":5,"retype_allowed":true,"source_status":"primary_RRB_special_instruction_notice_not_located"}')
ON CONFLICT(code) DO NOTHING;

UPDATE examinations SET status = 'inactive'
WHERE code IN ('RRB_NTPC_2025_CBTST_EN', 'RRB_NTPC_2025_CBTST_HI');

-- CRPF 2023 speed/error rules are partly sourced, but the timed-test duration is not verified.
-- Keep the historical profile inactive until the duration is established.
UPDATE examinations SET status = 'inactive'
WHERE code IN ('CAPF_DIRECT_2023_CRPF_HCM_EN', 'CAPF_DIRECT_2023_CRPF_HCM_HI');

-- SSB had zero HC(M) LDCE vacancies in the 2024 notice; retain its source profile but do not publish it as an active recruitment profile.
UPDATE examinations SET status = 'inactive' WHERE code IN ('CAPF_LDCE_2024_SSB_HCM_EN', 'CAPF_LDCE_2024_SSB_HCM_HI');

-- The 2025 SSC configurations are retained for historical practice but are not the current cycle.
UPDATE examinations SET status = 'inactive'
WHERE code IN (
  'SSC_CHSL_2025_LDC_JSA_EN',
  'SSC_CHSL_2025_LDC_JSA_HI',
  'SSC_CHSL_2025_DEO_EN',
  'SSC_CHSL_2025_DEO_A_EN'
);

-- Retire combined 2025 NTPC aliases now that separate CEN 06/2025 and CEN 07/2025 profiles are seeded.
UPDATE examinations SET status = 'inactive' WHERE code IN ('RRB_NTPC_2025_CBTST_EN', 'RRB_NTPC_2025_CBTST_HI');

-- The 2024 NTPC profiles are retained in source for historical practice only.
UPDATE examinations SET status = 'inactive'
WHERE code IN ('RRB_NTPC_2024_CBTST_EN', 'RRB_NTPC_2024_CBTST_HI');


-- Keep only the approved SSC, Delhi Police, Railway and CAPF profile catalogue visible.
-- Historical attempts/results remain intact; unrelated legacy exam rows are retired, not deleted.
UPDATE examinations
SET status = 'inactive'
WHERE code NOT IN (
  'SSC_CHSL_2025_LDC_JSA_EN',
  'SSC_CHSL_2025_LDC_JSA_HI',
  'SSC_CHSL_2025_DEO_A_EN',
  'RRB_NTPC_2024_CBTST_EN',
  'RRB_NTPC_2024_CBTST_HI',
  'CAPF_LDCE_2024_CRPF_HCM_EN',
  'CAPF_LDCE_2024_CRPF_HCM_HI',
  'CAPF_LDCE_2024_BSF_HCM_EN',
  'CAPF_LDCE_2024_BSF_HCM_HI',
  'CAPF_LDCE_2024_CISF_HCM_EN',
  'CAPF_LDCE_2024_CISF_HCM_HI',
  'CAPF_LDCE_2024_ITBP_HCM_EN',
  'CAPF_LDCE_2024_ITBP_HCM_HI',
  'CAPF_LDCE_2024_SSB_HCM_EN',
  'CAPF_LDCE_2024_SSB_HCM_HI',
  'CAPF_DIRECT_2023_CRPF_HCM_EN',
  'CAPF_DIRECT_2023_CRPF_HCM_HI',
  'SSC_CHSL_2025_DEO_EN',
  'SSC_CHSL_2026_LDC_JSA_EN',
  'SSC_CHSL_2026_LDC_JSA_HI',
  'SSC_CHSL_2026_DEO_EN',
  'SSC_CHSL_2026_DEO_A_EN',
  'RRB_NTPC_2025_CBTST_EN',
  'RRB_NTPC_2025_CBTST_HI',
  'CAPF_DIRECT_2024_BSF_HCM_EN',
  'CAPF_DIRECT_2024_BSF_HCM_HI',
  'CAPF_DIRECT_2024_CRPF_HCM_EN',
  'CAPF_DIRECT_2024_CRPF_HCM_HI',
  'CAPF_DIRECT_2024_ITBP_HCM_EN',
  'CAPF_DIRECT_2024_ITBP_HCM_HI',
  'CAPF_DIRECT_2024_CISF_HCM_EN',
  'CAPF_DIRECT_2024_CISF_HCM_HI',
  'CAPF_DIRECT_2024_SSB_HCM_EN',
  'CAPF_DIRECT_2024_SSB_HCM_HI',
  'SSC_CHSL_2026_LDC_JSA_EN_SCRIBE',
  'SSC_CHSL_2026_LDC_JSA_HI_SCRIBE',
  'SSC_CHSL_2026_DEO_EN_SCRIBE',
  'SSC_CHSL_2026_DEO_A_EN_SCRIBE',
  'SSC_CGL_2026_DEST_EN',
  'SSC_CGL_2026_DEST_EN_SCRIBE',
  'RRB_NTPC_2024_CBTST_UG_EN',
  'RRB_NTPC_2024_CBTST_UG_HI',
  'DELHI_POLICE_HC_AWOTPO_2025_EN',
  'RRB_NTPC_2025_CEN06_CBTST_EN',
  'RRB_NTPC_2025_CEN06_CBTST_HI',
  'RRB_NTPC_2025_CEN07_CBTST_EN',
  'RRB_NTPC_2025_CEN07_CBTST_HI',
  'DELHI_POLICE_HCM_EN',
  'DELHI_POLICE_HCM_HI'
);

-- Retire the imported AR Typing Platform source catalogue from all public/admin views.
UPDATE exam_popular_groups SET is_active = 0 WHERE source_platform = 'AR Typing Platform';

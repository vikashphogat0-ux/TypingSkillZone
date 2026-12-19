-- Neon PostgreSQL: additive native exam profile configuration and seed.
ALTER TABLE examinations ADD COLUMN IF NOT EXISTS profile_configuration TEXT NOT NULL DEFAULT '{}';
-- Additive seed for the first ready native exam-profile batch.
-- Existing examinations, student profiles, passages and results are preserved.
INSERT INTO examinations (
  code, name, description, language, keyboard, duration_minutes, passing_wpm,
  passing_accuracy, evaluation_mode, error_penalty, max_errors, backspace_allowed,
  delete_allowed, arrow_keys_allowed, paste_disabled, show_errors_live,
  passage_format, input_mode, status, display_order, profile_configuration
) VALUES
('BHU_JUNIOR_CLERK_EN','BHU Junior Clerk English','BHU Junior Clerk English practice profile','English','QWERTY',15,30,85,'word',1,NULL,1,0,0,1,0,'continuous','screen-to-screen','active',1,'{"native_exam_profile":"BHU_JUNIOR_CLERK_EN","profile_version":1,"practice_only":false,"source_verification":"cycle_scoped"}'),
('BHU_JUNIOR_CLERK_HI','BHU Junior Clerk Hindi','BHU Junior Clerk Hindi practice profile','Hindi','Mangal InScript',15,25,85,'word',1,NULL,1,0,0,1,0,'continuous','screen-to-screen','active',2,'{"native_exam_profile":"BHU_JUNIOR_CLERK_HI","profile_version":1,"practice_only":false,"source_verification":"cycle_scoped"}'),
('BIHAR_JEEVIKA_OFFICE_ASSISTANT_EN','Bihar Jeevika Office Assistant English','Bihar Jeevika Office Assistant English practice profile','English','QWERTY',5,0,98.5,'word',1,NULL,1,0,0,1,0,'continuous','screen-to-screen','active',3,'{"native_exam_profile":"BIHAR_JEEVIKA_OFFICE_ASSISTANT_EN","profile_version":1,"practice_only":false,"source_verification":"cycle_scoped"}'),
('BIHAR_JEEVIKA_OFFICE_ASSISTANT_HI','Bihar Jeevika Office Assistant Hindi','Bihar Jeevika Office Assistant Hindi practice profile','Hindi','Mangal Unicode',5,0,98.5,'word',1,NULL,1,0,0,1,0,'continuous','screen-to-screen','active',4,'{"native_exam_profile":"BIHAR_JEEVIKA_OFFICE_ASSISTANT_HI","profile_version":1,"practice_only":false,"source_verification":"cycle_scoped"}'),
('BPSSC_STENO_ASI_EN','BPSSC Steno ASI English','BPSSC Steno ASI English practice profile','English','QWERTY',10,30,90,'word',1,NULL,1,0,0,1,0,'continuous','screen-to-screen','active',5,'{"native_exam_profile":"BPSSC_STENO_ASI_EN","profile_version":1,"practice_only":false,"source_verification":"cycle_scoped"}'),
('BPSSC_STENO_ASI_HI','BPSSC Steno ASI Hindi','BPSSC Steno ASI Hindi practice profile','Hindi','Mangal InScript',10,30,95,'word',1,NULL,1,0,0,1,0,'continuous','screen-to-screen','active',6,'{"native_exam_profile":"BPSSC_STENO_ASI_HI","profile_version":1,"practice_only":false,"source_verification":"cycle_scoped"}'),
('JKSSB_JUNIOR_ASSISTANT_EN','JKSSB Junior Assistant English','JKSSB Junior Assistant English practice profile','English','QWERTY',10,35,90,'word',1,NULL,1,0,0,1,0,'continuous','screen-to-screen','active',7,'{"native_exam_profile":"JKSSB_JUNIOR_ASSISTANT_EN","profile_version":1,"practice_only":false,"source_verification":"cycle_scoped"}'),
('MPSC_GROUP_C_CERT_EN','MPSC Group C English Certificate Practice','MPSC Group C English Certificate Practice practice profile','English','QWERTY',10,40,0,'word',1,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',8,'{"native_exam_profile":"MPSC_GROUP_C_CERT_EN","profile_version":1,"practice_only":true,"source_verification":"cycle_scoped"}'),
('MPSC_GROUP_C_CERT_MR','MPSC Group C Marathi Certificate Practice','MPSC Group C Marathi Certificate Practice practice profile','Marathi','Marathi Unicode',10,30,0,'word',1,NULL,1,1,1,1,0,'continuous','screen-to-screen','active',9,'{"native_exam_profile":"MPSC_GROUP_C_CERT_MR","profile_version":1,"practice_only":true,"source_verification":"cycle_scoped"}')
ON CONFLICT(code) DO NOTHING;

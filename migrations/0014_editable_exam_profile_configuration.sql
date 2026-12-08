-- Add editable profile-specific configuration without changing existing exam records.
ALTER TABLE examinations ADD COLUMN profile_configuration TEXT NOT NULL DEFAULT '{}';

UPDATE examinations
SET profile_configuration = '{"aiims_cre_config":{"group":"AIIMS CRE","posts":["LDC","UDC","JAA","SAA"],"language":"English","durationSeconds":900,"minimumKeystrokes":2625,"minimumNetWpm":35,"penaltyStrokesPerMistake":50,"keyboardOptions":[],"passageFormats":["paragraph","tabbed"],"wordHighlightingEnabled":false,"errorHighlightingEnabled":false,"autoScrollEnabled":false,"backspaceAllowed":true}}'
WHERE code = 'AIIMS_CRE_LDC_UDC_JAA_SAA_EN';

UPDATE examinations
SET profile_configuration = '{"aiims_cre_config":{"group":"AIIMS CRE","posts":["LDC","UDC","JAA","SAA"],"language":"Hindi","durationSeconds":900,"minimumKeystrokes":2250,"minimumNetWpm":30,"penaltyStrokesPerMistake":50,"keyboardOptions":["Mangal Inscript"],"passageFormats":["paragraph","tabbed"],"wordHighlightingEnabled":false,"errorHighlightingEnabled":false,"autoScrollEnabled":false,"backspaceAllowed":true}}'
WHERE code = 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL';

UPDATE examinations
SET profile_configuration = '{"aiims_cre_config":{"group":"AIIMS CRE","posts":["LDC","UDC","JAA","SAA"],"language":"Hindi","durationSeconds":900,"minimumKeystrokes":2250,"minimumNetWpm":30,"penaltyStrokesPerMistake":50,"keyboardOptions":["Kruti Dev 010 (branch-permitted only)"],"passageFormats":["paragraph","tabbed"],"wordHighlightingEnabled":false,"errorHighlightingEnabled":false,"autoScrollEnabled":false,"backspaceAllowed":true}}'
WHERE code = 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI';

UPDATE examinations
SET profile_configuration = '{"aiims_cre_config":{"group":"AIIMS CRE","posts":["DEO Grade A"],"language":"English","durationSeconds":900,"minimumKeystrokes":2000,"minimumNetWpm":null,"penaltyStrokesPerMistake":50,"keyboardOptions":[],"passageFormats":["paragraph","tabbed"],"wordHighlightingEnabled":false,"errorHighlightingEnabled":false,"autoScrollEnabled":false,"backspaceAllowed":true}}'
WHERE code = 'AIIMS_CRE_DEO_GRADE_A_EN';

-- Keep Delete and arrow navigation disabled by default for AIIMS and SSC
-- profiles; the supplied rules explicitly enable Backspace but do not specify
-- these additional editing controls.
UPDATE examinations
SET delete_allowed = 0,
    arrow_keys_allowed = 0
WHERE code LIKE 'AIIMS_CRE_%' OR code LIKE 'SSC_%';

-- Restore the user-specified Mangal InScript default for all CAPF Hindi profiles.
-- Layout alternatives remain available in the native profile metadata.
UPDATE examinations
SET keyboard = 'Mangal InScript'
WHERE code IN (
  'CAPF_DIRECT_2024_BSF_HCM_HI',
  'CAPF_DIRECT_2024_CRPF_HCM_HI',
  'CAPF_DIRECT_2024_CISF_HCM_HI',
  'CAPF_DIRECT_2024_ITBP_HCM_HI',
  'CAPF_DIRECT_2024_SSB_HCM_HI',
  'CAPF_DIRECT_2024_AR_HAV_CLERK_HI',
  'CAPF_JOINT_HCM_HI'
);

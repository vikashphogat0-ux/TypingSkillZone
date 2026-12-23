-- Make unspecified Hindi keyboard layouts explicit without inventing a force-specific layout.
-- The common CAPF source requires Mangal font; BSF/CRPF layout choices are separately specified.
UPDATE examinations
SET keyboard = 'Mangal (layout not prescribed)'
WHERE code IN (
  'CAPF_DIRECT_2024_CISF_HCM_HI',
  'CAPF_DIRECT_2024_ITBP_HCM_HI',
  'CAPF_DIRECT_2024_SSB_HCM_HI',
  'CAPF_DIRECT_2024_AR_HAV_CLERK_HI',
  'CAPF_JOINT_HCM_HI'
);

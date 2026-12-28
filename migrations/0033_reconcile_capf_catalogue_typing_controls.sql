-- Reconcile catalogue-level CAPF controls with the authoritative force presets.
-- Scope is restricted to the ten approved 2024 CAPF HCM / Havildar Clerk profiles.
UPDATE examinations
SET input_mode = 'paper-to-screen',
    backspace_allowed = CASE
      WHEN code IN (
        'CAPF_DIRECT_2024_ITBP_HCM_EN',
        'CAPF_DIRECT_2024_ITBP_HCM_HI',
        'CAPF_DIRECT_2024_CISF_HCM_EN',
        'CAPF_DIRECT_2024_CISF_HCM_HI',
        'CAPF_DIRECT_2024_AR_HAV_CLERK_EN',
        'CAPF_DIRECT_2024_AR_HAV_CLERK_HI',
        'CAPF_JOINT_HCM_EN',
        'CAPF_JOINT_HCM_HI'
      ) THEN 0
      WHEN code IN ('CAPF_DIRECT_2024_SSB_HCM_EN','CAPF_DIRECT_2024_SSB_HCM_HI') THEN 1
      ELSE backspace_allowed
    END
WHERE code IN (
  'CAPF_DIRECT_2024_ITBP_HCM_EN',
  'CAPF_DIRECT_2024_ITBP_HCM_HI',
  'CAPF_DIRECT_2024_CISF_HCM_EN',
  'CAPF_DIRECT_2024_CISF_HCM_HI',
  'CAPF_DIRECT_2024_SSB_HCM_EN',
  'CAPF_DIRECT_2024_SSB_HCM_HI',
  'CAPF_DIRECT_2024_AR_HAV_CLERK_EN',
  'CAPF_DIRECT_2024_AR_HAV_CLERK_HI',
  'CAPF_JOINT_HCM_EN',
  'CAPF_JOINT_HCM_HI'
);

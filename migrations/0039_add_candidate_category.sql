-- Store an optional candidate category so category-specific SSC error
-- thresholds are not silently evaluated as UR for every student.
ALTER TABLE users
ADD COLUMN candidate_category TEXT
CHECK (
  candidate_category IS NULL OR candidate_category IN (
    'UR', 'EWS', 'OBC', 'SC', 'ST', 'ESM', 'OH', 'HH', 'VH', 'PWD-OTHERS'
  )
);

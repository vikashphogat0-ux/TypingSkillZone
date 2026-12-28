const QUALIFIED = new Set(['qualified', 'pass', 'passed', 'eligible']);
const PRACTICE_ONLY = new Set(['practice only']);
const INSUFFICIENT_ATTEMPT = new Set(['insufficient attempt']);
const NOT_QUALIFIED = new Set(['not qualified', 'not-qualified', 'failed', 'fail', 'not eligible', 'disqualified']);

export function classifyQualification(value) {
  const normalized = String(value ?? '').trim().toLowerCase().replace(/[_]+/g, ' ');
  if (INSUFFICIENT_ATTEMPT.has(normalized)) return 'insufficient-attempt';
  if (PRACTICE_ONLY.has(normalized)) return 'practice-only';
  if (QUALIFIED.has(normalized)) return 'qualified';
  if (NOT_QUALIFIED.has(normalized)) return 'not-qualified';
  return 'unverified';
}

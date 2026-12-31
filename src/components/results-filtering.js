export function filterResultRecords(records, options = {}) {
  const query = String(options.query ?? '').trim().toLowerCase();
  const status = options.status ?? 'all';
  const type = options.type ?? 'all';
  return (Array.isArray(records) ? records : []).filter(result => {
    const verified = result?.historical_integrity === 'verified';
    const practiceOnly = result?.practice_only === true
      || String(result?.qualification ?? '').trim().toLowerCase() === 'practice only'
      || String(result?.source ?? '').trim().toLowerCase() === 'practice';
    if (status === 'qualified' && (!verified || practiceOnly || result.isQualified !== true)) return false;
    if (status === 'not-qualified' && (!verified || practiceOnly || String(resultOutcomeLabel(result)).toLowerCase()==='insufficient attempt' || result.isQualified !== false)) return false;
    if (type !== 'all' && result.source !== type) return false;
    const searchable = [result?.examName, result.examination_code, result.passage_number, result.passage_title]
      .map(value => String(value ?? '')).join(' ').toLowerCase();
    return !query || searchable.includes(query);
  });
}

export function resultOutcomeLabel(result) {
  if (result?.historical_integrity !== 'verified') return 'Historical · unverified';
  if (result?.practice_only === true
    || String(result?.source ?? '').trim().toLowerCase() === 'practice'
    || String(result?.qualification ?? '').trim().toLowerCase() === 'practice only') return 'Practice Only';
  if (String(result?.qualification ?? '').trim().toLowerCase() === 'insufficient attempt') return 'Insufficient Attempt';
  if (result?.isQualified === true) return 'Qualified';
  if (result?.isQualified === false) return 'Not Qualified';
  return 'Historical · unverified';
}

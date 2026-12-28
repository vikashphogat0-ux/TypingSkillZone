export function filterResultRecords(records, options = {}) {
  const query = String(options.query ?? '').trim().toLowerCase();
  const status = options.status ?? 'all';
  const type = options.type ?? 'all';
  return (Array.isArray(records) ? records : []).filter(result => {
    const verified = result?.historical_integrity === 'verified';
    if (status === 'qualified' && (!verified || result.isQualified !== true)) return false;
    if (status === 'not-qualified' && (!verified || result.isQualified !== false)) return false;
    if (type !== 'all' && result.source !== type) return false;
    const searchable = [result.examName, result.examination_code, result.passage_number, result.passage_title]
      .map(value => String(value ?? '')).join(' ').toLowerCase();
    return !query || searchable.includes(query);
  });
}

export function resultOutcomeLabel(result) {
  if (result?.historical_integrity !== 'verified') return 'Historical · unverified';
  return result.isQualified === true ? 'Qualified' : 'Not Qualified';
}

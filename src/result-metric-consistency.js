/**
 * Compare persisted result columns and session scoring telemetry with a
 * deterministic reconstruction. Legacy optional telemetry is skipped when
 * absent; base persisted fields remain independently verifiable even when an
 * exam profile intentionally disables error analysis.
 */
export function compareStoredAttemptMetrics({ record = {}, score = {}, qualification, typedKeystrokes }) {
  const mismatches = {};
  const checkedFields = [];
  const optional = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);
  const numericEqual = (left, right) => {
    const a = left === null || left === undefined || left === '' ? null : Number(left);
    const b = right === null || right === undefined || right === '' ? null : Number(right);
    if (a === null || b === null) return a === b;
    return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 0.01;
  };
  const compare = (field, stored, reconstructed, type = 'number') => {
    checkedFields.push(field);
    const matches = type === 'number'
      ? numericEqual(stored, reconstructed)
      : stored === reconstructed;
    if (!matches) mismatches[field] = { stored: stored ?? null, reconstructed: reconstructed ?? null };
  };
  const compareBase = (field, reconstructed, type = 'number') => {
    if (optional(record, field)) compare(field, record[field], reconstructed, type);
  };
  compareBase('gross_wpm', score.grossWPM);
  compareBase('time_taken', score.time_taken);
  if (optional(record, 'qualification')) compare('record.qualification', record.qualification, qualification, 'text');
  let telemetry = record.input_metrics;
  if (typeof telemetry === 'string') {
    try { telemetry = JSON.parse(telemetry); } catch { telemetry = {}; }
  }
  if (!telemetry || typeof telemetry !== 'object' || Array.isArray(telemetry)) telemetry = {};
  if (optional(telemetry, 'typedKeystrokes')) compare('typed_keystrokes', telemetry.typedKeystrokes, typedKeystrokes);
  if (optional(telemetry, 'qualification')) compare('telemetry.qualification', telemetry.qualification, qualification, 'text');
  if (optional(telemetry, 'errorCheckingPerformed')) {
    compare('error_checking_performed', telemetry.errorCheckingPerformed, score.errorCheckingPerformed !== false, 'boolean');
  }
  if (score.errorCheckingPerformed !== false) {
    for (const [field, reconstructed] of [
      ['net_wpm', score.netWPM],
      ['accuracy', score.accuracy],
      ['total_errors', score.errorCount]
    ]) compareBase(field, reconstructed);
    const telemetryFields = [
      ['fullMistakes', score.fullMistakes],
      ['halfMistakes', score.halfMistakes],
      ['totalMistakes', score.totalMistakes],
      ['penaltyStrokes', score.penaltyStrokes],
      ['minimumKeystrokes', score.minimumKeystrokes],
      ['marksObtained', score.marksObtained],
      ['maximumMarks', score.maximumMarks],
      ['minimumMarks', score.minimumMarks],
      ['wrongWords', score.wrongWords],
      ['omittedWords', score.omittedWords],
      ['correctWords', score.correctWords],
      ['minimumNetWPM', score.minimumNetWPM],
      ['minimumWPM', score.minimumWPM],
      ['deductionPerError', score.deductionPerError],
      ['ignoredErrors', score.ignoredErrors],
      ['excessErrors', score.excessErrors],
      ['penaltyWords', score.penaltyWords],
      ['rawErrors', score.rawErrors],
      ['totalDeduction', score.totalDeduction],
      ['ignoredExtraWords', score.ignoredExtraWords],
      ['scoredExtraWords', score.scoredExtraWords],
      ['errorPercentage', score.errorPercentage],
      ['practiceOnly', score.practiceOnly === true],
      ['attemptStatus', score.attemptStatus ?? null],
      ['scoringStrategy', score.scoringStrategy ?? null]
    ];
    for (const [key, reconstructed] of telemetryFields) {
      if (optional(telemetry, key)) compare(key.replace(/[A-Z]/g, letter => '_' + letter.toLowerCase()), telemetry[key], reconstructed,
        typeof reconstructed === 'boolean' || typeof reconstructed === 'string' ? 'text' : 'number');
    }
  }
  return {
    consistency: checkedFields.length === 0 ? 'not_comparable' : Object.keys(mismatches).length ? 'mismatch' : 'matched',
    mismatches,
    checkedFields
  };
}

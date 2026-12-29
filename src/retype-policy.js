export function isCompleteRetypePass(analysis) {
  const stats = analysis?.wordStats;
  if (!stats) return false;
  const referenceWords = Number(stats.referenceWords);
  const attemptedWords = Number(stats.attemptedReferenceWords);
  const unattemptedWords = Number(stats.unattemptedWords);
  if (!Number.isFinite(referenceWords) || referenceWords <= 0) return false;
  if (!Number.isFinite(attemptedWords) || attemptedWords < referenceWords) return false;
  if (!Number.isFinite(unattemptedWords) || unattemptedWords > 0) return false;
  return !Array.isArray(analysis.rows) ||
    !analysis.rows.some(row => row?.errorType === 'incomplete-word');
}

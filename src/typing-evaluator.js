function graphemes(text) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(segmenter.segment(String(text ?? '')), item => item.segment);
  }
  return Array.from(String(text ?? ''));
}

function wordTokens(text) {
  const normalized = String(text ?? '').trim();
  return normalized ? normalized.split(/\s+/u) : [];
}

export function countWordErrors(expectedText, typedText) {
  let expected = wordTokens(expectedText);
  let actual = wordTokens(typedText);

  // Keep only two rows and put the shorter sequence on the column axis.
  if (actual.length > expected.length) {
    [expected, actual] = [actual, expected];
  }

  let previous = new Uint32Array(actual.length + 1);
  let current = new Uint32Array(actual.length + 1);

  for (let column = 0; column <= actual.length; column += 1) {
    previous[column] = column;
  }

  for (let row = 1; row <= expected.length; row += 1) {
    current[0] = row;
    for (let column = 1; column <= actual.length; column += 1) {
      const substitution = previous[column - 1] + (expected[row - 1] === actual[column - 1] ? 0 : 1);
      const omission = previous[column] + 1;
      const insertion = current[column - 1] + 1;
      current[column] = Math.min(substitution, omission, insertion);
    }
    [previous, current] = [current, previous];
  }

  return previous[actual.length];
}

export function evaluateTyping({
  expectedText,
  typedText,
  elapsedSeconds,
  evaluationMode = 'character',
  errorPenalty = 1,
  maxErrors = null,
  requiredNetWPM = 0,
  minAccuracy = 0
}) {
  const expected = graphemes(expectedText);
  const typed = graphemes(typedText);
  let correctChars = 0;

  for (let index = 0; index < Math.max(expected.length, typed.length); index += 1) {
    if (index < expected.length && index < typed.length && expected[index] === typed[index]) {
      correctChars += 1;
    }
  }

  const characterErrors = Math.max(expected.length, typed.length) - correctChars;
  const errorCount = evaluationMode === 'word'
    ? countWordErrors(expectedText, typedText)
    : characterErrors;
  const elapsed = Math.max(1, Number(elapsedSeconds) || 0);
  const minutes = elapsed / 60;
  const grossWPM = Math.round((typed.length / 5) / minutes);
  const penaltyPerError = Number.isFinite(Number(errorPenalty)) ? Math.max(0, Number(errorPenalty)) : 1;
  const netWPM = Math.max(0, Number((grossWPM - errorCount * penaltyPerError).toFixed(1)));
  const maxLength = Math.max(expected.length, typed.length);
  const accuracy = maxLength ? Number((correctChars / maxLength * 100).toFixed(1)) : 0;
  const errorLimitMet = maxErrors === null || maxErrors === undefined || errorCount <= maxErrors;
  const qualified = netWPM >= requiredNetWPM && accuracy >= minAccuracy && errorLimitMet;

  return {
    grossWPM,
    netWPM,
    accuracy,
    errorCount,
    correctChars,
    typedLength: typed.length,
    elapsed,
    qualified,
    requirements: {
      netWPM: { required: requiredNetWPM, achieved: netWPM, met: netWPM >= requiredNetWPM },
      accuracy: { required: minAccuracy, achieved: accuracy, met: accuracy >= minAccuracy },
      errors: {
        required: maxErrors === null || maxErrors === undefined ? 'No limit' : maxErrors,
        achieved: errorCount,
        met: errorLimitMet
      }
    }
  };
}

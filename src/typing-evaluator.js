function normalizeComparisonText(value) {
  return String(value ?? '')
    .normalize('NFC')
    // Strip invisible formatting characters that can be introduced by copied
    // documents or input methods without changing the visible word.
    .replace(/[\u00AD\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/gu, '');
}

function strokeCodePoints(value) {
  // NFD preserves/decomposes Hindi matras and nukta marks as separate
  // stroke units; invisible formatting characters are not typed strokes.
  return Array.from(String(value ?? '').normalize('NFD')
    .replace(/[\u00AD\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/gu, ''));
}

export function countKeystrokes(text) {
  // Exam stroke counts use Unicode code points, not grapheme clusters.
  return strokeCodePoints(text).length;
}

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

/**
 * Count character edits with grapheme-aware Levenshtein distance.
 * This prevents one omitted/inserted character from shifting every later
 * character into a false error while retaining one-error-per-character scoring.
 */
export function countCharacterErrors(expectedText, typedText) {
  let expected = graphemes(normalizeComparisonText(expectedText));
  let typed = graphemes(normalizeComparisonText(typedText));

  let prefix = 0;
  while (prefix < expected.length && prefix < typed.length &&
         expected[prefix] === typed[prefix]) prefix++;
  let expectedEnd = expected.length;
  let typedEnd = typed.length;
  while (expectedEnd > prefix && typedEnd > prefix &&
         expected[expectedEnd - 1] === typed[typedEnd - 1]) {
    expectedEnd--;
    typedEnd--;
  }
  expected = expected.slice(prefix, expectedEnd);
  typed = typed.slice(prefix, typedEnd);

  if (!expected.length) return typed.length;
  if (!typed.length) return expected.length;
  if (typed.length > expected.length) [expected, typed] = [typed, expected];

  let previous = new Uint32Array(typed.length + 1); let current = new Uint32Array(typed.length + 1);
  for (let column = 0; column <= typed.length; column++) previous[column] = column;

  for (let row = 1; row <= expected.length; row++) {
    current[0] = row;
    for (let column = 1; column <= typed.length; column++) {
      const substitution = previous[column - 1] + (expected[row - 1] === typed[column - 1] ? 0 : 1);
      const omission = previous[column] + 1;
      const insertion = current[column - 1] + 1;
      current[column] = Math.min(substitution, omission, insertion);
    }
    [previous, current] = [current, previous];
  }
  return previous[typed.length];
}

export function countWordErrors(expectedText, typedText) {
  return analyzeTyping(expectedText, typedText).summary.wordErrorCount;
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
  // Only the reference span reached by the candidate is scored. The
  // untouched tail is informational and never reduces accuracy.
  const analysis = analyzeTyping(expectedText, typedText);
  const attemptedReference = normalizeComparisonText(
    String(expectedText ?? '').slice(0, analysis.attemptedReferenceEnd)
  );
  const typedSource = normalizeComparisonText(typedText);
  const expected = graphemes(attemptedReference);
  const typed = graphemes(typedSource);
  const maxLength = Math.max(expected.length, typed.length);

  // Levenshtein alignment prevents one inserted/omitted character or word
  // separator from shifting every subsequent character into a false error.
  const characterErrors = countCharacterErrors(attemptedReference, typedSource);
  const correctChars = Math.max(0, maxLength - characterErrors);
  const errorCount = evaluationMode === 'word'
    ? analysis.summary.wordErrorCount
    : characterErrors;

  const elapsed = Math.max(1, Number(elapsedSeconds) || 0);
  const minutes = elapsed / 60;
  const grossWPM = Number(((typed.length / 5) / minutes).toFixed(2));
  const penaltyPerError = Number.isFinite(Number(errorPenalty)) ? Math.max(0, Number(errorPenalty)) : 1;
  const netWPM = Math.max(0, Number((grossWPM - errorCount * penaltyPerError).toFixed(2)));
  const accuracy = maxLength ? Number((correctChars / maxLength * 100).toFixed(1)) : 0;
  const errorLimitMet = maxErrors === null || maxErrors === undefined || errorCount <= maxErrors;
  const qualified = netWPM >= requiredNetWPM && accuracy >= minAccuracy && errorLimitMet;

  return {
    grossWPM,
    netWPM,
    accuracy,
    errorCount,
    correctChars,
    characterErrors,
    typedLength: typed.length,
    attemptedReferenceLength: expected.length,
    unattemptedReferenceLength: Math.max(
      0,
      graphemes(normalizeComparisonText(expectedText)).length - expected.length
    ),
    elapsed,
    qualified,
    summary: analysis.summary,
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

function tokenizeWithOffsets(text) {
  const source = String(text ?? '');
  const tokens = [];
  const matcher = /\S+/gu;
  let match;
  while ((match = matcher.exec(source))) {
    tokens.push({ value: match[0], start: match.index, end: matcher.lastIndex });
  }
  return tokens;
}

function countMatchingCodePoints(expectedText, typedText) {
  const expected = strokeCodePoints(expectedText);
  const typed = strokeCodePoints(typedText);
  if (!expected.length || !typed.length) return 0;
  let previous = new Uint32Array(typed.length + 1); let current = new Uint32Array(typed.length + 1);
  for (const expectedPoint of expected) {
    current[0] = 0;
    for (let column = 1; column <= typed.length; column += 1) {
      current[column] = expectedPoint === typed[column - 1]
        ? previous[column - 1] + 1
        : Math.max(previous[column], current[column - 1]);
    }
    const swap = previous; previous = current; current = swap;
  }
  return previous[typed.length];
}

function stripPunctuation(value) {
  return normalizeComparisonText(value).replace(/[\p{P}\p{S}]/gu, '');
}

function classifyWordDifference(expected, typed) {
  const normalizedExpected = normalizeComparisonText(expected);
  const normalizedTyped = normalizeComparisonText(typed);
  if (normalizedExpected === normalizedTyped) return 'correct';
  const expectedLower = normalizedExpected.toLocaleLowerCase();
  const typedLower = normalizedTyped.toLocaleLowerCase();
  const expectedPlain = stripPunctuation(normalizedExpected);
  const typedPlain = stripPunctuation(normalizedTyped);
  if (expectedLower === typedLower) return 'capitalization';
  if (expectedPlain === typedPlain) return 'punctuation';
  if (expectedPlain.toLocaleLowerCase() === typedPlain.toLocaleLowerCase()) return 'case-and-punctuation';
  return 'spelling';
}

function classifyWordMapping(expected, typed) {
  const errorType = classifyWordDifference(expected, typed);
  if (errorType === 'correct') return { status: 'correct', errorType };
  if (['capitalization', 'punctuation', 'case-and-punctuation'].includes(errorType)) {
    return { status: 'partial', errorType };
  }

  // RKC's published guide treats letter repetition/addition/transposition/
  // omission/substitution inside a word as half mistakes. Clearly different
  // replacement words remain full mistakes.
  const distance = countCharacterErrors(expected, typed);
  const expectedLength = graphemes(expected).length;
  const typedLength = graphemes(typed).length;
  const longest = Math.max(expectedLength, typedLength, 1);
  const nearMiss = distance > 0 &&
    distance <= Math.max(1, Math.ceil(longest * 0.4)) &&
    Math.abs(expectedLength - typedLength) <= 3;
  return nearMiss
    ? { status: 'partial', errorType: 'spelling' }
    : { status: 'wrong', errorType: 'wrong-word' };
}

function alignWordCharacters(expectedWord, typedWord) {
  const expected = graphemes(normalizeComparisonText(expectedWord));
  const typed = graphemes(normalizeComparisonText(typedWord));
  const rows = expected.length + 1;
  const columns = typed.length + 1;
  const costs = Array.from({ length: rows }, () => new Uint16Array(columns));
  const trace = Array.from({ length: rows }, () => new Uint8Array(columns));
  for (let row = 1; row < rows; row += 1) {
    costs[row][0] = row;
    trace[row][0] = 2;
  }
  for (let column = 1; column < columns; column += 1) {
    costs[0][column] = column;
    trace[0][column] = 3;
  }
  for (let row = 1; row < rows; row += 1) {
    for (let column = 1; column < columns; column += 1) {
      const substitution = costs[row - 1][column - 1] + (expected[row - 1] === typed[column - 1] ? 0 : 1);
      const omission = costs[row - 1][column] + 1;
      const insertion = costs[row][column - 1] + 1;
      const best = Math.min(substitution, omission, insertion);
      costs[row][column] = best;
      trace[row][column] = best === substitution ? 1 : best === omission ? 2 : 3;
    }
  }
  const operations = [];
  let row = expected.length;
  let column = typed.length;
  while (row > 0 || column > 0) {
    const operation = trace[row][column];
    if (row > 0 && column > 0 && operation === 1) {
      operations.push({
        type: expected[row - 1] === typed[column - 1] ? 'equal' : 'substitution',
        expected: expected[row - 1],
        typed: typed[column - 1]
      });
      row -= 1;
      column -= 1;
    } else if (row > 0 && (column === 0 || operation === 2)) {
      operations.push({ type: 'missing', expected: expected[row - 1], typed: '' });
      row -= 1;
    } else {
      operations.push({ type: 'extra', expected: '', typed: typed[column - 1] });
      column -= 1;
    }
  }
  return operations.reverse();
}

function wordSubstitutionCost(expected, typed) {
  // Keep the passage-level DP inexpensive. Detailed letter-level half/full
  // classification is performed only for the selected aligned word pairs.
  const difference = classifyWordDifference(expected.value, typed.value);
  if (difference === 'correct') return 0;
  return ['capitalization', 'punctuation', 'case-and-punctuation'].includes(difference) ? 1 : 2;
}

function alignWordsSmall(expectedTokens, typedTokens, expectedOffset = 0, typedOffset = 0, allowUnattemptedTail = true) {
  const rows = expectedTokens.length + 1;
  const columns = typedTokens.length + 1;
  const costs = Array.from({ length: rows }, () => new Uint32Array(columns));
  const trace = Array.from({ length: rows }, () => new Uint8Array(columns));
  for (let row = 1; row < rows; row++) {
    costs[row][0] = row * 2;
    trace[row][0] = 2;
  }
  for (let column = 1; column < columns; column++) {
    costs[0][column] = column * 2;
    trace[0][column] = 3;
  }

  for (let row = 1; row < rows; row++) {
    for (let column = 1; column < columns; column++) {
      const expected = expectedTokens[row - 1];
      const typed = typedTokens[column - 1];
      const substitution = costs[row - 1][column - 1] + wordSubstitutionCost(expected, typed);
      const omission = costs[row - 1][column] + 2;
      const insertion = costs[row][column - 1] + 2;
      let best = Math.min(substitution, omission, insertion);
      let operation = substitution === best ? 1 : omission === best ? 2 : 3;

      // RKC-style boundary corrections are first-class DP transitions:
      // one reference word typed as two fragments (split), two reference
      // words typed without a space (merge), or two adjacent words reversed.
      if (row >= 1 && column >= 2) {
        const typedPair = typedTokens[column - 2].value + typedTokens[column - 1].value;
        if (normalizeBoundaryText(expected.value) === normalizeBoundaryText(typedPair)) {
          const splitCost = costs[row - 1][column - 2] + 1;
          if (splitCost < best) {
            best = splitCost;
            operation = 4;
          }
        }
      }
      if (row >= 2 && column >= 1) {
        const expectedPair = expectedTokens[row - 2].value + expectedTokens[row - 1].value;
        if (normalizeBoundaryText(expectedPair) === normalizeBoundaryText(typed.value)) {
          const mergeCost = costs[row - 2][column - 1] + 1;
          if (mergeCost < best) {
            best = mergeCost;
            operation = 5;
          }
        }
      }
      if (row >= 2 && column >= 2) {
        const firstExpected = expectedTokens[row - 2].value;
        const secondExpected = expectedTokens[row - 1].value;
        const firstTyped = typedTokens[column - 2].value;
        const secondTyped = typedTokens[column - 1].value;
        if (normalizeBoundaryText(firstExpected) === normalizeBoundaryText(secondTyped) &&
            normalizeBoundaryText(secondExpected) === normalizeBoundaryText(firstTyped)) {
          const transpositionCost = costs[row - 2][column - 2] + 1;
          if (transpositionCost < best) {
            best = transpositionCost;
            operation = 6;
          }
        }
      }

      costs[row][column] = best;
      trace[row][column] = operation;
    }
  }

  // Only the outermost attempt may leave the trailing reference tail
  // unattempted. Hirschberg's recursive chunks must align strictly so omitted
  // words in the middle of a long passage remain diagnosed as omissions.
  let endRow = expectedTokens.length;
  if (allowUnattemptedTail) {
    endRow = 0;
    let bestEndCost = Number.POSITIVE_INFINITY;
    for (let candidateRow = 0; candidateRow <= expectedTokens.length; candidateRow += 1) {
      const candidateCost = costs[candidateRow][typedTokens.length];
      if (candidateCost < bestEndCost || (candidateCost === bestEndCost && candidateRow > endRow)) {
        bestEndCost = candidateCost;
        endRow = candidateRow;
      }
    }
  }

  const aligned = [];
  let row = endRow;
  let column = typedTokens.length;
  while (row > 0 || column > 0) {
    const operation = trace[row][column];
    if (operation === 6 && row >= 2 && column >= 2) {
      const firstExpected = expectedTokens[row - 2];
      const secondExpected = expectedTokens[row - 1];
      const firstTyped = typedTokens[column - 2];
      const secondTyped = typedTokens[column - 1];
      const expectedText = firstExpected.value + ' ' + secondExpected.value;
      const typedText = firstTyped.value + ' ' + secondTyped.value;
      aligned.push({
        expectedIndex: row - 2 + expectedOffset,
        expectedIndexEnd: row - 1 + expectedOffset,
        typedIndex: column - 2 + typedOffset,
        typedIndexEnd: column - 1 + typedOffset,
        expected: expectedText,
        typed: typedText,
        status: 'partial',
        errorType: 'transposition',
        characterDiffs: alignWordCharacters(expectedText, typedText)
      });
      row -= 2;
      column -= 2;
    } else if (operation === 5 && row >= 2 && column >= 1) {
      const firstExpected = expectedTokens[row - 2];
      const secondExpected = expectedTokens[row - 1];
      const typed = typedTokens[column - 1];
      const expectedText = firstExpected.value + ' ' + secondExpected.value;
      aligned.push({
        expectedIndex: row - 2 + expectedOffset,
        expectedIndexEnd: row - 1 + expectedOffset,
        typedIndex: column - 1 + typedOffset,
        typedIndexEnd: column - 1 + typedOffset,
        expected: expectedText,
        typed: typed.value,
        status: 'partial',
        errorType: 'spacing-merge',
        spacingError: { expected: ' ', typed: '', paragraphBreak: false, tabDifference: false },
        characterDiffs: alignWordCharacters(expectedText, typed.value)
      });
      row -= 2;
      column -= 1;
    } else if (operation === 4 && row >= 1 && column >= 2) {
      const expected = expectedTokens[row - 1];
      const firstTyped = typedTokens[column - 2];
      const secondTyped = typedTokens[column - 1];
      const typedText = firstTyped.value + ' ' + secondTyped.value;
      aligned.push({
        expectedIndex: row - 1 + expectedOffset,
        expectedIndexEnd: row - 1 + expectedOffset,
        typedIndex: column - 2 + typedOffset,
        typedIndexEnd: column - 1 + typedOffset,
        expected: expected.value,
        typed: typedText,
        status: 'partial',
        errorType: 'spacing-split',
        spacingError: { expected: '', typed: ' ', paragraphBreak: false, tabDifference: false },
        characterDiffs: alignWordCharacters(expected.value, typedText)
      });
      row -= 1;
      column -= 2;
    } else if (row > 0 && column > 0 && operation === 1) {
      const expected = expectedTokens[row - 1];
      const typed = typedTokens[column - 1];
      const { errorType, status } = classifyWordMapping(expected.value, typed.value);
      aligned.push({
        expectedIndex: row - 1 + expectedOffset,
        typedIndex: column - 1 + typedOffset,
        expected: expected.value,
        typed: typed.value,
        status,
        errorType,
        characterDiffs: status === 'correct' ? [] : alignWordCharacters(expected.value, typed.value)
      });
      row--;
      column--;
    } else if (row > 0 && (column === 0 || operation === 2)) {
      aligned.push({
        expectedIndex: row - 1 + expectedOffset, typedIndex: -1,
        expected: expectedTokens[row - 1].value, typed: '',
        status: 'missing', errorType: 'omission',
        characterDiffs: alignWordCharacters(expectedTokens[row - 1].value, '')
      });
      row--;
    } else {
      aligned.push({
        expectedIndex: -1, typedIndex: column - 1 + typedOffset,
        expected: '', typed: typedTokens[column - 1].value,
        status: 'extra', errorType: 'insertion',
        characterDiffs: alignWordCharacters('', typedTokens[column - 1].value)
      });
      column--;
    }
  }
  const ordered = aligned.reverse();
  Object.defineProperty(ordered, 'attemptedExpectedCount', { value: endRow, enumerable: false });
  return ordered;
}

function lastWordAlignmentCosts(expectedTokens, typedTokens, reverseBoundary = false) {
  const columns = typedTokens.length + 1;
  const expectedBoundary = expectedTokens.map(token => normalizeBoundaryText(token.value));
  const typedBoundary = typedTokens.map(token => normalizeBoundaryText(token.value));
  let twoRowsBack = new Uint32Array(columns);
  let previous = new Uint32Array(columns);
  let current = new Uint32Array(columns);
  for (let column = 0; column < columns; column++) previous[column] = column * 2;

  for (let row = 1; row <= expectedTokens.length; row++) {
    current[0] = row * 2;
    for (let column = 1; column < columns; column++) {
      const expected = expectedTokens[row - 1];
      const typed = typedTokens[column - 1];
      const substitution = previous[column - 1] + wordSubstitutionCost(expected, typed);
      const omission = previous[column] + 2;
      const insertion = current[column - 1] + 2;
      let best = Math.min(substitution, omission, insertion);

      if (column >= 2) {
        const typedPair = reverseBoundary
          ? typedBoundary[column - 1] + typedBoundary[column - 2]
          : typedBoundary[column - 2] + typedBoundary[column - 1];
        if (expectedBoundary[row - 1] === typedPair) {
          best = Math.min(best, previous[column - 2] + 1);
        }
      }
      if (row >= 2 && column >= 1) {
        const expectedPair = reverseBoundary
          ? expectedBoundary[row - 1] + expectedBoundary[row - 2]
          : expectedBoundary[row - 2] + expectedBoundary[row - 1];
        if (expectedPair === typedBoundary[column - 1]) {
          best = Math.min(best, twoRowsBack[column - 1] + 1);
        }
      }
      if (row >= 2 && column >= 2) {
        if (expectedBoundary[row - 2] === typedBoundary[column - 1] &&
            expectedBoundary[row - 1] === typedBoundary[column - 2]) {
          best = Math.min(best, twoRowsBack[column - 2] + 1);
        }
      }
      current[column] = best;
    }
    [twoRowsBack, previous, current] = [previous, current, twoRowsBack];
  }
  return previous;
}

/**
 * Cost for aligning each expected-prefix length against the complete typed
 * sequence. Unlike lastWordAlignmentCosts (used by Hirschberg column splits),
 * this vector is indexed by expected/reference rows.
 */
function expectedPrefixAlignmentCosts(expectedTokens, typedTokens) {
  const columns = typedTokens.length + 1;
  const expectedBoundary = expectedTokens.map(token => normalizeBoundaryText(token.value));
  const typedBoundary = typedTokens.map(token => normalizeBoundaryText(token.value));
  let twoRowsBack = new Uint32Array(columns);
  let previous = new Uint32Array(columns);
  let current = new Uint32Array(columns);
  const costsByExpectedPrefix = new Uint32Array(expectedTokens.length + 1);
  for (let column = 0; column < columns; column++) previous[column] = column * 2;
  costsByExpectedPrefix[0] = previous[typedTokens.length];

  for (let row = 1; row <= expectedTokens.length; row++) {
    current[0] = row * 2;
    for (let column = 1; column < columns; column++) {
      const expected = expectedTokens[row - 1];
      const typed = typedTokens[column - 1];
      const substitution = previous[column - 1] + wordSubstitutionCost(expected, typed);
      const omission = previous[column] + 2;
      const insertion = current[column - 1] + 2;
      let best = Math.min(substitution, omission, insertion);

      // Keep the large-passage prefix search consistent with the full DP:
      // split words, joined words and adjacent transpositions are one half
      // mistake, not a substitution plus an omission/insertion.
      if (column >= 2) {
        const typedPair = typedBoundary[column - 2] + typedBoundary[column - 1];
        if (expectedBoundary[row - 1] === typedPair) {
          best = Math.min(best, previous[column - 2] + 1);
        }
      }
      if (row >= 2 && column >= 1) {
        const expectedPair = expectedBoundary[row - 2] + expectedBoundary[row - 1];
        if (expectedPair === typedBoundary[column - 1]) {
          best = Math.min(best, twoRowsBack[column - 1] + 1);
        }
      }
      if (row >= 2 && column >= 2) {
        if (expectedBoundary[row - 2] === typedBoundary[column - 1] &&
            expectedBoundary[row - 1] === typedBoundary[column - 2]) {
          best = Math.min(best, twoRowsBack[column - 2] + 1);
        }
      }
      current[column] = best;
    }
    [twoRowsBack, previous, current] = [previous, current, twoRowsBack];
    costsByExpectedPrefix[row] = previous[typedTokens.length];
  }
  return costsByExpectedPrefix;
}

/**
 * Hirschberg alignment keeps the full-passage word map correct even when a
 * very long passage would exceed the memory cap of the ordinary DP matrix.
 */
function alignWordsLinearSpace(expectedTokens, typedTokens, expectedOffset = 0, typedOffset = 0) {
  const expectedLength = expectedTokens.length;
  const typedLength = typedTokens.length;

  if (!expectedLength) {
    return typedTokens.map((token, index) => ({
      expectedIndex: -1, typedIndex: index + typedOffset,
      expected: '', typed: token.value, status: 'extra', errorType: 'insertion',
      characterDiffs: alignWordCharacters('', token.value)
    }));
  }
  if (!typedLength) {
    return expectedTokens.map((token, index) => ({
      expectedIndex: index + expectedOffset, typedIndex: -1,
      expected: token.value, typed: '', status: 'missing', errorType: 'omission',
      characterDiffs: alignWordCharacters(token.value, '')
    }));
  }
  if (expectedLength <= 1 || typedLength <= 1 || expectedLength * typedLength <= 12000) {
    return alignWordsSmall(expectedTokens, typedTokens, expectedOffset, typedOffset, false);
  }

  const middle = Math.floor(expectedLength / 2);
  const leftExpected = expectedTokens.slice(0, middle);
  const rightExpected = expectedTokens.slice(middle).reverse();
  const reverseTyped = typedTokens.slice().reverse();

  const leftCosts = lastWordAlignmentCosts(leftExpected, typedTokens);
  const rightCosts = lastWordAlignmentCosts(rightExpected, reverseTyped, true);
  let split = 0;
  let bestCost = Number.POSITIVE_INFINITY;
  for (let column = 0; column <= typedLength; column++) {
    const cost = leftCosts[column] + rightCosts[typedLength - column];
    if (cost < bestCost) {
      bestCost = cost;
      split = column;
    }
  }

  const left = alignWordsLinearSpace(
    expectedTokens.slice(0, middle),
    typedTokens.slice(0, split),
    expectedOffset,
    typedOffset
  );
  const right = alignWordsLinearSpace(
    expectedTokens.slice(middle),
    typedTokens.slice(split),
    expectedOffset + middle,
    typedOffset + split
  );
  return left.concat(right);
}

function alignWords(expectedTokens, typedTokens) {
  const cellCount = (expectedTokens.length + 1) * (typedTokens.length + 1);
  if (cellCount <= 4000000) return alignWordsSmall(expectedTokens, typedTokens);

  // Find the best end of the attempted reference span with a linear-memory
  // pass, then run Hirschberg only over that prefix. This prevents the full
  // untyped passage tail from being reported as omissions on long tests.
  const costs = expectedPrefixAlignmentCosts(expectedTokens, typedTokens);
  let endRow = 0;
  let bestCost = Number.POSITIVE_INFINITY;
  for (let row = 0; row <= expectedTokens.length; row += 1) {
    const cost = costs[row];
    if (cost < bestCost || (cost === bestCost && row > endRow)) {
      bestCost = cost;
      endRow = row;
    }
  }
  const aligned = alignWordsLinearSpace(expectedTokens.slice(0, endRow), typedTokens);
  Object.defineProperty(aligned, 'attemptedExpectedCount', { value: endRow, enumerable: false });
  return aligned;
}

function normalizeBoundaryText(value) {
  return stripPunctuation(normalizeComparisonText(value))
    .replace(/\s+/gu, '')
    .toLocaleLowerCase();
}

/**
 * Collapse word-boundary mistakes into one RKC-style spacing/transposition
 * diagnostic. A missing space between two words must not become an omitted
 * word plus a wrong-word substitution in the final report.
 */
function coalesceBoundaryDiagnostics(alignedRows, expectedTokens, typedTokens, typedSource) {
  const rows = [];
  let attemptedExpectedCount = Number(alignedRows.attemptedExpectedCount ?? expectedTokens.length);
  let index = 0;

  while (index < alignedRows.length) {
    const current = alignedRows[index];
    const next = alignedRows[index + 1];
    const third = alignedRows[index + 2];

    // A Hirschberg cut can separate the two sides of a transposition. The
    // recursive alignments then return missing, correct, extra instead of
    // the single two-word transposition row produced by the full DP.
    if (current?.status === 'missing' &&
        next?.status === 'correct' &&
        third?.status === 'extra' &&
        current.expectedIndex >= 0 &&
        next.expectedIndex === current.expectedIndex + 1 &&
        next.typedIndex >= 0 &&
        third.typedIndex === next.typedIndex + 1) {
      const firstExpected = expectedTokens[current.expectedIndex]?.value || '';
      const secondExpected = expectedTokens[next.expectedIndex]?.value || '';
      const firstTyped = typedTokens[next.typedIndex]?.value || '';
      const secondTyped = typedTokens[third.typedIndex]?.value || '';
      if (normalizeBoundaryText(firstExpected) === normalizeBoundaryText(secondTyped) &&
          normalizeBoundaryText(secondExpected) === normalizeBoundaryText(firstTyped)) {
        const expectedText = firstExpected + ' ' + secondExpected;
        const typedText = firstTyped + ' ' + secondTyped;
        rows.push({
          expectedIndex: current.expectedIndex,
          expectedIndexEnd: next.expectedIndex,
          typedIndex: next.typedIndex,
          typedIndexEnd: third.typedIndex,
          expected: expectedText,
          typed: typedText,
          status: 'partial',
          errorType: 'transposition',
          characterDiffs: alignWordCharacters(expectedText, typedText)
        });
        index += 3;
        continue;
      }
    }

    if (current && next) {
      const mapped = current.typedIndex >= 0 ? current : (next.typedIndex >= 0 ? next : null);
      const skipped = current.status === 'missing' ? current : (next.status === 'missing' ? next : null);
      if (mapped && skipped &&
          mapped.typedIndex >= 0 && skipped.expectedIndex >= 0 &&
          mapped.expectedIndex >= 0 &&
          Math.abs(mapped.expectedIndex - skipped.expectedIndex) === 1) {
        const expectedStart = Math.min(mapped.expectedIndex, skipped.expectedIndex);
        if (expectedStart + 1 < expectedTokens.length) {
          const expectedPair = expectedTokens[expectedStart].value + expectedTokens[expectedStart + 1].value;
          const typedWord = typedTokens[mapped.typedIndex]?.value || '';
          if (normalizeBoundaryText(expectedPair) === normalizeBoundaryText(typedWord)) {
            const expectedText = expectedTokens[expectedStart].value + ' ' + expectedTokens[expectedStart + 1].value;
            rows.push({
              expectedIndex: expectedStart,
              expectedIndexEnd: expectedStart + 1,
              typedIndex: mapped.typedIndex,
              typedIndexEnd: mapped.typedIndex,
              expected: expectedText,
              typed: typedWord,
              status: 'partial',
              errorType: 'spacing-merge',
              spacingError: { expected: ' ', typed: '', paragraphBreak: false, tabDifference: false },
              characterDiffs: alignWordCharacters(expectedText, typedWord)
            });
            index += 2;
            continue;
          }
        }
      }
    }

    // A split word may align as a partial match followed by an inserted
    // fragment (for example "conserv" + "ation"). Coalesce it as one spacing
    // error, irrespective of whether the DP chose substitution or insertion.
    if (current && next &&
        current.expectedIndex >= 0 && current.typedIndex >= 0 &&
        next.expectedIndex === -1 &&
        next.typedIndex === current.typedIndex + 1) {
      const expectedWord = expectedTokens[current.expectedIndex]?.value || '';
      const typedPair = (typedTokens[current.typedIndex]?.value || '') +
        (typedTokens[next.typedIndex]?.value || '');
      if (normalizeBoundaryText(expectedWord) === normalizeBoundaryText(typedPair)) {
        const typedText = typedTokens[current.typedIndex].value + ' ' + typedTokens[next.typedIndex].value;
        rows.push({
          expectedIndex: current.expectedIndex,
          expectedIndexEnd: current.expectedIndex,
          typedIndex: current.typedIndex,
          typedIndexEnd: next.typedIndex,
          expected: expectedWord,
          typed: typedText,
          status: 'partial',
          errorType: 'spacing-split',
          spacingError: { expected: '', typed: ' ', paragraphBreak: false, tabDifference: false },
          characterDiffs: alignWordCharacters(expectedWord, typedText)
        });
        index += 2;
        continue;
      }
    }

    // Some DP paths express a split word as: missing reference word,
    // extra fragment, extra fragment. Coalesce that exact three-row shape.
    if (current && next && third &&
        current.status === 'missing' &&
        next.status === 'extra' &&
        third.status === 'extra' &&
        next.typedIndex >= 0 &&
        third.typedIndex === next.typedIndex + 1) {
      const expectedWord = expectedTokens[current.expectedIndex]?.value || '';
      const typedPair = (typedTokens[next.typedIndex]?.value || '') +
        (typedTokens[third.typedIndex]?.value || '');
      if (normalizeBoundaryText(expectedWord) === normalizeBoundaryText(typedPair)) {
        const typedText = typedTokens[next.typedIndex].value + ' ' + typedTokens[third.typedIndex].value;
        rows.push({
          expectedIndex: current.expectedIndex,
          expectedIndexEnd: current.expectedIndex,
          typedIndex: next.typedIndex,
          typedIndexEnd: third.typedIndex,
          expected: expectedWord,
          typed: typedText,
          status: 'partial',
          errorType: 'spacing-split',
          spacingError: { expected: '', typed: ' ', paragraphBreak: false, tabDifference: false },
          characterDiffs: alignWordCharacters(expectedWord, typedText)
        });
        index += 3;
        continue;
      }
    }

    // The DP can map the second fragment and leave the first fragment
    // as an insertion: extra fragment, then mapped fragment.
    if (current && next &&
        current.status === 'extra' &&
        current.typedIndex >= 0 &&
        next.expectedIndex >= 0 &&
        next.typedIndex === current.typedIndex + 1) {
      const expectedWord = expectedTokens[next.expectedIndex]?.value || '';
      const typedPair = (typedTokens[current.typedIndex]?.value || '') +
        (typedTokens[next.typedIndex]?.value || '');
      if (normalizeBoundaryText(expectedWord) === normalizeBoundaryText(typedPair)) {
        const typedText = typedTokens[current.typedIndex].value + ' ' + typedTokens[next.typedIndex].value;
        rows.push({
          expectedIndex: next.expectedIndex,
          expectedIndexEnd: next.expectedIndex,
          typedIndex: current.typedIndex,
          typedIndexEnd: next.typedIndex,
          expected: expectedWord,
          typed: typedText,
          status: 'partial',
          errorType: 'spacing-split',
          spacingError: { expected: '', typed: ' ', paragraphBreak: false, tabDifference: false },
          characterDiffs: alignWordCharacters(expectedWord, typedText)
        });
        index += 2;
        continue;
      }
    }

    if (current && next &&
        current.expectedIndex >= 0 && current.typedIndex >= 0 &&
        (next.expectedIndex === -1 || next.expectedIndex === current.expectedIndex + 1) &&
        next.typedIndex === current.typedIndex + 1) {
      const expectedWord = expectedTokens[current.expectedIndex]?.value || '';
      const typedPair = (typedTokens[current.typedIndex]?.value || '') +
        (typedTokens[next.typedIndex]?.value || '');
      if (normalizeBoundaryText(expectedWord) === normalizeBoundaryText(typedPair)) {
        const typedText = typedTokens[current.typedIndex].value + ' ' + typedTokens[next.typedIndex].value;
        rows.push({
          expectedIndex: current.expectedIndex,
          expectedIndexEnd: current.expectedIndex,
          typedIndex: current.typedIndex,
          typedIndexEnd: next.typedIndex,
          expected: expectedWord,
          typed: typedText,
          status: 'partial',
          errorType: 'spacing-split',
          spacingError: { expected: '', typed: ' ', paragraphBreak: false, tabDifference: false },
          characterDiffs: alignWordCharacters(expectedWord, typedText)
        });
        index += 2;
        continue;
      }
    }

    if (current && next &&
        current.expectedIndex >= 0 && current.typedIndex >= 0 &&
        next.expectedIndex === current.expectedIndex + 1 &&
        next.typedIndex === current.typedIndex + 1 &&
        current.status !== 'correct' && next.status !== 'correct') {
      const firstExpected = expectedTokens[current.expectedIndex]?.value || '';
      const secondExpected = expectedTokens[next.expectedIndex]?.value || '';
      const firstTyped = typedTokens[current.typedIndex]?.value || '';
      const secondTyped = typedTokens[next.typedIndex]?.value || '';
      if (normalizeBoundaryText(firstExpected) === normalizeBoundaryText(secondTyped) &&
          normalizeBoundaryText(secondExpected) === normalizeBoundaryText(firstTyped)) {
        const expectedText = firstExpected + ' ' + secondExpected;
        const typedText = firstTyped + ' ' + secondTyped;
        rows.push({
          expectedIndex: current.expectedIndex,
          expectedIndexEnd: next.expectedIndex,
          typedIndex: current.typedIndex,
          typedIndexEnd: next.typedIndex,
          expected: expectedText,
          typed: typedText,
          status: 'partial',
          errorType: 'transposition',
          characterDiffs: alignWordCharacters(expectedText, typedText)
        });
        index += 2;
        continue;
      }
    }

    rows.push(current);
    index += 1;
  }

  // A final partial token is an incomplete-word full mistake even when the
  // DP alignment appended trailing omissions after its best token match.
  if (typedTokens.length) {
    const finalTypedIndex = typedTokens.length - 1;
    const finalToken = typedTokens[finalTypedIndex].value;
    const mapped = rows.find(entry => entry.typedIndex === finalTypedIndex && entry.expectedIndex >= 0);
    if (mapped) {
      const expected = normalizeBoundaryText(mapped.expected);
      const typed = normalizeBoundaryText(finalToken);
      if (typed && expected.startsWith(typed) && typed.length < expected.length) {
        mapped.status = 'wrong';
        mapped.errorType = 'incomplete-word';
        const finalExpectedIndex = mapped.expectedIndexEnd ?? mapped.expectedIndex;
        // Trailing reference omissions after the incomplete final token are
        // unattempted, while omissions before that token remain real errors.
        for (let rowIndex = rows.length - 1; rowIndex >= 0; rowIndex -= 1) {
          const row = rows[rowIndex];
          if (row.status === 'missing' && row.expectedIndex > finalExpectedIndex) rows.splice(rowIndex, 1);
        }
        attemptedExpectedCount = Math.min(attemptedExpectedCount, finalExpectedIndex + 1);
      }
    }
  }

  Object.defineProperty(rows, 'attemptedExpectedCount', {
    value: attemptedExpectedCount,
    enumerable: false
  });
  return rows;
}

/**
 * Incremental passage-to-typing word aligner for the live cursor.
 * It adds only newly completed typed words (one DP column each), avoiding a
 * full passage re-analysis on every key press.
 */
/**
 * Live RKC-style word-to-word reference mapping.
 *
 * The current reference word is determined by the number of completed typed
 * words, never by searching the entire passage for a repeated token. Each
 * completed typed word maps to the same ordinal reference word and is marked
 * correct / partial / wrong. Words beyond the source passage are marked extra.
 *
 * The final result report still uses full sequence alignment so omissions and
 * insertions can be diagnosed separately without changing exam scoring.
 */
export function createLiveWordAligner(expectedText) {
  const expectedTokens = tokenizeWithOffsets(expectedText);
  const typedTokens = [];
  const wordStates = [];
  let expectedCursor = 0;

  function append(word) {
    const typed = { value: String(word ?? '') };
    if (!typed.value) return null;

    const typedIndex = typedTokens.length;
    typedTokens.push(typed);

    const previous = wordStates[wordStates.length - 1];
    if (previous && previous.expectedIndex >= 0) {
      const previousExpectedIndex = previous.expectedIndex;
      const previousExpected = expectedTokens[previousExpectedIndex]?.value || '';

      // A space inserted inside a reference word: keep the fragments attached
      // to the same reference word and do not advance the reference cursor.
      if (previous.typedIndexEnd === typedIndex - 1 &&
          normalizeBoundaryText(previousExpected) ===
            normalizeBoundaryText(previous.typed + typed.value)) {
        previous.typed += ' ' + typed.value;
        previous.typedIndexEnd = typedIndex;
        previous.status = 'partial';
        previous.errorType = 'spacing-split';
        previous.spacingError = { expected: '', typed: ' ' };
        previous.characterDiffs = alignWordCharacters(previousExpected, previous.typed);
        return previous;
      }

      // Adjacent reference words typed in reverse order count as one half
      // transposition and consume both reference words.
      if (expectedCursor < expectedTokens.length &&
          expectedCursor === previousExpectedIndex + 1 &&
          normalizeBoundaryText(previous.typed) ===
            normalizeBoundaryText(expectedTokens[expectedCursor]?.value) &&
          normalizeBoundaryText(typed.value) === normalizeBoundaryText(previousExpected)) {
        const secondExpected = expectedTokens[expectedCursor].value;
        previous.expected = previousExpected + ' ' + secondExpected;
        previous.expectedIndexEnd = expectedCursor;
        previous.typed += ' ' + typed.value;
        previous.typedIndexEnd = typedIndex;
        previous.status = 'partial';
        previous.errorType = 'transposition';
        previous.characterDiffs = alignWordCharacters(previous.expected, previous.typed);
        expectedCursor += 1;
        return previous;
      }
    }

    const expected = expectedTokens[expectedCursor] || null;
    if (!expected) {
      const entry = {
        expectedIndex: -1,
        expectedIndexEnd: -1,
        typedIndex,
        typedIndexEnd: typedIndex,
        expected: '',
        typed: typed.value,
        status: 'extra',
        errorType: 'insertion',
        characterDiffs: alignWordCharacters('', typed.value)
      };
      wordStates.push(entry);
      return entry;
    }

    // One typed token can cover two reference words when the student omits
    // the space between them. Mark both passage words and advance by two.
    const nextExpected = expectedTokens[expectedCursor + 1];
    if (nextExpected &&
        normalizeBoundaryText(expected.value + nextExpected.value) === normalizeBoundaryText(typed.value)) {
      const expectedText = expected.value + ' ' + nextExpected.value;
      const entry = {
        expectedIndex: expectedCursor,
        expectedIndexEnd: expectedCursor + 1,
        typedIndex,
        typedIndexEnd: typedIndex,
        expected: expectedText,
        typed: typed.value,
        status: 'partial',
        errorType: 'spacing-merge',
        spacingError: { expected: ' ', typed: '' },
        characterDiffs: alignWordCharacters(expectedText, typed.value)
      };
      wordStates.push(entry);
      expectedCursor += 2;
      return entry;
    }

    const { errorType, status } = classifyWordMapping(expected.value, typed.value);
    const entry = {
      expectedIndex: expectedCursor,
      expectedIndexEnd: expectedCursor,
      typedIndex,
      typedIndexEnd: typedIndex,
      expected: expected.value,
      typed: typed.value,
      status,
      errorType,
      characterDiffs: status === 'correct' ? [] : alignWordCharacters(expected.value, typed.value)
    };
    wordStates.push(entry);
    expectedCursor += 1;
    return entry;
  }

  return {
    append,
    getCurrentExpectedIndex() {
      return Math.min(expectedCursor, expectedTokens.length);
    },
    getLastMatchedExpectedIndex() {
      return Math.min(expectedCursor - 1, expectedTokens.length - 1);
    },
    getWordStates() {
      return wordStates;
    },
    get expectedWordCount() {
      return expectedTokens.length;
    },
    get typedWordCount() {
      return typedTokens.length;
    }
  };
}

export function analyzeTyping(expectedText, typedText) {
  const expectedSource = String(expectedText ?? '');
  const typedSource = String(typedText ?? '');
  const expectedTokens = tokenizeWithOffsets(expectedSource);
  const typedTokens = tokenizeWithOffsets(typedSource);
  const alignedRows = alignWords(expectedTokens, typedTokens);
  const rows = coalesceBoundaryDiagnostics(alignedRows, expectedTokens, typedTokens, typedSource);
  const attemptedReferenceWords = Math.min(expectedTokens.length, Number(rows.attemptedExpectedCount ?? expectedTokens.length));
  const typedEndsWithSeparator = /\s$/u.test(typedSource);
  const attemptedReferenceEnd = attemptedReferenceWords
    ? (typedEndsWithSeparator && attemptedReferenceWords < expectedTokens.length
      ? expectedTokens[attemptedReferenceWords].start
      : (attemptedReferenceWords < expectedTokens.length
        ? expectedTokens[attemptedReferenceWords - 1].end
        : expectedSource.length))
    : 0;
  const wordStats = {
    referenceWords: expectedTokens.length,
    attemptedReferenceWords,
    unattemptedWords: Math.max(0, expectedTokens.length - attemptedReferenceWords),
    typedWords: typedTokens.length,
    exactWords: 0,
    substitutions: 0,
    spellingErrors: 0,
    omissions: 0,
    extraWords: 0,
    capitalizationErrors: 0,
    punctuationErrors: 0,
    transpositionErrors: 0,
    spacingErrors: 0,
    paragraphBreakErrors: 0,
    tabErrors: 0
  };
  const characterStats = {
    correctCharacters: 0,
    correctStrokes: 0,
    substitutions: 0,
    missingCharacters: 0,
    extraCharacters: 0
  };
  let fullMistakes = 0;
  let halfMistakes = 0;

  for (const entry of rows) {
    if (entry.status === 'correct') {
      wordStats.exactWords += 1;
      characterStats.correctCharacters += graphemes(normalizeComparisonText(entry.expected)).length;
      characterStats.correctStrokes += strokeCodePoints(entry.expected).length;
    } else if (entry.status === 'missing') {
      wordStats.omissions += 1;
      fullMistakes += 1;
      characterStats.missingCharacters += graphemes(entry.expected).length;
    } else if (entry.status === 'extra') {
      wordStats.extraWords += 1;
      fullMistakes += 1;
      characterStats.extraCharacters += graphemes(entry.typed).length;
    } else {
      characterStats.correctStrokes += countMatchingCodePoints(entry.expected, entry.typed);
      if (entry.status === 'wrong') {
        wordStats.substitutions += 1;
        fullMistakes += 1;
      } else {
        halfMistakes += 1;
        if (entry.errorType === 'spelling') wordStats.spellingErrors += 1;
        if (entry.errorType === 'capitalization' || entry.errorType === 'case-and-punctuation') wordStats.capitalizationErrors += 1;
        if (entry.errorType === 'punctuation' || entry.errorType === 'case-and-punctuation') wordStats.punctuationErrors += 1;
        if (entry.errorType === 'spacing-merge' || entry.errorType === 'spacing-split') wordStats.spacingErrors += 1;
        if (entry.errorType === 'transposition') wordStats.transpositionErrors += 1;
      }
      for (const diff of entry.characterDiffs) {
        if (diff.type === 'equal') characterStats.correctCharacters += 1;
        else if (diff.type === 'substitution') characterStats.substitutions += 1;
        else if (diff.type === 'missing') characterStats.missingCharacters += 1;
        else if (diff.type === 'extra') characterStats.extraCharacters += 1;
      }
    }
  }

  for (let index = 1; index < rows.length; index += 1) {
    const previous = rows[index - 1];
    const current = rows[index];
    const previousExpectedEnd = previous.expectedIndexEnd ?? previous.expectedIndex;
    const previousTypedEnd = previous.typedIndexEnd ?? previous.typedIndex;
    if (previous.expectedIndex < 0 || current.expectedIndex < 0 ||
        previous.typedIndex < 0 || current.typedIndex < 0 ||
        current.expectedIndex !== previousExpectedEnd + 1 ||
        current.typedIndex !== previousTypedEnd + 1) continue;
    const expectedGap = expectedSource.slice(
      expectedTokens[previousExpectedEnd].end,
      expectedTokens[current.expectedIndex].start
    );
    const typedGap = typedSource.slice(
      typedTokens[previousTypedEnd].end,
      typedTokens[current.typedIndex].start
    );
    characterStats.correctStrokes += countMatchingCodePoints(expectedGap, typedGap);
    for (const diff of alignWordCharacters(expectedGap, typedGap)) {
      if (diff.type === 'equal') characterStats.correctCharacters += 1;
      else if (diff.type === 'substitution') characterStats.substitutions += 1;
      else if (diff.type === 'missing') characterStats.missingCharacters += 1;
      else if (diff.type === 'extra') characterStats.extraCharacters += 1;
    }
    if (expectedGap !== typedGap) {
      const paragraphBreak = expectedGap.includes('\n') !== typedGap.includes('\n');
      const tabDifference = expectedGap.includes('\t') !== typedGap.includes('\t');
      current.spacingError = {
        expected: expectedGap,
        typed: typedGap,
        paragraphBreak,
        tabDifference
      };
      wordStats.spacingErrors += 1;
      halfMistakes += 1;
      if (paragraphBreak) wordStats.paragraphBreakErrors += 1;
      if (tabDifference) wordStats.tabErrors += 1;
    }
  }

  const characterErrors = characterStats.substitutions + characterStats.missingCharacters + characterStats.extraCharacters;
  const totalMistakes = fullMistakes + halfMistakes / 2;
  return {
    summary: {
      fullMistakes,
      halfMistakes,
      totalMistakes,
      // Count affected word rows, not error labels: a word with both case
      // and punctuation differences is still one affected word.
      // A boundary spacing difference on an otherwise-correct word is
      // one word-level mistake; a row already flagged for another reason is
      // counted only once.
      wordErrorCount: rows.filter(entry => entry.status !== 'correct').length +
        rows.filter(entry => entry.status === 'correct' && entry.spacingError).length,
      characterErrors,
      exactWords: wordStats.exactWords,
      referenceWords: wordStats.referenceWords,
      typedWords: wordStats.typedWords
    },
    wordStats,
    characterStats,
    rows,
    attemptedReferenceEnd
  };
}

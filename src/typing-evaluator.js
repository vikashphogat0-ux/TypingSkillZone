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
  let expected = graphemes(expectedText);
  let typed = graphemes(typedText);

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

  let previous = new Uint32Array(typed.length + 1);
  let current = new Uint32Array(typed.length + 1);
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

  // Keep the examination's established character-position scoring formula.
  // Edit-distance alignment is used for diagnostics and word mapping only.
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

function stripPunctuation(value) {
  return String(value ?? '').replace(/[\p{P}\p{S}]/gu, '');
}

function classifyWordDifference(expected, typed) {
  if (expected === typed) return 'correct';
  const expectedLower = expected.toLocaleLowerCase();
  const typedLower = typed.toLocaleLowerCase();
  const expectedPlain = stripPunctuation(expected);
  const typedPlain = stripPunctuation(typed);
  if (expectedLower === typedLower && expected !== typed) return 'capitalization';
  if (expectedPlain === typedPlain && expected !== typed) return 'punctuation';
  if (expectedPlain.toLocaleLowerCase() === typedPlain.toLocaleLowerCase()) return 'case-and-punctuation';
  return 'spelling';
}

function alignWordCharacters(expectedWord, typedWord) {
  const expected = graphemes(expectedWord);
  const typed = graphemes(typedWord);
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
  const difference = classifyWordDifference(expected.value, typed.value);
  if (difference === 'correct') return 0;
  return ['capitalization', 'punctuation', 'case-and-punctuation'].includes(difference) ? 1 : 2;
}

function alignWordsSmall(expectedTokens, typedTokens, expectedOffset = 0, typedOffset = 0) {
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
      const best = Math.min(substitution, omission, insertion);
      costs[row][column] = best;

      // Prefer gaps over a non-exact substitution when the costs tie. This
      // protects later exact matches when passages contain repeated words.
      if (wordSubstitutionCost(expected, typed) === 0 && substitution === best) {
        trace[row][column] = 1;
      } else if (omission === best) {
        trace[row][column] = 2;
      } else if (insertion === best) {
        trace[row][column] = 3;
      } else {
        trace[row][column] = 1;
      }
    }
  }

  const aligned = [];
  let row = expectedTokens.length;
  let column = typedTokens.length;
  while (row > 0 || column > 0) {
    const operation = trace[row][column];
    if (row > 0 && column > 0 && operation === 1) {
      const expected = expectedTokens[row - 1];
      const typed = typedTokens[column - 1];
      const errorType = classifyWordDifference(expected.value, typed.value);
      const status = errorType === 'correct' ? 'correct' :
        ['capitalization', 'punctuation', 'case-and-punctuation'].includes(errorType) ? 'partial' : 'wrong';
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
  return aligned.reverse();
}

function lastWordAlignmentCosts(expectedTokens, typedTokens) {
  const columns = typedTokens.length + 1;
  let previous = new Uint32Array(columns);
  let current = new Uint32Array(columns);
  for (let column = 0; column < columns; column++) previous[column] = column * 2;

  for (let row = 1; row <= expectedTokens.length; row++) {
    current[0] = row * 2;
    for (let column = 1; column < columns; column++) {
      const substitution = previous[column - 1] +
        wordSubstitutionCost(expectedTokens[row - 1], typedTokens[column - 1]);
      const omission = previous[column] + 2;
      const insertion = current[column - 1] + 2;
      current[column] = Math.min(substitution, omission, insertion);
    }
    [previous, current] = [current, previous];
  }
  return previous;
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
    return alignWordsSmall(expectedTokens, typedTokens, expectedOffset, typedOffset);
  }

  const middle = Math.floor(expectedLength / 2);
  const leftExpected = expectedTokens.slice(0, middle);
  const rightExpected = expectedTokens.slice(middle).reverse();
  const reverseTyped = typedTokens.slice().reverse();

  const leftCosts = lastWordAlignmentCosts(leftExpected, typedTokens);
  const rightCosts = lastWordAlignmentCosts(rightExpected, reverseTyped);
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
    leftExpected,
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
  return cellCount > 4000000
    ? alignWordsLinearSpace(expectedTokens, typedTokens)
    : alignWordsSmall(expectedTokens, typedTokens);
}

/**
 * Incremental passage-to-typing word aligner for the live cursor.
 * It adds only newly completed typed words (one DP column each), avoiding a
 * full passage re-analysis on every key press.
 */
export function createLiveWordAligner(expectedText) {
  const expectedTokens = tokenizeWithOffsets(expectedText);
  const typedTokens = [];
  const traceColumns = [new Uint8Array(expectedTokens.length + 1)];
  let previous = new Uint32Array(expectedTokens.length + 1);
  for (let index = 0; index <= expectedTokens.length; index++) previous[index] = index * 2;

  function append(word) {
    const typed = { value: String(word ?? '') };
    if (!typed.value) return;
    typedTokens.push(typed);
    const column = typedTokens.length;
    const current = new Uint32Array(expectedTokens.length + 1);
    const trace = new Uint8Array(expectedTokens.length + 1);
    current[0] = column * 2;
    trace[0] = 3;

    for (let row = 1; row <= expectedTokens.length; row++) {
      const expected = expectedTokens[row - 1];
      const difference = wordSubstitutionCost(expected, typed);
      const substitution = previous[row - 1] + difference;
      const omission = current[row - 1] + 2;
      const insertion = previous[row] + 2;
      const best = Math.min(substitution, omission, insertion);
      current[row] = best;
      if (difference === 0 && substitution === best) trace[row] = 1;
      else if (omission === best) trace[row] = 2;
      else if (insertion === best) trace[row] = 3;
      else trace[row] = 1;
    }

    traceColumns.push(trace);
    previous = current;
  }

  function getLastMatchedExpectedIndex() {
    let row = expectedTokens.length;
    let column = typedTokens.length;
    let lastMatched = -1;
    while (row > 0 && column > 0) {
      const operation = traceColumns[column][row];
      if (operation === 1) {
        if (lastMatched < 0) {
          const expectedValue = expectedTokens[row - 1].value;
          const typedValue = typedTokens[column - 1].value;
          const distance = countCharacterErrors(expectedValue, typedValue);
          const maxLength = Math.max(graphemes(expectedValue).length, graphemes(typedValue).length, 1);
          const clearlyUnrelated = distance >= 3 && distance / maxLength >= 0.7;
          if (!clearlyUnrelated) lastMatched = row - 1;
        }
        row--;
        column--;
      } else if (operation === 2) {
        row--;
      } else {
        column--;
      }
    }
    return lastMatched;
  }

  return {
    append,
    getLastMatchedExpectedIndex,
    get expectedWordCount() { return expectedTokens.length; },
    get typedWordCount() { return typedTokens.length; }
  };
}

export function analyzeTyping(expectedText, typedText) {
  const expectedSource = String(expectedText ?? '');
  const typedSource = String(typedText ?? '');
  const expectedTokens = tokenizeWithOffsets(expectedSource);
  const typedTokens = tokenizeWithOffsets(typedSource);
  const rows = alignWords(expectedTokens, typedTokens);
  const wordStats = {
    referenceWords: expectedTokens.length,
    typedWords: typedTokens.length,
    exactWords: 0,
    substitutions: 0,
    omissions: 0,
    extraWords: 0,
    capitalizationErrors: 0,
    punctuationErrors: 0,
    spacingErrors: 0,
    paragraphBreakErrors: 0,
    tabErrors: 0
  };
  const characterStats = {
    correctCharacters: 0,
    substitutions: 0,
    missingCharacters: 0,
    extraCharacters: 0
  };
  let fullMistakes = 0;
  let halfMistakes = 0;

  for (const entry of rows) {
    if (entry.status === 'correct') {
      wordStats.exactWords += 1;
      characterStats.correctCharacters += graphemes(entry.expected).length;
    } else if (entry.status === 'missing') {
      wordStats.omissions += 1;
      fullMistakes += 1;
      characterStats.missingCharacters += graphemes(entry.expected).length;
    } else if (entry.status === 'extra') {
      wordStats.extraWords += 1;
      fullMistakes += 1;
      characterStats.extraCharacters += graphemes(entry.typed).length;
    } else {
      if (entry.status === 'wrong') {
        wordStats.substitutions += 1;
        fullMistakes += 1;
      } else {
        halfMistakes += 1;
        if (entry.errorType === 'capitalization' || entry.errorType === 'case-and-punctuation') wordStats.capitalizationErrors += 1;
        if (entry.errorType === 'punctuation' || entry.errorType === 'case-and-punctuation') wordStats.punctuationErrors += 1;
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
    if (previous.expectedIndex < 0 || current.expectedIndex < 0 ||
        previous.typedIndex < 0 || current.typedIndex < 0 ||
        current.expectedIndex !== previous.expectedIndex + 1 ||
        current.typedIndex !== previous.typedIndex + 1) continue;
    const expectedGap = expectedSource.slice(
      expectedTokens[previous.expectedIndex].end,
      expectedTokens[current.expectedIndex].start
    );
    const typedGap = typedSource.slice(
      typedTokens[previous.typedIndex].end,
      typedTokens[current.typedIndex].start
    );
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
      wordErrorCount: wordStats.substitutions + wordStats.omissions + wordStats.extraWords,
      characterErrors,
      exactWords: wordStats.exactWords,
      referenceWords: wordStats.referenceWords,
      typedWords: wordStats.typedWords
    },
    wordStats,
    characterStats,
    rows
  };
}

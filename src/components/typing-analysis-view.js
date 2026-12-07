function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = String(text);
  return element;
}

function formatCount(value) {
  return Number(value || 0).toLocaleString('en-IN');
}

function errorLabel(entry) {
  if (entry.status === 'missing') return 'OMITTED WORD · FULL';
  if (entry.status === 'extra') return 'EXTRA WORD · FULL';
  if (entry.errorType === 'incomplete-word') return 'INCOMPLETE WORD · FULL';
  if (entry.errorType === 'spacing-merge' || entry.errorType === 'spacing-split') return 'SPACING ERROR · HALF';
  if (entry.errorType === 'transposition') return 'WORD TRANSPOSITION · HALF';
  if (entry.errorType === 'capitalization') return 'CAPITALIZATION · HALF';
  if (entry.errorType === 'punctuation') return 'PUNCTUATION · HALF';
  if (entry.errorType === 'case-and-punctuation') return 'CASE + PUNCTUATION · HALF';
  if (entry.errorType === 'spelling') return 'SPELLING ERROR · HALF';
  if (entry.status === 'wrong') return 'WRONG WORD · FULL';
  return '';
}

function displayGap(value) {
  const text = String(value ?? '');
  if (!text) return '∅';
  return text.replace(/ /g, '·').replace(/\t/g, '⇥').replace(/\r/g, '␍').replace(/\n/g, '↵\n');
}

function appendDiagnostics(element, entry, side) {
  if (side !== 'typed') return;
  const label = errorLabel(entry);
  if (label) {
    const badge = makeElement('span', 'analysis-error-tag ' + entry.status, label);
    element.append(badge);
  }
  if (entry.spacingError) {
    const detail = makeElement('span', 'analysis-spacing-detail');
    detail.append(
      makeElement('strong', '', 'SPACE / LINE BREAK'),
      makeElement('span', 'analysis-spacing-pair', 'Expected: ' + displayGap(entry.spacingError.expected)),
      makeElement('span', 'analysis-spacing-pair', 'Typed: ' + displayGap(entry.spacingError.typed))
    );
    element.append(detail);
  }
}

function wordCell(entry, side) {
  const element = makeElement('div', 'analysis-word-cell ' + entry.status);
  const value = side === 'reference' ? entry.expected : entry.typed;
  if (!value) {
    element.append(makeElement('span', 'analysis-placeholder', side === 'reference' ? '— no source word —' : '— omitted —'));
    appendDiagnostics(element, entry, side);
    return element;
  }
  if (entry.status === 'correct') {
    element.append(makeElement('span', 'analysis-char correct', value));
    appendDiagnostics(element, entry, side);
    return element;
  }
  if (entry.status === 'missing' || entry.status === 'extra') {
    element.append(makeElement('mark', 'analysis-char error', value));
    appendDiagnostics(element, entry, side);
    return element;
  }
  const diffs = entry.characterDiffs || [];
  for (const diff of diffs) {
    const visible = side === 'reference' ? diff.expected : diff.typed;
    if (!visible) continue;
    const isError = diff.type !== 'equal';
    const span = isError
      ? makeElement('mark', 'analysis-char error', visible)
      : makeElement('span', 'analysis-char correct', visible);
    element.append(span);
  }
  appendDiagnostics(element, entry, side);
  return element;
}

function summaryCard(label, value, detail, status) {
  const card = makeElement('article', 'analysis-stat-card' + (status ? ' ' + status : ''));
  card.append(makeElement('span', 'analysis-stat-label', label));
  card.append(makeElement('strong', 'analysis-stat-value', value));
  if (detail) card.append(makeElement('small', 'analysis-stat-detail', detail));
  return card;
}

export function renderTypingAnalysis(root, analysis, expectedText, typedText, inputMetrics = {}) {
  if (!root) return;
  root.replaceChildren();
  const summary = analysis?.summary || {};
  const words = analysis?.wordStats || {};
  const chars = analysis?.characterStats || {};
  const cards = makeElement('div', 'analysis-stat-grid');
  cards.append(
    summaryCard('Correct words', formatCount(summary.exactWords), 'Exact word matches', 'success'),
    summaryCard('Words with differences', formatCount(summary.wordErrorCount), 'Affected word positions, including partial errors', summary.wordErrorCount ? 'danger' : 'success'),
    summaryCard('Full mistakes', formatCount(summary.fullMistakes), 'Word-level diagnostic category', summary.fullMistakes ? 'danger' : 'success'),
    summaryCard('Half mistakes', formatCount(summary.halfMistakes), 'Case, punctuation or spacing', summary.halfMistakes ? 'warning' : 'success'),
    summaryCard('Character errors', formatCount(summary.characterErrors), 'Only within the attempted reference span'),
    summaryCard('Spacing errors', formatCount(words.spacingErrors), 'Spaces and paragraph separators'),
    summaryCard('Not attempted', formatCount(words.unattemptedWords), 'Remaining passage · not counted as mistakes', 'neutral')
  );
  root.append(cards);

  const detail = makeElement('div', 'analysis-breakdown-grid');
  const wordBreakdown = makeElement('section', 'analysis-breakdown');
  wordBreakdown.append(makeElement('h4', '', 'Word-level analysis'));
  const wordList = makeElement('dl', 'analysis-breakdown-list');
  const wordRows = [
    ['Total reference words', words.referenceWords],
    ['Reference words attempted', words.attemptedReferenceWords],
    ['Words not attempted', words.unattemptedWords],
    ['Words typed', words.typedWords],
    ['Exact words', words.exactWords],
    ['Wrong-word substitutions', words.substitutions],
    ['Spelling errors (half)', words.spellingErrors],
    ['Word transpositions (half)', words.transpositionErrors],
    ['Spacing joins / splits (half)', words.spacingErrors],
    ['Omitted words inside attempted span', words.omissions],
    ['Extra words', words.extraWords],
    ['Capitalization differences', words.capitalizationErrors],
    ['Punctuation differences', words.punctuationErrors],
    ['Paragraph-break differences', words.paragraphBreakErrors],
    ['Tab differences', words.tabErrors]
  ];
  for (const [label, value] of wordRows) {
    wordList.append(makeElement('dt', '', label), makeElement('dd', '', formatCount(value)));
  }
  wordBreakdown.append(wordList);

  const characterBreakdown = makeElement('section', 'analysis-breakdown');
  characterBreakdown.append(makeElement('h4', '', 'Character and keyboard analysis'));
  const characterList = makeElement('dl', 'analysis-breakdown-list');
  const characterRows = [
    ['Correct characters', chars.correctCharacters],
    ['Substituted characters', chars.substitutions],
    ['Missing characters', chars.missingCharacters],
    ['Extra characters', chars.extraCharacters],
    ['Backspace presses', inputMetrics.backspacePresses],
    ['Delete presses', inputMetrics.deletePresses],
    ['Enter presses', inputMetrics.enterPresses],
    ['Tab presses', inputMetrics.tabPresses],
    ['Text input events', inputMetrics.textInputEvents]
  ];
  for (const [label, value] of characterRows) {
    characterList.append(makeElement('dt', '', label), makeElement('dd', '', formatCount(value)));
  }
  characterBreakdown.append(characterList);
  detail.append(wordBreakdown, characterBreakdown);
  root.append(detail);

  const displayLabels = {
    'screen-to-screen': 'Screen-to-Screen',
    highlighted: 'Highlighted Mode',
    'paper-to-screen': 'Paper-to-Screen'
  };
  const selectedInterface = displayLabels[inputMetrics.displayMode] || 'Interface not recorded';
  const attemptMode = inputMetrics.attemptMode === 'practice' ? 'Free Practice' :
    inputMetrics.attemptMode === 'mock' ? 'Mock Test' : 'Timed Exam';
  const note = makeElement(
    'p',
    'analysis-scoring-note',
    attemptMode + ' · ' + selectedInterface + '. Full/half and word-level categories explain the mapped differences. Your final exam score and net speed continue to use this examination profile’s configured evaluation rules.'
  );
  root.append(note);

  const comparison = makeElement('section', 'analysis-comparison');
  const heading = makeElement('div', 'analysis-comparison-heading');
  heading.append(
    makeElement('h4', '', 'Reference vs your typing'),
    makeElement('span', 'analysis-legend', 'Green: correct · Red: mismatch or omission · Amber: partial difference')
  );
  comparison.append(heading);
  if (Number(words.unattemptedWords || 0) > 0) {
    comparison.append(makeElement(
      'p',
      'analysis-unattempted-note',
      formatCount(words.unattemptedWords) + ' reference words were not reached before submission. They are shown as not attempted and are not counted as mistakes.'
    ));
  }

  const grid = makeElement('div', 'analysis-word-grid');
  const headReference = makeElement('div', 'analysis-word-grid-head', 'REFERENCE PASSAGE');
  const headTyped = makeElement('div', 'analysis-word-grid-head', 'TYPED CONTENT');
  grid.append(headReference, headTyped);
  for (const entry of analysis?.rows || []) {
    grid.append(wordCell(entry, 'reference'), wordCell(entry, 'typed'));
  }
  comparison.append(grid);
  root.append(comparison);

  const sourceText = String(expectedText || '');
  const typedValue = String(typedText || '');
  if (!sourceText && !typedValue) {
    comparison.append(makeElement('p', 'analysis-empty', 'No text was recorded for this attempt.'));
  }
}

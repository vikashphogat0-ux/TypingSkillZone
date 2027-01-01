function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = String(text);
  return element;
}

function formatCount(value) {
  const n=Number(value||0);return (Number.isFinite(n)?n:0).toLocaleString('en-IN');
}

export function errorLabel(entry) {
  if (entry.reportErrorLabel) return entry.reportErrorLabel;
  if (entry.status === 'missing') return 'OMITTED WORD · FULL';
  if (entry.status === 'extra') return 'EXTRA WORD · FULL';
  if (entry.errorType === 'incomplete-word') return 'INCOMPLETE WORD · FULL';
  // Some profiles (notably AIIMS CRE) promote spelling and transposition
  // differences to full mistakes. Respect the profile-normalized row status
  // before applying the generic diagnostic half-mistake label.
  if (entry.status === 'wrong' && entry.errorType === 'transposition') return 'WORD TRANSPOSITION · FULL';
  if (entry.status === 'wrong' && entry.errorType === 'spelling') return 'SPELLING ERROR · FULL';
  if ((entry.spacingError && entry.expected === entry.typed) || entry.errorType === 'spacing') return 'SPACING ERROR'; if (entry.status === 'wrong') return 'WRONG WORD · FULL';
  if (entry.errorType === 'spacing-merge' || entry.errorType === 'spacing-split') return 'SPACING ERROR · HALF';
  if (entry.errorType === 'transposition') return 'WORD TRANSPOSITION · HALF';
  if (entry.errorType === 'capitalization') return 'CAPITALIZATION · HALF';
  if (entry.errorType === 'punctuation') return 'PUNCTUATION · HALF';
  if (entry.errorType === 'case-and-punctuation') return 'CASE + PUNCTUATION · HALF';
  if (entry.errorType === 'spelling') return 'SPELLING ERROR · HALF';
  return '';
}

function displayGap(value) {
  const text = String(value ?? '');
  if (!text) return '[none]';
  return text.replace(/ /g, '·').replace(/\t/g, '⇥').replace(/\r/g, '␍').replace(/\n/g, '↵\n');
}

function appendDiagnostics(element, entry, side) {
  if (side !== 'typed') return;
  const label = errorLabel(entry);
  if (label) {
    const badge = makeElement('span', 'analysis-error-tag ' + entry.status, label);
    element.append(badge);
  }
  if (entry.expected && entry.typed && entry.status !== 'correct' && !entry.spacingError) {
    const detail = makeElement('span', 'analysis-character-detail');
    detail.append(
      makeElement('span', 'analysis-character-detail-expected', 'Expected: ' + entry.expected),
      makeElement('span', 'analysis-character-detail-typed', 'Typed: ' + entry.typed)
    );
    element.append(detail);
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

function reportDuration(value) {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function reportSummaryTable(analysis, inputMetrics) {
  const summary = analysis?.summary || {};
  const words = analysis?.wordStats || {};
  const keystrokes = inputMetrics.typedKeystrokes ?? inputMetrics.typedLength ?? '';
  const grossWpm = inputMetrics.grossWPM ?? inputMetrics.tentativeWPM ?? inputMetrics.gross_wpm;
  const errorCheckingPerformed = isErrorCheckingPerformed(inputMetrics);
  const netWpm = errorCheckingPerformed ? (inputMetrics.netWPM ?? inputMetrics.actualWPM ?? inputMetrics.net_wpm) : null;
  const accuracy = errorCheckingPerformed ? inputMetrics.accuracy : null;
  const marksObtained = inputMetrics.marksObtained ?? inputMetrics.marks_obtained;
  const maximumMarks = inputMetrics.maximumMarks ?? inputMetrics.maximum_marks;
  const wrongWords = inputMetrics.wrongWords ?? inputMetrics.wrong_words;
  const omittedWords = inputMetrics.omittedWords ?? inputMetrics.omitted_words;
  const extraWords = inputMetrics.extraWords ?? inputMetrics.extra_words;
  const ignoredExtraWords = inputMetrics.ignoredExtraWords ?? inputMetrics.ignored_extra_words;
  const scoredExtraWords = inputMetrics.scoredExtraWords ?? inputMetrics.scored_extra_words;
  const deductionPerError = inputMetrics.deductionPerError ?? inputMetrics.deduction_per_error;
  const totalDeduction = inputMetrics.totalDeduction ?? inputMetrics.total_deduction;
  const minimumWPM = inputMetrics.minimumWPM ?? inputMetrics.minimumWpm ?? inputMetrics.minimum_wpm;
  const minimumKeystrokes = inputMetrics.minimumKeystrokes ?? inputMetrics.minimum_keystrokes;
  const errorAllowancePercentage = inputMetrics.errorAllowancePercentage ?? inputMetrics.error_allowance_percentage;
  const ignoredErrors = inputMetrics.ignoredErrors ?? inputMetrics.ignored_errors;
  const excessErrors = inputMetrics.excessErrors ?? inputMetrics.excess_errors;
  const penaltyWords = inputMetrics.penaltyWords ?? inputMetrics.penalty_words;
  const keystrokeGateMet = inputMetrics.keystrokeGateMet ?? inputMetrics.keystroke_gate_met;
  const minimumNetKeystrokesPerHour = inputMetrics.minimumNetKeystrokesPerHour ?? inputMetrics.minimum_net_keystrokes_per_hour;
  const grossKeystrokesPerHour = inputMetrics.grossKeystrokesPerHour ?? inputMetrics.gross_keystrokes_per_hour;
  const netKeystrokesPerHour = inputMetrics.netKeystrokesPerHour ?? inputMetrics.net_keystrokes_per_hour;
  const minimumKeystrokesPerHour = inputMetrics.minimumKeystrokesPerHour ?? inputMetrics.minimum_keystrokes_per_hour;
  const correctKeystrokesPerHour = inputMetrics.correctKeystrokesPerHour ?? inputMetrics.correct_keystrokes_per_hour;
  const penaltyStrokes = inputMetrics.penaltyStrokes ?? inputMetrics.penalty_strokes;
  const minimumAccuracy = inputMetrics.minimumAccuracy ?? inputMetrics.minimum_accuracy;
  const accuracyGateMet = inputMetrics.accuracyGateMet ?? inputMetrics.accuracy_gate_met;
  const minimumAttemptedWords = inputMetrics.minimumAttemptedWords ?? inputMetrics.minimum_attempted_words;
  const minimumWordsMet = inputMetrics.minimumWordsMet ?? inputMetrics.minimum_words_met;
  const fullPassageCompleted = inputMetrics.fullPassageCompleted ?? inputMetrics.full_passage_completed;
  const errorPercentage = inputMetrics.errorPercentage ?? inputMetrics.error_percentage;
  const errorLimit = inputMetrics.errorLimit ?? inputMetrics.error_limit ?? inputMetrics.maximumErrorPercentage;
  const errorGateMet = inputMetrics.errorGateMet ?? inputMetrics.error_gate_met;
  const wpmGateMet = inputMetrics.wpmGateMet ?? inputMetrics.wpm_gate_met;
  const kdpHGateMet = inputMetrics.kdpHGateMet ?? inputMetrics.kdpH_gate_met;
  const fullMistakes = inputMetrics.fullMistakes ?? inputMetrics.full_mistakes;
  const halfMistakes = inputMetrics.halfMistakes ?? inputMetrics.half_mistakes;
  const totalMistakes = inputMetrics.totalMistakes ?? inputMetrics.total_mistakes;
  const evaluationMode = inputMetrics.evaluationMode ?? inputMetrics.evaluation_mode;
  const scoringStrategy = inputMetrics.scoringStrategy ?? inputMetrics.scoring_strategy;
  const durationStatus = inputMetrics.durationStatus ?? inputMetrics.duration_status;
  const targetWordsStatus = inputMetrics.targetWordsStatus ?? inputMetrics.target_words_status;
  const scoringStatus = inputMetrics.scoringStatus ?? inputMetrics.scoring_status;
  const qualificationStatus = inputMetrics.qualificationStatus ?? inputMetrics.qualification_status;
  const interTestIntervalMinutes = inputMetrics.interTestIntervalMinutes ?? inputMetrics.inter_test_interval_minutes;
  const interTestIntervalStatus = inputMetrics.interTestIntervalStatus ?? inputMetrics.inter_test_interval_status;
  const categoryUsed = inputMetrics.categoryUsed ?? inputMetrics.category_used;
  const categoryRequired = inputMetrics.categoryRequired ?? inputMetrics.category_required;
  const maximumErrorPercentage = inputMetrics.maximumErrorPercentage ?? inputMetrics.maximum_error_percentage;
  const isAhcScoring = scoringStrategy === 'ahc_word_deduction_v1';
  const errors = errorCheckingPerformed ? (inputMetrics.errors ?? inputMetrics.total_errors ?? inputMetrics.errorCount ?? inputMetrics.totalMistakes ?? inputMetrics.total_mistakes ?? summary.wordErrorCount) : null;
  const duration = inputMetrics.durationSeconds ?? inputMetrics.elapsed ?? inputMetrics.time_taken;
  const outcome = inputMetrics.attemptStatus === 'insufficient-attempt' || inputMetrics.qualificationStatus === 'Insufficient Attempt'
    ? 'Insufficient Attempt'
    : inputMetrics.practiceOnly === true || inputMetrics.practice_only === true
      ? 'Practice Only'
      : inputMetrics.qualification ||
        (typeof inputMetrics.qualified === 'boolean' ? (inputMetrics.qualified ? 'Qualified' : 'Not Qualified') : '—');
  const rows = [
    ['Test language', inputMetrics.language || inputMetrics.passageLanguage || '—'],
    ['Total type keystrokes', keystrokes === '' ? '—' : formatCount(keystrokes)],
    ['Typed word', formatCount(words.typedWords)],
    ['Correct word', errorCheckingPerformed ? formatCount(words.exactWords) : 'Not evaluated'],
    ['Words not attempted', formatCount(words.unattemptedWords)],
    ['Incorrect word', errorCheckingPerformed ? formatCount(summary.wordErrorCount) : 'Not evaluated'],
    ['Tentative speed', grossWpm == null ? '—' : Number(grossWpm).toFixed(2) + ' WPM'],
    ['Actual speed', netWpm === undefined || netWpm === null ? 'Not evaluated' : Number(netWpm).toFixed(2) + ' WPM'],
    ['Accuracy', accuracy === undefined || accuracy === null ? 'Not evaluated' : Number(accuracy).toFixed(2) + '%'],
    ...(marksObtained === undefined || marksObtained === null ? [] : [
      ['Marks obtained', Number(marksObtained).toFixed(2) + ' / ' + String(maximumMarks ?? '—')],
      ['Wrong words', formatCount(wrongWords)],
      ['Omitted words', formatCount(omittedWords)],
      ...(extraWords === undefined || extraWords === null ? [] : [['Extra words', formatCount(extraWords)]]),
      ...(isAhcScoring && ignoredExtraWords !== undefined && ignoredExtraWords !== null ? [['Trailing extra words ignored', formatCount(ignoredExtraWords)]] : []),
      ...(isAhcScoring && scoredExtraWords !== undefined && scoredExtraWords !== null ? [['Inserted extra words counted as errors', formatCount(scoredExtraWords)]] : [])
    ]),
    ...(inputMetrics.minimumNetWPM === undefined || inputMetrics.minimumNetWPM === null ? [] : [['Minimum qualifying speed', Number(inputMetrics.minimumNetWPM) + ' WPM']]),
    ...(minimumWPM === undefined || minimumWPM === null ? [] : [['Minimum required speed', Number(minimumWPM) + ' WPM']]),
    ...(categoryRequired === true ? [['SSC candidate category', 'Not set — category-based error gate not evaluated']] : categoryUsed ? [['SSC candidate category', String(categoryUsed) + (maximumErrorPercentage == null ? '' : ' · ' + Number(maximumErrorPercentage) + '% error limit')]] : []),
    ...(minimumKeystrokes === undefined || minimumKeystrokes === null ? [] : [['Minimum required keystrokes', formatCount(minimumKeystrokes)]]),
    ...(typeof keystrokeGateMet === 'boolean' ? [['Keystroke requirement', keystrokeGateMet ? 'Met' : 'Not met']] : []),
    ...(minimumNetKeystrokesPerHour == null ? [] : [['Minimum net keystrokes/hour', formatCount(minimumNetKeystrokesPerHour)]]),
    ...(grossKeystrokesPerHour == null ? [] : [['Gross keystrokes/hour', formatCount(grossKeystrokesPerHour)]]),
    ...(netKeystrokesPerHour == null ? [] : [['Net keystrokes/hour', formatCount(netKeystrokesPerHour)]]),
    ...(minimumKeystrokesPerHour == null ? [] : [['Minimum correct keystrokes/hour', formatCount(minimumKeystrokesPerHour)]]),
    ...(correctKeystrokesPerHour == null ? [] : [['Correct keystrokes/hour', formatCount(correctKeystrokesPerHour)]]),
    ...(penaltyStrokes == null ? [] : [['Penalty strokes', formatCount(penaltyStrokes)]]),
    ...(minimumAccuracy == null ? [] : [['Minimum accuracy', Number(minimumAccuracy).toFixed(2) + '%']]),
    ...(typeof accuracyGateMet === 'boolean' ? [['Accuracy requirement', accuracyGateMet ? 'Met' : 'Not met']] : []),
    ...(minimumAttemptedWords == null ? [] : [['Minimum attempted words', formatCount(minimumAttemptedWords)]]),
    ...(typeof minimumWordsMet === 'boolean' ? [['Minimum words requirement', minimumWordsMet ? 'Met' : 'Not met']] : []),
    ...(typeof fullPassageCompleted === 'boolean' ? [['Full passage completed', fullPassageCompleted ? 'Yes' : 'No']] : []),
    ...(errorPercentage == null ? [] : [['Error percentage', Number(errorPercentage).toFixed(2) + '%']]),
    ...(errorLimit == null ? [] : [['Maximum allowed errors', Number(errorLimit).toFixed(2) + '%']]),
    ...(typeof errorGateMet === 'boolean' ? [['Error limit requirement', errorGateMet ? 'Met' : 'Not met']] : []),
    ...(typeof wpmGateMet === 'boolean' ? [['WPM requirement', wpmGateMet ? 'Met' : 'Not met']] : []),
    ...(typeof kdpHGateMet === 'boolean' ? [['Keystrokes/hour requirement', kdpHGateMet ? 'Met' : 'Not met']] : []),
    ...(evaluationMode ? [['Scoring method', String(evaluationMode)]] : []),
    ...(durationStatus ? [['Duration rule', String(durationStatus)]] : []),
    ...(targetWordsStatus ? [['Passage target rule', String(targetWordsStatus)]] : []),
    ...(scoringStatus ? [['Scoring status', String(scoringStatus)]] : []),
    ...(qualificationStatus ? [['Qualification status', String(qualificationStatus)]] : []),
    ...(scoringStrategy === 'ahc_word_deduction_v1' && typeof inputMetrics.typingComponentQualified === 'boolean' ? [['Typing component result', inputMetrics.typingComponentQualified ? 'Qualified' : 'Not qualified']] : []),
    ...(interTestIntervalMinutes ? [['Inter-test interval', String(interTestIntervalMinutes) + ' minutes' + (interTestIntervalStatus ? ' · ' + String(interTestIntervalStatus) : '')]] : []),
    ...(fullMistakes == null ? [] : [['Full mistakes', formatCount(fullMistakes)]]),
    ...(halfMistakes == null ? [] : [['Half mistakes', formatCount(halfMistakes)]]),
    ...(totalMistakes == null ? [] : [['Weighted mistakes', Number(totalMistakes).toFixed(2)]]),
    ...(errorAllowancePercentage === undefined || errorAllowancePercentage === null ? [] : [['Error allowance', Number(errorAllowancePercentage) + '%']]),
    ...(ignoredErrors === undefined || ignoredErrors === null ? [] : [['Errors within allowance', Number(ignoredErrors).toFixed(2)]]),
    ...(excessErrors === undefined || excessErrors === null ? [] : [['Errors above allowance', Number(excessErrors).toFixed(2)]]),
    ...(penaltyWords === undefined || penaltyWords === null ? [] : [['Penalty applied', Number(penaltyWords).toFixed(2) + ' words deducted']]),
    ...(inputMetrics.minimumMarks === undefined || inputMetrics.minimumMarks === null ? [] : [['Minimum qualifying marks', Number(inputMetrics.minimumMarks).toFixed(2)]]),
    ...(typeof inputMetrics.speedGateMet === 'boolean' ? [['Speed requirement', inputMetrics.speedGateMet ? 'Met' : 'Not met']] : []),
    ...(typeof inputMetrics.marksGateMet === 'boolean' ? [['Marks requirement', inputMetrics.marksGateMet ? 'Met' : 'Not met']] : []),
    ...(isAhcScoring && deductionPerError !== undefined && deductionPerError !== null ? [['Deduction per error', Number(deductionPerError).toFixed(4) + ' marks']] : []),
    ...(isAhcScoring && totalDeduction !== undefined && totalDeduction !== null ? [['Total deduction', Number(totalDeduction).toFixed(2) + ' marks']] : []),
    ...(!isAhcScoring && deductionPerError !== undefined && deductionPerError !== null ? [['Wrong-word penalty', Number(deductionPerError) + ' WPM per mistake']] : []),
    ['Total scoring errors', errorCheckingPerformed ? (errors === undefined ? '—' : formatCount(errors)) : 'Not checked'],
    ['Test duration', duration === undefined ? '—' : reportDuration(duration)],
    ['Outcome', outcome]
  ];
  const section = makeElement('section', 'analysis-report-summary');
  section.append(makeElement('h4', '', 'Your Report'));
  const table = makeElement('table', 'analysis-report-summary-table');
  const head = makeElement('thead');
  const header = makeElement('tr');
  header.append(makeElement('th', '', 'Description'), makeElement('th', '', 'Result'));
  head.append(header);
  const body = makeElement('tbody');
  for (const [label, value] of rows) {
    const row = makeElement('tr');
    row.append(makeElement('td', '', label), makeElement('td', '', value));
    body.append(row);
  }
  table.append(head, body);
  section.append(table);
  return section;
}

function reportTextPane(title, sourceText, rows, side, unattemptedWords) {
  const section = makeElement('section', 'analysis-report-text-pane ' + side);
  section.append(makeElement('h4', '', title));
  const content = makeElement('div', 'analysis-report-text');
  const source = String(sourceText || '');
  const tokens = [...source.matchAll(/\S+/gu)].map(match => ({
    start: match.index,
    end: match.index + match[0].length
  }));
  let cursor = 0;

  for (const entry of rows || []) {
    const startIndex = side === 'reference' ? entry.expectedIndex : entry.typedIndex;
    const endIndex = side === 'reference'
      ? (entry.expectedIndexEnd ?? entry.expectedIndex)
      : (entry.typedIndexEnd ?? entry.typedIndex);
    if (startIndex < 0) {
      if (side === 'reference' && entry.status === 'extra') {
        content.append(makeElement('span', 'analysis-report-placeholder', '[extra word]'));
      } else if (side === 'typed' && entry.status === 'missing') {
        const placeholder = makeElement('span', 'analysis-report-placeholder', '[omitted]');
        appendDiagnostics(placeholder, entry, side);
        content.append(placeholder);
      }
      continue;
    }
    if (startIndex >= tokens.length) continue;
    const first = tokens[startIndex];
    const last = tokens[Math.min(tokens.length - 1, Math.max(startIndex, endIndex))];
    if (!first || !last || first.start < cursor) continue;
    if (first.start > cursor) content.append(document.createTextNode(source.slice(cursor, first.start)));
    const segment = source.slice(first.start, last.end);
    const statusClass = entry.spacingError ? 'partial' :
      entry.status === 'correct' ? 'correct' :
      entry.status === 'partial' ? 'partial' : 'wrong';
    const token = makeElement('span', 'analysis-report-token ' + statusClass, segment);
    appendDiagnostics(token, entry, side);
    content.append(token);
    cursor = last.end;
  }

  if (cursor < source.length) {
    content.append(makeElement(
      'span',
      side === 'reference' && Number(unattemptedWords) > 0
        ? 'analysis-report-unattempted'
        : 'analysis-report-trailing',
      source.slice(cursor)
    ));
  }
  if (!source) content.append(makeElement('p', 'analysis-report-empty', 'No text was recorded.'));
  section.append(content);
  return section;
}

export function isErrorCheckingPerformed(inputMetrics = {}) {
  const value = inputMetrics.errorCheckingPerformed ?? inputMetrics.error_checking_performed;
  if (value === undefined || value === null) return true;
  return !(value === false || value === 0 || value === '0' || String(value).toLowerCase() === 'false');
}

export function normalizeDiagnosticRows(rows, scoringStrategy) {
  const isAiims = scoringStrategy === 'aiims_cre_typing_v1';
  const isFullAffectedWord = [
    'ahc_word_deduction_v1',
    'delhi_police_hcm_marks_v1',
    'capf_hcm_direct_typing_v1',
    'capf_ldce_typing_v1',
    'capf_joint_hcm_v1'
  ].includes(scoringStrategy);
  const isUpProvisional = scoringStrategy === 'up_police_provisional_word_accuracy_v1';
  const isUpFullHalf = scoringStrategy === 'up_police_full_half_v1';
  return (Array.isArray(rows) ? rows : []).map(row => {
    if (isAiims && row.status === 'partial' && ['spelling', 'transposition'].includes(row.errorType)) return { ...row, status: 'wrong' };
    if (isFullAffectedWord && (row.status === 'partial' || (row.status === 'correct' && row.spacingError))) return { ...row, status: 'wrong' };
    if (isUpProvisional && row.status === 'partial') return { ...row, status: 'wrong' };
    if (isUpProvisional && row.status === 'correct' && row.spacingError) return { ...row, reportErrorLabel: 'SPACING VARIATION · NOT SCORED' };
    if (isUpFullHalf && row.status === 'partial' && row.errorType === 'spelling') return { ...row, status: 'wrong' };
    return row;
  });
}

export function renderTypingAnalysis(root, analysis, expectedText, typedText, inputMetrics = {}) {
  if (!root) return;
  root.replaceChildren();
  const summary = analysis?.summary || {};
  const words = analysis?.wordStats || {};
  const chars = analysis?.characterStats || {};
  const errorCheckingPerformed = inputMetrics.errorCheckingPerformed !== false;
  const scoringStrategy = inputMetrics.scoringStrategy ?? inputMetrics.scoring_strategy;
  const diagnosticRows = errorCheckingPerformed
    ? normalizeDiagnosticRows(analysis?.rows || [], scoringStrategy)
    : [];
  const isSscOmissionScoring = ['ssc_chsl_2026_typing_v1', 'ssc_typing_error_percentage_v1', 'ssc_deo_keystroke_error_percentage_v1', 'ssc_deo_keystroke_speed_v1'].includes(scoringStrategy);
  const isRrbScoring = scoringStrategy === 'rrb_ntpc_cbtst_v1';
  const fullMistakes = inputMetrics.fullMistakes ?? inputMetrics.full_mistakes ?? summary.fullMistakes;
  const halfMistakes = inputMetrics.halfMistakes ?? inputMetrics.half_mistakes ?? summary.halfMistakes;
  root.append(reportSummaryTable(analysis, inputMetrics));
  const comparison = makeElement('section', 'analysis-comparison analysis-report-comparison');
  const heading = makeElement('div', 'analysis-comparison-heading');
  heading.append(
    makeElement('h4', '', 'Question Paragraph vs Your Response'),
    makeElement('span', 'analysis-legend', 'Green: correct · Red: incorrect or omitted · Amber: partial difference')
  );
  comparison.append(heading);
  if (Number(words.unattemptedWords || 0) > 0) {
    comparison.append(makeElement(
      'p',
      'analysis-unattempted-note',
      formatCount(words.unattemptedWords) + ' reference words were not reached before submission. ' + (inputMetrics.attemptStatus === 'insufficient-attempt' ? 'No error checking is performed because the minimum gross input was not reached.' : scoringStrategy === 'ahc_word_deduction_v1' ? 'They remain unattempted and are not counted as omitted-word deductions in this AHC marks calculation.' : isSscOmissionScoring ? 'They are counted as full omissions under this SSC typing error rule.' : isRrbScoring ? 'They are not counted as errors; the configured minimum attempted-word and net-speed gates determine qualification.' : 'They remain unattempted and are excluded from the error count.')
    ));
  }
  const passageGrid = makeElement('div', 'analysis-report-comparison-grid');
  passageGrid.append(
    reportTextPane('QUESTION PARAGRAPH', expectedText, diagnosticRows, 'reference', words.unattemptedWords),
    reportTextPane('YOUR RESPONSE WITH EVALUATION', typedText, diagnosticRows, 'typed', 0)
  );
  { const [refScroll, typedScroll] = passageGrid.querySelectorAll('.analysis-report-text'); if (refScroll && typedScroll) { let syncing = false; const sync = (src, dst) => () => { if (syncing) return; const ms = src.scrollHeight - src.clientHeight, mt = dst.scrollHeight - dst.clientHeight; if (ms <= 0 || mt <= 0) return; syncing = true; dst.scrollTop = Math.round((src.scrollTop / ms) * mt); requestAnimationFrame(() => { syncing = false; }); }; refScroll.addEventListener('scroll', sync(refScroll, typedScroll), { passive: true }); typedScroll.addEventListener('scroll', sync(typedScroll, refScroll), { passive: true }); } } comparison.append(passageGrid);
  root.append(comparison);

  const sourceText = String(expectedText || '');
  const typedValue = String(typedText || '');
  if (!sourceText && !typedValue) {
    comparison.append(makeElement('p', 'analysis-empty', 'No text was recorded for this attempt.'));
  }
  const cards = makeElement('div', 'analysis-stat-grid');
  cards.append(
    summaryCard('Correct words', errorCheckingPerformed ? formatCount(summary.exactWords) : 'Not evaluated', errorCheckingPerformed ? 'Exact word matches' : 'Minimum input requirement was not met', errorCheckingPerformed ? 'success' : 'neutral'),
    summaryCard('Words with differences', errorCheckingPerformed ? formatCount(summary.wordErrorCount) : 'Not evaluated', 'Affected word positions, including partial errors', errorCheckingPerformed && summary.wordErrorCount ? 'danger' : 'neutral'),
    summaryCard('Full mistakes', errorCheckingPerformed ? formatCount(fullMistakes) : 'Not evaluated', 'As counted by this exam profile', errorCheckingPerformed && fullMistakes ? 'danger' : 'neutral'),
    summaryCard('Half mistakes', errorCheckingPerformed ? formatCount(halfMistakes) : 'Not evaluated', 'Partial differences under this profile’s scoring rules', errorCheckingPerformed && halfMistakes ? 'warning' : 'neutral'),
    summaryCard('Character errors', errorCheckingPerformed ? formatCount(summary.characterErrors) : 'Not evaluated', 'Only within the attempted reference span'),
    summaryCard('Spacing errors', errorCheckingPerformed ? formatCount(words.spacingErrors) : 'Not evaluated', 'Spaces and paragraph separators'),
    summaryCard('Not attempted', formatCount(words.unattemptedWords), inputMetrics.scoringStrategy === 'ahc_word_deduction_v1' ? 'Remaining passage · not counted as omitted-word deductions' : isSscOmissionScoring ? 'Remaining passage · counted as full omissions' : isRrbScoring ? 'Remaining passage · minimum-word and net-speed gates apply' : 'Remaining passage · not counted as mistakes', 'neutral')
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
    ['Exact words', errorCheckingPerformed ? words.exactWords : 'Not evaluated'],
    ['Wrong-word substitutions', errorCheckingPerformed ? words.substitutions : 'Not evaluated'],
    ['Spelling differences', errorCheckingPerformed ? words.spellingErrors : 'Not evaluated'],
    ['Word transpositions', errorCheckingPerformed ? words.transpositionErrors : 'Not evaluated'],
    ['Spacing joins / splits', errorCheckingPerformed ? words.spacingErrors : 'Not evaluated'],
    ['Omitted words inside attempted span', errorCheckingPerformed ? words.omissions : 'Not evaluated'],
    ['Extra words', errorCheckingPerformed ? words.extraWords : 'Not evaluated'],
    ['Capitalization differences', errorCheckingPerformed ? words.capitalizationErrors : 'Not evaluated'],
    ['Punctuation differences', errorCheckingPerformed ? words.punctuationErrors : 'Not evaluated'],
    ['Paragraph-break differences', errorCheckingPerformed ? words.paragraphBreakErrors : 'Not evaluated'],
    ['Tab differences', errorCheckingPerformed ? words.tabErrors : 'Not evaluated']
  ];
  for (const [label, value] of wordRows) {
    wordList.append(makeElement('dt', '', label), makeElement('dd', '', formatCount(value)));
  }
  wordBreakdown.append(wordList);

  const characterBreakdown = makeElement('section', 'analysis-breakdown');
  characterBreakdown.append(makeElement('h4', '', 'Character and keyboard analysis'));
  const characterList = makeElement('dl', 'analysis-breakdown-list');
  const characterRows = [
    ['Correct characters', errorCheckingPerformed ? chars.correctCharacters : 'Not evaluated'],
    ['Substituted characters', errorCheckingPerformed ? chars.substitutions : 'Not evaluated'],
    ['Missing characters', errorCheckingPerformed ? chars.missingCharacters : 'Not evaluated'],
    ['Extra characters', errorCheckingPerformed ? chars.extraCharacters : 'Not evaluated'],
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
  const attemptMode = inputMetrics.attemptMode === 'practice' ? 'Timed Practice' :
    inputMetrics.attemptMode === 'mock' ? 'Mock Test' : 'Timed Exam';
  const note = makeElement(
    'p',
    'analysis-scoring-note',
    attemptMode + ' · ' + selectedInterface + '. ' + (!errorCheckingPerformed ? 'Insufficient attempt: the minimum input threshold was not reached, so error checking was not performed and no typing mistakes are reported.' : inputMetrics.scoringStrategy === 'ahc_word_deduction_v1' ? 'AHC marks deduct the configured value for each wrong or omitted word. Inserted extra words within the passage count as errors; words typed beyond the completed passage are ignored. Diagnostic half-mistake labels do not change the AHC per-word deduction.' : 'Full/half and word-level categories explain the mapped differences.') + ' Your final exam score and net speed use this examination profile’s configured evaluation rules.'
  );
  root.append(note);


}

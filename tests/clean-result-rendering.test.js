import test from 'node:test';
import assert from 'node:assert/strict';
import { renderResultPage } from '../frontend/app/test.js';

test('clean result report renders character differences, omitted/extra placeholders and visible whitespace', () => {
  const app = { innerHTML: '' };
  const previousDocument = globalThis.document;
  globalThis.document = { getElementById: id => id === 'app' ? app : null };
  try {
    renderResultPage({
      result: { qualification: 'Not qualified', gross_wpm: 42, net_wpm: 38, accuracy: 91, total_errors: 3 },
      metrics: { errorCheckingPerformed: true, totalDeduction: 1, deductionPerError: 0.5 },
      analysis: { rows: [
        { status: 'partial', expected: 'cat', typed: 'cut', errorType: 'spelling', characterDiffs: [
          { type: 'equal', expected: 'c', typed: 'c' },
          { type: 'substitution', expected: 'a', typed: 'u' },
          { type: 'equal', expected: 't', typed: 't' }
        ] },
        { status: 'missing', expected: 'fox', typed: '', errorType: 'omission', characterDiffs: [
          { type: 'missing', expected: 'f', typed: '' },
          { type: 'missing', expected: 'o', typed: '' },
          { type: 'missing', expected: 'x', typed: '' }
        ] },
        { status: 'extra', expected: '', typed: 'dog', errorType: 'insertion', characterDiffs: [
          { type: 'extra', expected: '', typed: 'd' },
          { type: 'extra', expected: '', typed: 'o' },
          { type: 'extra', expected: '', typed: 'g' }
        ] },
        { status: 'partial', expected: 'one', typed: 'one', spacingError: { expected: ' ', typed: '\t' }, characterDiffs: [] }
      ] }
    }, 'cat fox one', 'cut dog one\t', 7, 12);

    assert.match(app.innerHTML, /result-char-correct/);
    assert.match(app.innerHTML, /result-char-error/);
    assert.match(app.innerHTML, /— omitted —/);
    assert.match(app.innerHTML, /— no reference —/);
    assert.match(app.innerHTML, /\[tab\]/);
    assert.match(app.innerHTML, /OMITTED WORD · FULL/);
    assert.match(app.innerHTML, /EXTRA WORD · FULL/);
    assert.match(app.innerHTML, /SPACING ERROR · HALF/);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('clean result report does not turn unchecked insufficient-attempt errors into zero', () => {
  const app = { innerHTML: '' };
  const previousDocument = globalThis.document;
  globalThis.document = { getElementById: id => id === 'app' ? app : null };
  try {
    renderResultPage({
      result: { qualification: 'Insufficient Attempt', attempt_status: 'insufficient-attempt', gross_wpm: 0, total_errors: null, error_checking_performed: false },
      metrics: { attemptStatus: 'insufficient-attempt', errorCheckingPerformed: false, tentativeWPM: 0, actualWPM: null, errors: null },
      analysis: { rows: [] }
    }, 'reference', 'typed', 7, 12);
    assert.match(app.innerHTML, /Not checked/);
    assert.match(app.innerHTML, /Not evaluated/);
    assert.match(app.innerHTML, /no typing mistakes are reported/);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

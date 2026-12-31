import test from 'node:test';
import assert from 'node:assert/strict';
import { errorLabel, normalizeDiagnosticRows } from '../src/components/typing-analysis-view.js';

test('profile-normalized full mistakes take precedence over generic partial diagnostic labels', () => {
  assert.equal(errorLabel({ status: 'wrong', errorType: 'transposition' }), 'WORD TRANSPOSITION · FULL');
  assert.equal(errorLabel({ status: 'wrong', errorType: 'spelling' }), 'SPELLING ERROR · FULL');
  assert.equal(errorLabel({ status: 'partial', errorType: 'transposition' }), 'WORD TRANSPOSITION · HALF');
  assert.equal(errorLabel({ status: 'partial', errorType: 'spelling' }), 'SPELLING ERROR · HALF');
});

test('omissions, insertions and incomplete words remain full mistakes in the result report', () => {
  assert.equal(errorLabel({ status: 'missing', errorType: 'omission' }), 'OMITTED WORD · FULL');
  assert.equal(errorLabel({ status: 'extra', errorType: 'insertion' }), 'EXTRA WORD · FULL');
  assert.equal(errorLabel({ status: 'wrong', errorType: 'incomplete-word' }), 'INCOMPLETE WORD · FULL');
});


test('saved report attaches exact error labels and spacing diagnostics to the typed passage', async () => {
  const fs = await import('node:fs/promises');
  const source = await fs.readFile(new URL('../src/components/typing-analysis-view.js', import.meta.url), 'utf8');
  assert.match(source, /appendDiagnostics\(token, entry, side\)/);
  assert.match(source, /appendDiagnostics\(placeholder, entry, side\)/);
  assert.match(source, /analysis-character-detail-expected/);
  assert.match(source, /analysis-character-detail-typed/);
});


test('CAPF affected-word scoring promotes every partial diagnostic to a full-mistake label', () => {
  const rows = [
    { status: 'partial', errorType: 'transposition' },
    { status: 'partial', errorType: 'spacing-merge' },
    { status: 'partial', errorType: 'punctuation' },
    { status: 'correct', errorType: null }
  ];
  const normalized = normalizeDiagnosticRows(rows, 'capf_joint_hcm_v1');
  assert.deepEqual(normalized.map(row => row.status), ['wrong', 'wrong', 'wrong', 'correct']);
  assert.equal(errorLabel(normalized[0]), 'WORD TRANSPOSITION · FULL');
  assert.equal(errorLabel(normalized[1]), 'WRONG WORD · FULL');
  assert.equal(normalizeDiagnosticRows(rows, 'rrb_ntpc_cbtst_v1')[0].status, 'partial');
});


test('AHC, Delhi Police HCM and UP profile reports reflect their own full/half scoring rules', () => {
  const ahc = normalizeDiagnosticRows([
    { status: 'partial', errorType: 'transposition' },
    { status: 'correct', errorType: 'spacing-merge', spacingError: true }
  ], 'ahc_word_deduction_v1');
  assert.deepEqual(ahc.map(row => row.status), ['wrong', 'wrong']);

  const hcm = normalizeDiagnosticRows([
    { status: 'partial', errorType: 'punctuation' }
  ], 'delhi_police_hcm_marks_v1');
  assert.equal(hcm[0].status, 'wrong');

  const provisionalUp = normalizeDiagnosticRows([
    { status: 'partial', errorType: 'transposition' },
    { status: 'correct', errorType: 'spacing-merge', spacingError: true }
  ], 'up_police_provisional_word_accuracy_v1');
  assert.deepEqual(provisionalUp.map(row => row.status), ['wrong', 'correct']);
  assert.equal(errorLabel(provisionalUp[1]), 'SPACING VARIATION · NOT SCORED');

  const fullHalfUp = normalizeDiagnosticRows([
    { status: 'partial', errorType: 'spelling' },
    { status: 'partial', errorType: 'transposition' }
  ], 'up_police_full_half_v1');
  assert.deepEqual(fullHalfUp.map(row => row.status), ['wrong', 'partial']);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { compareStoredAttemptMetrics } from '../src/result-metric-consistency.js';

const baseScore = {
  grossWPM: 42.5,
  netWPM: 39.5,
  accuracy: 94.2,
  errorCount: 6,
  time_taken: 600,
  errorCheckingPerformed: true,
  fullMistakes: 4,
  halfMistakes: 4,
  totalMistakes: 6,
  penaltyStrokes: 300,
  marksObtained: 18,
  maximumMarks: 25,
  minimumMarks: 10,
  wrongWords: 4,
  omittedWords: 2,
  correctWords: 90,
  minimumNetWPM: 30,
  deductionPerError: 1,
  rawErrors: 8,
  ignoredErrors: 2,
  excessErrors: 6,
  totalDeduction: 6,
  errorPercentage: 6,
  practiceOnly: false,
  attemptStatus: 'completed',
  scoringStrategy: 'ahc-word-marks'
};

function record(overrides = {}) {
  return {
    gross_wpm: 42.5,
    net_wpm: 39.5,
    accuracy: 94.2,
    total_errors: 6,
    time_taken: 600,
    qualification: 'Qualified',
    input_metrics: JSON.stringify({
      typedKeystrokes: 2400,
      errorCheckingPerformed: true,
      fullMistakes: 4,
      halfMistakes: 4,
      totalMistakes: 6,
      penaltyStrokes: 300,
      marksObtained: 18,
      maximumMarks: 25,
      minimumMarks: 10,
      wrongWords: 4,
      omittedWords: 2,
      correctWords: 90,
      minimumNetWPM: 30,
      deductionPerError: 1,
      rawErrors: 8,
      ignoredErrors: 2,
      excessErrors: 6,
      totalDeduction: 6,
      errorPercentage: 6,
      qualification: 'Qualified',
      practiceOnly: false,
      attemptStatus: 'completed',
      scoringStrategy: 'ahc-word-marks'
    }),
    ...overrides
  };
}

test('matches persisted AHC marks, deductions, error breakdown and keystrokes', () => {
  const audit = compareStoredAttemptMetrics({
    record: record(),
    score: baseScore,
    qualification: 'Qualified',
    typedKeystrokes: 2400
  });
  assert.equal(audit.consistency, 'matched');
  assert.deepEqual(audit.mismatches, {});
  for (const field of ['marks_obtained', 'total_deduction', 'raw_errors', 'typed_keystrokes', 'gross_wpm', 'time_taken']) {
    assert.ok(audit.checkedFields.includes(field), field);
  }
});

test('reports exact persisted scoring drift instead of hiding it', () => {
  const saved = record();
  const metrics = JSON.parse(saved.input_metrics);
  metrics.marksObtained = 17;
  metrics.rawErrors = 7;
  metrics.totalDeduction = 7;
  saved.input_metrics = JSON.stringify(metrics);
  const audit = compareStoredAttemptMetrics({
    record: saved,
    score: baseScore,
    qualification: 'Qualified',
    typedKeystrokes: 2400
  });
  assert.equal(audit.consistency, 'mismatch');
  assert.deepEqual(Object.keys(audit.mismatches).sort(), ['marks_obtained', 'raw_errors', 'total_deduction']);
  assert.equal(audit.mismatches.marks_obtained.stored, 17);
  assert.equal(audit.mismatches.marks_obtained.reconstructed, 18);
});

test('insufficient error analysis still verifies gross speed, duration, keystrokes and qualification', () => {
  const score = {
    grossWPM: 12,
    netWPM: null,
    accuracy: null,
    errorCount: null,
    time_taken: 600,
    errorCheckingPerformed: false,
    attemptStatus: 'insufficient-attempt'
  };
  const saved = {
    gross_wpm: 12,
    net_wpm: null,
    accuracy: null,
    total_errors: null,
    time_taken: 600,
    qualification: 'Insufficient Attempt',
    input_metrics: JSON.stringify({ typedKeystrokes: 600, errorCheckingPerformed: false, rawErrors: 99 })
  };
  const audit = compareStoredAttemptMetrics({
    record: saved,
    score,
    qualification: 'Insufficient Attempt',
    typedKeystrokes: 600
  });
  assert.equal(audit.consistency, 'matched');
  assert.ok(audit.checkedFields.includes('gross_wpm'));
  assert.ok(audit.checkedFields.includes('time_taken'));
  assert.ok(audit.checkedFields.includes('typed_keystrokes'));
  assert.ok(!audit.checkedFields.includes('raw_errors'));
});

test('legacy records without optional telemetry remain comparable without false mismatches', () => {
  const audit = compareStoredAttemptMetrics({
    record: {
      gross_wpm: 42.5,
      time_taken: 600,
      qualification: 'Qualified',
      input_metrics: '{}'
    },
    score: baseScore,
    qualification: 'Qualified',
    typedKeystrokes: 2400
  });
  assert.equal(audit.consistency, 'matched');
  assert.deepEqual(audit.mismatches, {});
  assert.deepEqual(audit.checkedFields.sort(), ['gross_wpm', 'record.qualification', 'time_taken']);
});

test('detects typed-keystroke and qualification mismatches', () => {
  const saved = record({ qualification: 'Not Qualified' });
  const metrics = JSON.parse(saved.input_metrics);
  metrics.typedKeystrokes = 2399;
  saved.input_metrics = JSON.stringify(metrics);
  const audit = compareStoredAttemptMetrics({
    record: saved,
    score: baseScore,
    qualification: 'Qualified',
    typedKeystrokes: 2400
  });
  assert.equal(audit.consistency, 'mismatch');
  assert.equal(audit.mismatches['record.qualification'].stored, 'Not Qualified');
  assert.equal(audit.mismatches.typed_keystrokes.stored, 2399);
});


test('detects qualification drift in session telemetry even when result row matches', () => {
  const saved = record();
  const metrics = JSON.parse(saved.input_metrics);
  metrics.qualification = 'Not Qualified';
  saved.input_metrics = JSON.stringify(metrics);
  const audit = compareStoredAttemptMetrics({
    record: saved,
    score: baseScore,
    qualification: 'Qualified',
    typedKeystrokes: 2400
  });
  assert.equal(audit.consistency, 'mismatch');
  assert.equal(audit.mismatches['telemetry.qualification'].stored, 'Not Qualified');
  assert.equal(audit.mismatches['telemetry.qualification'].reconstructed, 'Qualified');
});

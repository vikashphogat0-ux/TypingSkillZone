import test from 'node:test';
import assert from 'node:assert/strict';
import { filterResultRecords, resultOutcomeLabel } from '../src/components/results-filtering.js';

const records = [
  { id: 1, historical_integrity: 'verified', isQualified: true, source: 'exam', examName: 'AIIMS CRE', passage_number: 1 },
  { id: 2, historical_integrity: 'verified', isQualified: false, source: 'practice', qualification: 'Practice Only', examName: 'SSC CHSL', passage_number: 2 },
  { id: 3, historical_integrity: 'legacy', isQualified: false, source: 'exam', examName: 'Delhi Police', passage_number: 3 },
  { id: 4, historical_integrity: 'legacy', source: 'mock', examName: 'RRB NTPC', passage_number: 4 },
  { id: 5, historical_integrity: 'verified', isQualified: false, source: 'exam', qualification: 'Practice Only', examName: 'AIIMS CRE', passage_number: 5 },
  { id: 6, historical_integrity: 'verified', isQualified: false, source: 'exam', qualification: 'Not Qualified', examName: 'CAPF HCM', passage_number: 6 },
  { id: 7, historical_integrity: 'verified', isQualified: false, source: 'practice', qualification: 'Not Qualified', examName: 'SSC CHSL', passage_number: 7 }
];

test('outcome filters include only attempts with verified qualification', () => {
  assert.deepEqual(filterResultRecords(records, { status: 'qualified' }).map(row => row.id), [1]);
  assert.deepEqual(filterResultRecords(records, { status: 'not-qualified' }).map(row => row.id), [6]);
  assert.equal(resultOutcomeLabel(records[6]), 'Practice Only');
});

test('all outcomes retains historical attempts with their unverified label', () => {
  assert.deepEqual(filterResultRecords(records, { status: 'all' }).map(row => row.id), [1, 2, 3, 4, 5, 6, 7]);
});

test('outcome, attempt type and search filters compose without classifying legacy records', () => {
  assert.deepEqual(filterResultRecords(records, { status: 'not-qualified', type: 'practice', query: 'ssc' }), []);
  assert.deepEqual(filterResultRecords(records, { status: 'all', type: 'practice', query: 'ssc' }).map(row => row.id), [2, 7]);
  assert.deepEqual(filterResultRecords(records, { status: 'qualified', query: 'delhi' }), []);
});

test('result outcome labels remain unverified in the interface and exports for legacy attempts', async () => {
  const { resultOutcomeLabel } = await import('../src/components/results-filtering.js');
  assert.equal(resultOutcomeLabel({ historical_integrity: 'legacy', isQualified: false, qualification: 'Not Qualified' }), 'Historical · unverified');
  assert.equal(resultOutcomeLabel({ historical_integrity: 'verified', isQualified: true }), 'Qualified');
  assert.equal(resultOutcomeLabel({ historical_integrity: 'verified', isQualified: false }), 'Not Qualified');
});

test('result history labels AIIMS insufficient attempts distinctly', async () => {
  const { resultOutcomeLabel } = await import('../src/components/results-filtering.js');
  assert.equal(resultOutcomeLabel({
    historical_integrity: 'verified',
    qualification: 'Insufficient Attempt',
    isQualified: false
  }), 'Insufficient Attempt');
  const source = await import('node:fs/promises').then(({ readFile }) => readFile(new URL('../src/components/results.js', import.meta.url), 'utf8'));
  assert.match(source, /results-filtering\.js\?v=tsz-results-20261229-practice-separation-r2/);
  const page = await import('node:fs/promises').then(({ readFile }) => readFile(new URL('../results.html', import.meta.url), 'utf8'));
  assert.match(page, /results\.js\?v=tsz-results-20261229-metric-consistency-r18/);
});

test('practice-only result rows and exports are not mislabeled as failed', async () => {
  const { resultOutcomeLabel } = await import('../src/components/results-filtering.js');
  assert.equal(resultOutcomeLabel({ historical_integrity: 'verified', qualification: 'Practice Only', isQualified: false }), 'Practice Only');
  assert.equal(resultOutcomeLabel({ historical_integrity: 'verified', isQualified: null }), 'Historical · unverified');
});

test('result history flags persisted metric drift for the report detail view', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../src/components/results.js', import.meta.url), 'utf8');
  assert.match(source, /stored_metrics_consistency==='mismatch'/);
  assert.match(source, /Stored result totals differ from the score reconstructed/);
  const detail = await readFile(new URL('../src/components/result-detail.js', import.meta.url), 'utf8');
  assert.match(detail, /Stored result totals do not match the score reconstructed/);
  const page = await readFile(new URL('../result-detail.html', import.meta.url), 'utf8');
  assert.match(page, /result-detail\.js\?v=tsz-results-20261229-metric-consistency-r2/);
});

test('result history uses neutral styling for practice-only outcomes', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../src/components/results.js', import.meta.url), 'utf8');
  assert.match(source, /outcomeLabel==='Qualified'\?'is-qualified':outcomeLabel==='Not Qualified'\?'is-not-qualified':'result-unverified'/);
});


test('result history preserves unavailable metrics instead of displaying fabricated zeroes', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../src/components/results.js', import.meta.url), 'utf8');
  assert.match(source, /const fmtNumber=value=>\{const parsed=nullableNumber\(value\);return parsed===null\?'—'/);
  assert.match(source, /speeds\.length\?Math\.max\(\.\.\.speeds\)\.toFixed\(2\)\+' WPM':'—'/);
  assert.match(source, /tentative===undefined\|\|tentative===null\|\|tentative===''\?'—'/);
  assert.match(source, /nullableNumber\(result\.total_errors\)===null\?'—'/);
});


test('result history does not convert missing keystroke, word-count or duration values to zero', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../src/components/results.js', import.meta.url), 'utf8');
  assert.match(source, /if\(nullableNumber\(value\)===null\)return '—'/);
  assert.match(source, /hasTranscript&&nullableNumber\(result\.typed_keystrokes\)!==null\?/);
  assert.match(source, /hasTranscript&&nullableNumber\(result\.words_at_keystrokes\)!==null\?/);
  assert.match(source, /knownStrokeValues\.length!==verified\.length\?'—'/);
});

test('result summary cards use only verified non-practice attempts for exam speed and accuracy', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../src/components/results.js', import.meta.url), 'utf8');
  assert.match(source, /const qualificationVerified=verified\.filter\(result=>!isPracticeOnly\(result\)\)/);
  assert.match(source, /const speeds=qualificationVerified\.map/);
  assert.match(source, /const accuracies=qualificationVerified\.map/);
});

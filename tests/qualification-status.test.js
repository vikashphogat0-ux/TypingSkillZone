import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyQualification } from '../src/components/qualification-status.js';

test('known positive qualification outcomes are classified as qualified', () => {
  for (const value of ['Qualified', 'PASS', 'Passed', 'eligible']) {
    assert.equal(classifyQualification(value), 'qualified');
  }
});

test('known negative qualification outcomes are classified as not qualified', () => {
  for (const value of ['Not Qualified', 'not_qualified', 'Failed', 'FAIL', 'disqualified']) {
    assert.equal(classifyQualification(value), 'not-qualified');
  }
});

test('missing and historical qualification labels remain unverified', () => {
  for (const value of [null, undefined, '', 'Not available', 'Pending', 'Historical · unverified']) {
    assert.equal(classifyQualification(value), 'unverified');
  }
});

test('only verified historical attempts receive a qualified or not-qualified result detail state', () => {
  const detailSource = readFileSync(new URL('../src/components/result-detail.js', import.meta.url), 'utf8');
  assert.match(detailSource, /result\.historical_integrity==='verified'/);
  assert.match(detailSource, /result-outcome-unverified/);
  assert.match(detailSource, /Historical · unverified/);
});

test('insufficient attempts have a distinct status and are not classified as practice-only', () => {
  assert.equal(classifyQualification('Insufficient Attempt'), 'insufficient-attempt');
  const detailSource = readFileSync(new URL('../src/components/result-detail.js', import.meta.url), 'utf8');
  assert.match(detailSource, /Insufficient Attempt/);
  assert.match(detailSource, /mistakes are not checked below this threshold/);
  assert.match(detailSource, /renderTypingAnalysis\(root,informationalAnalysis,data\.referenceText,data\.typedText/);
  assert.match(detailSource, /typing-analysis-view\.js\?v=tsz-results-20261228-insufficient-attempt-r6/);
  assert.match(detailSource, /qualification-status\.js\?v=tsz-results-20261228-insufficient-attempt-r1/);
  const pageSource = readFileSync(new URL('../result-detail.html', import.meta.url), 'utf8');
  assert.match(pageSource, /result-detail\.js\?v=tsz-results-20261228-insufficient-attempt-r8/);
});

test('practice-only is a distinct neutral outcome rather than a qualification failure', () => {
  assert.equal(classifyQualification('Practice Only'), 'practice-only');
});

test('practice-only detail outcomes receive neutral styling', () => {
  const detailSource = readFileSync(new URL('../src/components/result-detail.js', import.meta.url), 'utf8');
  assert.match(detailSource, /outcomeStatus==='unverified'\|\|outcomeStatus==='practice-only'/);
});

test('timed practice reports do not label timed attempts as free practice', () => {
  const reportSource = readFileSync(new URL('../src/components/typing-analysis-view.js', import.meta.url), 'utf8');
  assert.match(reportSource, /inputMetrics\.attemptMode === 'practice' \? 'Timed Practice'/);
  assert.doesNotMatch(reportSource, /'Free Practice'/);
});

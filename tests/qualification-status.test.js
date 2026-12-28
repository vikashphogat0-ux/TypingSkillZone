import test from 'node:test';
import assert from 'node:assert/strict';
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

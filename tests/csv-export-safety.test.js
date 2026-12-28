import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeCsvCell } from '../src/components/csv-safety.js';

test('CSV export neutralizes spreadsheet formulas in text fields', () => {
  for (const payload of ['=1+1', '+SUM(A1:A2)', '-1+2', '@SUM(1,2)', '\t=cmd|\' /C calc!A0', '  =HYPERLINK("https://example.invalid")']) {
    assert.equal(escapeCsvCell(payload), '"\'' + payload.replace(/"/g, '""') + '"');
  }
});

test('CSV export preserves ordinary values and safely quotes delimiters and quotes', () => {
  assert.equal(escapeCsvCell('TypingSkillZone'), '"TypingSkillZone"');
  assert.equal(escapeCsvCell('Exam, "English"'), '"Exam, ""English"""');
  assert.equal(escapeCsvCell(42), '"42"');
  assert.equal(escapeCsvCell(null), '""');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(new URL('../migrations/0034_attempt_rule_snapshots.sql', import.meta.url), 'utf8');

test('attempt snapshot migration adds immutable passage and examination rule fields', () => {
  assert.match(migration, /ADD COLUMN reference_text_snapshot TEXT/i);
  assert.match(migration, /ADD COLUMN passage_language_snapshot TEXT/i);
  assert.match(migration, /ADD COLUMN attempt_rules_snapshot TEXT/i);
});

test('attempt snapshot migration does not rewrite historical sessions or results', () => {
  assert.doesNotMatch(migration, /UPDATE\s+practice_sessions/i);
  assert.doesNotMatch(migration, /DELETE\s+FROM/i);
  assert.doesNotMatch(migration, /DROP\s+(TABLE|COLUMN)/i);
});

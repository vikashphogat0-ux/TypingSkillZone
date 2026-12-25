import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(new URL('../migrations/0034_attempt_rule_snapshots.sql', import.meta.url), 'utf8');
const resultConstraintMigration = readFileSync(new URL('../migrations/0035_unique_result_per_practice_session.sql', import.meta.url), 'utf8');

test('attempt snapshot migration adds immutable passage and examination rule fields', () => {
  assert.match(migration, /ADD COLUMN passage_language_snapshot TEXT/i);
  assert.match(migration, /ADD COLUMN attempt_rules_snapshot TEXT/i);
  assert.doesNotMatch(migration, /ADD COLUMN reference_text_snapshot/i);
  const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
  assert.match(schema, /reference_text_snapshot TEXT/i);
  assert.match(migration, /ADD COLUMN attempt_rules_snapshot TEXT/i);
});

test('attempt snapshot migration does not rewrite historical sessions or results', () => {
  assert.doesNotMatch(migration, /UPDATE\s+practice_sessions/i);
  assert.doesNotMatch(migration, /DELETE\s+FROM/i);
  assert.doesNotMatch(migration, /DROP\s+(TABLE|COLUMN)/i);
});

test('result migration enforces one saved result per completed practice session', () => {
  assert.match(resultConstraintMigration, /CREATE UNIQUE INDEX IF NOT EXISTS idx_results_practice_session_unique/i);
  assert.match(resultConstraintMigration, /ON results\s*\(practice_session_id\)\s*WHERE practice_session_id IS NOT NULL/i);
});

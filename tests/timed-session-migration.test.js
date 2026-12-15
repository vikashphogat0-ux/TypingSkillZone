import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(new URL('../migrations/0023_server_owned_timed_session_fields.sql', import.meta.url), 'utf8');

test('session lifecycle migration adds only server-owned fields', () => {
  assert.match(migration, /ALTER TABLE practice_sessions\s+ADD COLUMN attempt_mode TEXT NOT NULL DEFAULT 'legacy'/i);
  assert.match(migration, /ALTER TABLE practice_sessions\s+ADD COLUMN typing_started_at TEXT/i);
});

test('existing sessions retain legacy classification without fabricating typing start times', () => {
  assert.match(migration, /DEFAULT 'legacy'/i);
  assert.doesNotMatch(migration, /UPDATE\s+practice_sessions/i);
  assert.doesNotMatch(migration, /DROP\s+(TABLE|COLUMN)/i);
  assert.doesNotMatch(migration, /DELETE\s+FROM/i);
});

test('attempt mode is constrained to known values', () => {
  assert.match(migration, /CHECK\s*\(attempt_mode IN \('exam', 'mock', 'practice', 'legacy'\)\)/i);
});

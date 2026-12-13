import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sql = readFileSync(new URL('../docs/sql/delhi-police-hcm-preflight.sql', import.meta.url), 'utf8');
const documentation = readFileSync(new URL('../docs/DELHI_POLICE_HCM_MIGRATION_PREFLIGHT.md', import.meta.url), 'utf8');

test('HCM migration preflight contains only read-only SQL statements', () => {
  const statements = sql
    .replace(/^\s*--.*$/gm, '')
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean);

  assert.ok(statements.length >= 7);
  for (const statement of statements) {
    assert.match(statement, /^(SELECT|PRAGMA)\b/i, `Unexpected non-read-only statement: ${statement.slice(0, 80)}`);
  }
  assert.doesNotMatch(sql, /\b(INSERT|UPDATE|DELETE|REPLACE|ALTER|CREATE|DROP|TRUNCATE)\b/i);
});

test('HCM preflight checks both native exam codes and exact source-profile identities', () => {
  for (const code of ['DELHI_POLICE_HCM_EN', 'DELHI_POLICE_HCM_HI']) {
    assert.ok(sql.includes(code));
  }
  for (const id of [
    '75b54f21-7780-4788-8457-c2615e9e7a0c',
    'a6a13260-4175-4122-b252-a84431433239'
  ]) {
    assert.ok(sql.includes(id));
  }
  assert.ok(sql.includes("g.source_group_slug = 'delhi-police'"));
  assert.match(sql, /Migration 0020 source-profile columns/);
  assert.match(sql, /migrations 0019\/0020/);
});

test('preflight documentation explicitly forbids inferring migration history from ledger absence', () => {
  assert.match(documentation, /cannot prove that every repository migration ran in order/i);
  assert.match(documentation, /Do not infer that an absent .*d1_migrations.* table means those migrations are pending/i);
  assert.match(documentation, /does not apply migrations or change data/i);
});

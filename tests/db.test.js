import test from 'node:test';
import assert from 'node:assert/strict';
import { createDb, createNeonAdapter, toPostgresSql } from '../src/db.js';

test('SQLite positional parameters become PostgreSQL parameters outside literals', () => {
  const sql = toPostgresSql("SELECT ? AS id, '?' AS literal, \"?\" AS quoted_identifier -- ? ignored\nWHERE name = ? /* ? ignored */");
  assert.equal(sql, "SELECT $1 AS id, '?' AS literal, \"?\" AS quoted_identifier -- ? ignored\nWHERE name = $2 /* ? ignored */");
});

test('SQLite current-time expressions translate to PostgreSQL timestamps and intervals', () => {
  assert.equal(
    toPostgresSql("SELECT datetime('now'), datetime('now', '-60 seconds'), datetime('now', '-24 hours'), datetime('now', '-1 hour')"),
    "SELECT CURRENT_TIMESTAMP, (CURRENT_TIMESTAMP + INTERVAL '-60 seconds'), (CURRENT_TIMESTAMP + INTERVAL '-24 hours'), (CURRENT_TIMESTAMP + INTERVAL '-1 hour')"
  );
});

test('single quote escapes do not break placeholder numbering', () => {
  assert.equal(toPostgresSql("SELECT 'it''s ?', ? AS value"), "SELECT 'it''s ?', $1 AS value");
});

test('Neon adapter provides D1-compatible first and all result shapes', async () => {
  const calls = [];
  const adapter = createNeonAdapter({
    async query(sql, values) {
      calls.push({ sql, values });
      return { rows: [{ id: 9, name: 'Student' }], rowCount: 1 };
    }
  });

  const row = await adapter.prepare('SELECT id, name FROM users WHERE id = ?').bind(9).first();
  assert.deepEqual(row, { id: 9, name: 'Student' });
  const all = await adapter.prepare('SELECT id, name FROM users WHERE id = ?').bind(9).all();
  assert.deepEqual(all.results, [{ id: 9, name: 'Student' }]);
  assert.equal(all.meta.changes, 1);
  assert.deepEqual(calls[0], { sql: 'SELECT id, name FROM users WHERE id = $1', values: [9] });
});

test('Neon adapter adds RETURNING id for inserts and returns D1 last_row_id shape', async () => {
  let captured;
  const adapter = createNeonAdapter({
    async query(sql, values) {
      captured = { sql, values };
      return { rows: [{ id: 123 }], rowCount: 1 };
    }
  });

  const result = await adapter.prepare('INSERT INTO users (name, email) VALUES (?, ?)')
    .bind('Test User', 'test@example.com').run();

  assert.equal(captured.sql, 'INSERT INTO users (name, email) VALUES ($1, $2) RETURNING id');
  assert.deepEqual(captured.values, ['Test User', 'test@example.com']);
  assert.deepEqual(result.meta, { changes: 1, last_row_id: 123 });
});

test('Neon adapter reports update row counts', async () => {
  const adapter = createNeonAdapter({
    async query() { return { rows: [], rowCount: 2 }; }
  });
  const result = await adapter.prepare('UPDATE users SET status = ? WHERE id = ?')
    .bind('active', 4).run();
  assert.equal(result.meta.changes, 2);
});

test('createDb preserves D1 bindings and rejects invalid Neon URLs', () => {
  const d1 = { prepare() {} };
  assert.equal(createDb(d1), d1);
  assert.throws(() => createDb('https://not-postgres.example'), /DATABASE_URL/);
});

test('adapter rejects empty SQL and invalid injected clients', () => {
  const adapter = createNeonAdapter({ async query() { return { rows: [] }; } });
  assert.throws(() => adapter.prepare('  '), /non-empty string/);
  assert.throws(() => createNeonAdapter(null), /Neon query client/);
});


test('optional real Neon integration uses an isolated temporary fixture and transaction', async (t) => {
  const databaseUrl = process.env.TSZ_NEON_TEST_DATABASE_URL;
  if (!databaseUrl) {
    t.skip('Set TSZ_NEON_TEST_DATABASE_URL to a disposable Neon test database; production URLs must not be used.');
    return;
  }
  assert.ok(databaseUrl.startsWith('postgres://') || databaseUrl.startsWith('postgresql://'), 'test URL must be PostgreSQL');

  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(databaseUrl, { fullResults: true });
  const adapter = createNeonAdapter(sql);
  const suffix = crypto.randomUUID().replaceAll('-', '');
  const profileTable = 'tsz_adapter_profile_' + suffix;
  const auditTable = 'tsz_adapter_audit_' + suffix;

  const quoteIdentifier = value => '"' + value.replaceAll('"', '""') + '"';
  const profile = quoteIdentifier(profileTable);
  const audit = quoteIdentifier(auditTable);
  let createdProfile = false;
  let createdAudit = false;

  try {
    await sql.query('CREATE TABLE ' + profile + ' (id TEXT PRIMARY KEY, status TEXT NOT NULL, configuration JSONB NOT NULL, canonical_template_id UUID NULL)');
    createdProfile = true;
    await sql.query('CREATE TABLE ' + audit + ' (id BIGSERIAL PRIMARY KEY, action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT NOT NULL, before_data JSONB NOT NULL, after_data JSONB NOT NULL)');
    createdAudit = true;
    await sql.query('INSERT INTO ' + profile + ' (id,status,configuration) VALUES ($1,$2,$3::jsonb)', ['fixture-1','needs_review', JSON.stringify({target_speed_wpm:35})]);

    const update = adapter.prepare('UPDATE ' + profile + ' SET status = ?, configuration = ? WHERE id = ?')
      .bind('verified', JSON.stringify({target_speed_wpm:40}), 'fixture-1');
    const auditInsert = adapter.prepare('INSERT INTO ' + audit + ' (action,resource_type,resource_id,before_data,after_data) VALUES (?,?,?,?,?)')
      .bind('integration_test','fixture_profile','fixture-1',JSON.stringify({status:'needs_review'}),JSON.stringify({status:'verified'}));

    await adapter.batch([update, auditInsert]);
    const result = await sql.query(
      'SELECT p.status, p.configuration, a.action, a.resource_id FROM ' + profile + ' p JOIN ' + audit + ' a ON a.resource_id=p.id WHERE p.id=$1',
      ['fixture-1']
    );
    assert.equal(result.rows.length, 1);
    assert.equal(result.rows[0].status, 'verified');
    assert.equal(result.rows[0].configuration.target_speed_wpm, 40);
    assert.equal(result.rows[0].action, 'integration_test');
    assert.equal(result.rows[0].resource_id, 'fixture-1');
  } finally {
    if (createdAudit) await sql.query('DROP TABLE IF EXISTS ' + audit);
    if (createdProfile) await sql.query('DROP TABLE IF EXISTS ' + profile);
  }
});

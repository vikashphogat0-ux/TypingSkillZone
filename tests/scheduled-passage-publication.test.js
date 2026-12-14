import test from 'node:test';
import assert from 'node:assert/strict';
import { getAiimsCreProfile } from '../src/aiims-cre-config.js';
import { publishDueScheduledPassages } from '../src/index.js';

function scheduledDb(rows) {
  const updates = [];
  return {
    updates,
    prepare(sql) {
      return {
        values: [],
        bind(...values) { this.values = values; return this; },
        async all() { return { results: rows }; },
        async run() {
          updates.push({ sql, values: this.values });
          return { meta: { changes: 1 } };
        }
      };
    }
  };
}

test('scheduled publication revalidates AIIMS passages and returns invalid passages to draft', async () => {
  const profile = getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI');
  const configuration = JSON.stringify({ aiims_cre_config: profile });
  const db = scheduledDb([
    {
      id: 101, exam_code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI',
      profile_configuration: configuration, content: 'क'.repeat(2250),
      format: 'paragraph', formatter_config: '{}'
    },
    {
      id: 102, exam_code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI',
      profile_configuration: configuration, content: 'क'.repeat(2249),
      format: 'paragraph', formatter_config: '{}'
    }
  ]);

  const result = await publishDueScheduledPassages(db);

  assert.deepEqual(result, { published: 1, returnedToDraft: 1 });
  assert.equal(db.updates.length, 2);
  assert.match(db.updates[0].sql, /status = 'published'/);
  assert.deepEqual(db.updates[0].values, [101]);
  assert.match(db.updates[1].sql, /status = 'draft'/);
  assert.deepEqual(db.updates[1].values, [102]);
});

test('scheduled publication returns passages with an unsupported AIIMS format to draft', async () => {
  const profile = getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI');
  const db = scheduledDb([{
    id: 103, exam_code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI',
    profile_configuration: JSON.stringify({ aiims_cre_config: profile }),
    content: 'क'.repeat(2250), format: 'continuous', formatter_config: '{}'
  }]);

  const result = await publishDueScheduledPassages(db);

  assert.deepEqual(result, { published: 0, returnedToDraft: 1 });
  assert.match(db.updates[0].sql, /status = 'draft'/);
  assert.deepEqual(db.updates[0].values, [103]);
});

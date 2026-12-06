import test from 'node:test';
import assert from 'node:assert/strict';
import { extractPassageFile } from '../src/components/passage-parser/passage-extractors.js';

test('plain-text extraction preserves the original source exactly', async () => {
  const source = 'First line with  two spaces.\r\n\r\nSecond line with a literal tab:\tkept.';
  const file = new File([source], 'source.txt', { type: 'text/plain' });
  const result = await extractPassageFile(file);
  assert.equal(result.sourceContent, source);
  assert.equal(result.sourceFormat, 'txt');
  assert.equal(result.filename, 'source.txt');
});

test('unsupported file extensions return an explicit supported-format error', async () => {
  const file = new File(['not a passage'], 'source.rubbish', { type: 'application/octet-stream' });
  await assert.rejects(() => extractPassageFile(file), /Unsupported file type/);
});

test('files larger than the per-file limit are rejected before extraction', async () => {
  const file = new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'large.txt', { type: 'text/plain' });
  await assert.rejects(() => extractPassageFile(file), /8 MB per-file limit/);
});

test('extracted text exceeding the passage limit is rejected before import', async () => {
  const file = new File(['A'.repeat(250001)], 'oversized.txt', { type: 'text/plain' });
  await assert.rejects(() => extractPassageFile(file), /250,000 characters/);
});

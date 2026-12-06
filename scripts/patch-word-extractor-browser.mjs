import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve('node_modules/word-extractor/lib');
const patches = [
  {
    file: resolve(root, 'word.js'),
    before: `    if (Buffer.isBuffer(source)) {
      reader = new BufferReader(source);
    } else if (typeof source === 'string') {
      reader = new FileReader(source);
    }`,
    after: `    if (Buffer.isBuffer(source)) {
      reader = new BufferReader(source);
    } else if (source instanceof Uint8Array) {
      // Browser-safe input: rewrap with this package's Buffer implementation.
      reader = new BufferReader(Buffer.from(source));
    } else if (typeof source === 'string') {
      reader = new FileReader(source);
    }`
  },
  {
    file: resolve(root, 'buffer-reader.js'),
    before: `  read(buffer, offset, length, position) {
    this._buffer.copy(buffer, offset, position, position + length);
    return Promise.resolve(buffer);
  }`,
    after: `  read(buffer, offset, length, position) {
    // Cross-bundle Buffers may have different prototypes. Copy as Uint8Array.
    const start = Math.max(0, position);
    const end = Math.min(this._buffer.length, start + length);
    buffer.set(this._buffer.subarray(start, end), offset);
    return Promise.resolve(buffer);
  }`
  }
];

for (const patch of patches) {
  let source = await readFile(patch.file, 'utf8');
  if (source.includes(patch.after)) continue;
  if (!source.includes(patch.before)) {
    throw new Error('word-extractor browser compatibility patch did not match: ' + patch.file);
  }
  source = source.replace(patch.before, patch.after);
  await writeFile(patch.file, source, 'utf8');
}
console.log('Applied browser-safe input compatibility for word-extractor.');

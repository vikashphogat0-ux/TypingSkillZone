import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { extractPassageZip, parsePassageManifest, resolveArchiveProfile } from '../src/components/passage-batch-archive.js';

const profiles = [
  { id: 7, code: 'AIIMS_LDC_EN', active: true },
  { id: 8, code: 'AHC_RO_ARO_EN', active: true }
];

test('CSV manifest supports quoted paths and exact profile codes', () => {
  const map = parsePassageManifest('filename,profile_code\n"AIIMS CRE/file, 01.txt",AIIMS_LDC_EN\nfolder/aro.txt,AHC_RO_ARO_EN');
  assert.equal(map.get('aiims cre/file, 01.txt'), 'AIIMS_LDC_EN');
  assert.equal(map.get('folder/aro.txt'), 'AHC_RO_ARO_EN');
});

test('CSV manifest rejects missing columns and duplicate file paths', () => {
  assert.throws(() => parsePassageManifest('filename,title\na.txt,Passage'), /profile_code/);
  assert.throws(() => parsePassageManifest('filename,profile_code\na.txt,AIIMS_LDC_EN\na.txt,AHC_RO_ARO_EN'), /duplicate filename/);
});

test('folder and manifest mappings require exact active profile codes', () => {
  const file = { name: '01.txt', relativePath: 'AIIMS_LDC_EN/01.txt', folderProfileCode: 'AIIMS_LDC_EN' };
  assert.deepEqual(resolveArchiveProfile(file, null, profiles), {
    examId: 7, profileCode: 'AIIMS_LDC_EN', needsManualAssignment: false
  });
  assert.equal(resolveArchiveProfile({ name: 'x.txt' }, null, profiles).needsManualAssignment, true);
  assert.equal(resolveArchiveProfile({ name: 'x.txt' }, new Map([['x.txt','UNKNOWN']]), profiles).needsManualAssignment, true);
});


function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function storedZip(path, body, corrupt = false) {
  const name = new TextEncoder().encode(path);
  const data = new TextEncoder().encode(body);
  const checksum = crc32(data);
  const local = new Uint8Array(30 + name.length + data.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true);
  lv.setUint32(14, checksum, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
  lv.setUint16(26, name.length, true); local.set(name, 30); local.set(data, 30 + name.length);
  if (corrupt) local[30 + name.length] ^= 0xff;
  const central = new Uint8Array(46 + name.length);
  const cv = new DataView(central.buffer);
  cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
  cv.setUint32(16, checksum, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
  cv.setUint16(28, name.length, true); cv.setUint32(42, 0, true); central.set(name, 46);
  const end = new Uint8Array(22); const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, 1, true); ev.setUint16(10, 1, true);
  ev.setUint32(12, central.length, true); ev.setUint32(16, local.length, true);
  const all = new Uint8Array(local.length + central.length + end.length);
  all.set(local); all.set(central, local.length); all.set(end, local.length + central.length);
  return { size: all.length, arrayBuffer: async () => all.buffer };
}

test('ZIP extracts supported stored files and preserves folder profile codes', async () => {
  const result = await extractPassageZip(storedZip('AIIMS_LDC_EN/passages/01.txt', 'A valid passage source with enough text.'));
  assert.equal(result.files.length, 1);
  assert.equal(result.files[0].relativePath, 'AIIMS_LDC_EN/passages/01.txt');
  assert.equal(result.files[0].folderProfileCode, 'AIIMS_LDC_EN');
  assert.equal(await result.files[0].text(), 'A valid passage source with enough text.');
});

test('ZIP rejects path traversal and malformed archives', async () => {
  await assert.rejects(() => extractPassageZip(storedZip('../outside.txt', 'unsafe')), /unsafe path/);
  await assert.rejects(() => extractPassageZip({ size: 4, arrayBuffer: async () => new Uint8Array([1,2,3,4]).buffer }), /central directory/);
  await assert.rejects(() => extractPassageZip(storedZip('valid.txt', 'valid source text', true)), /checksum verification/);
});


function deflatedZip(path, body) {
  const name = new TextEncoder().encode(path);
  const data = new TextEncoder().encode(body);
  const compressed = deflateRawSync(data);
  const checksum = crc32(data);
  const local = new Uint8Array(30 + name.length + compressed.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true);
  lv.setUint16(8, 8, true); lv.setUint32(14, checksum, true);
  lv.setUint32(18, compressed.length, true); lv.setUint32(22, data.length, true);
  lv.setUint16(26, name.length, true); local.set(name, 30); local.set(compressed, 30 + name.length);
  const central = new Uint8Array(46 + name.length);
  const cv = new DataView(central.buffer);
  cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
  cv.setUint16(10, 8, true); cv.setUint32(16, checksum, true);
  cv.setUint32(20, compressed.length, true); cv.setUint32(24, data.length, true);
  cv.setUint16(28, name.length, true); cv.setUint32(42, 0, true); central.set(name, 46);
  const end = new Uint8Array(22); const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, 1, true); ev.setUint16(10, 1, true);
  ev.setUint32(12, central.length, true); ev.setUint32(16, local.length, true);
  const all = new Uint8Array(local.length + central.length + end.length);
  all.set(local); all.set(central, local.length); all.set(end, local.length + central.length);
  return { size: all.length, arrayBuffer: async () => all.buffer };
}

test('ZIP extracts deflate-compressed files and verifies decompressed size and checksum', async () => {
  const body = 'A compressed passage source with enough text to verify the deflate extraction path.';
  const result = await extractPassageZip(deflatedZip('AHC_RO_ARO_EN/01.txt', body));
  assert.equal(result.files.length, 1);
  assert.equal(result.files[0].folderProfileCode, 'AHC_RO_ARO_EN');
  assert.equal(await result.files[0].text(), body);
});

function mutateZip(zip, mutate, append = []) {
  return {
    size: zip.size + append.length,
    arrayBuffer: async () => {
      const bytes = new Uint8Array(await zip.arrayBuffer()).slice();
      mutate(bytes, new DataView(bytes.buffer));
      const result = new Uint8Array(bytes.length + append.length);
      result.set(bytes);
      result.set(append, bytes.length);
      return result.buffer;
    }
  };
}

test('ZIP rejects mismatched local CRC and size metadata', async () => {
  const source = storedZip('valid.txt', 'valid passage source with enough characters');
  await assert.rejects(() => extractPassageZip(mutateZip(source, (bytes, view) => view.setUint32(14, 123, true))), /checksum or size metadata/);
  await assert.rejects(() => extractPassageZip(mutateZip(source, (bytes, view) => view.setUint32(18, 999, true))), /checksum or size metadata/);
  await assert.rejects(() => extractPassageZip(mutateZip(source, (bytes, view) => view.setUint32(22, 999, true))), /checksum or size metadata/);
});

test('ZIP rejects malformed extra fields, nonzero disk starts and trailing data', async () => {
  const source = storedZip('valid.txt', 'valid passage source with enough characters');
  await assert.rejects(() => extractPassageZip(mutateZip(source, (bytes, view) => view.setUint16(28, 1, true))), /extra field header is malformed/);
  await assert.rejects(() => extractPassageZip(mutateZip(source, (bytes, view) => {
    const end = bytes.length - 22;
    const central = view.getUint32(end + 16, true);
    view.setUint16(central + 34, 1, true);
  })), /split across disks/);
  await assert.rejects(() => extractPassageZip(mutateZip(source, () => {}, [0])), /comment length or trailing data/);
  await assert.rejects(() => extractPassageZip(mutateZip(source, (bytes, view) => view.setUint16(bytes.length - 2, 1, true))), /comment length or trailing data/);
});

test('ZIP accepts valid comments containing end-record signature bytes', async () => {
  const source = storedZip('valid.txt', 'valid passage source with enough characters');
  const comment = [0x41, 0x50, 0x4b, 0x05, 0x06, 0x42, 0x43];
  const withComment = mutateZip(source, (bytes, view) => view.setUint16(bytes.length - 2, comment.length, true), comment);
  const result = await extractPassageZip(withComment);
  assert.equal(result.files.length, 1);
});

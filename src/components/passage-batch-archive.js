/**
 * Browser-side ZIP and CSV manifest helpers for the unified Passage Studio.
 * ZIP extraction is deliberately bounded and rejects encrypted/unsafe entries.
 */
export const PASSAGE_ARCHIVE_LIMITS = Object.freeze({
  archiveBytes: 50 * 1024 * 1024,
  expandedBytes: 200 * 1024 * 1024,
  files: 500
});

const SUPPORTED = /\.(txt|docx|doc|pdf|html?|rtf|md|csv)$/i;
const decoder = new TextDecoder('utf-8', { fatal: false });
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let value = n;
    for (let bit = 0; bit < 8; bit += 1) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
    table[n] = value >>> 0;
  }
  return table;
})();
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function safePath(path) {
  const normalized = String(path || '').replace(/\\/g, '/');
  return normalized && !normalized.startsWith('/') &&
    !/^[a-z]:/i.test(normalized) &&
    normalized.split('/').every(part => part && part !== '.' && part !== '..');
}

function validateExtraFields(bytes, start, length, label) {
  const end = start + length;
  if (end > bytes.length || end < start) throw new Error('ZIP ' + label + ' extra fields are truncated.');
  let cursor = start;
  while (cursor < end) {
    if (cursor + 4 > end) throw new Error('ZIP ' + label + ' extra field header is malformed.');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const id = view.getUint16(cursor, true);
    const size = view.getUint16(cursor + 2, true);
    cursor += 4;
    if (cursor + size > end) throw new Error('ZIP ' + label + ' extra field data is truncated.');
    if (id === 0x0001) throw new Error('ZIP64 archives are not supported yet.');
    cursor += size;
  }
  if (cursor !== end) throw new Error('ZIP ' + label + ' extra fields are malformed.');
}

export function parsePassageManifest(csvText) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const text = String(csvText ?? '').replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell.length === 0) quoted = true;
    else if (ch === ',') { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell.trim()); cell = '';
      if (row.some(value => value !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some(value => value !== '')) rows.push(row);
  if (quoted) throw new Error('CSV manifest contains an unterminated quoted field.');
  if (!rows.length) throw new Error('CSV manifest is empty.');
  const headers = rows.shift().map(value => value.toLowerCase().replace(/[ -]+/g, '_'));
  const fileIndex = headers.findIndex(value => ['filename','file','source_filename','path'].includes(value));
  const codeIndex = headers.findIndex(value => ['profile_code','exam_code','destination_profile'].includes(value));
  if (fileIndex < 0 || codeIndex < 0) throw new Error('Manifest requires filename (or path) and profile_code columns.');
  const mapping = new Map();
  for (const values of rows) {
    const filename = String(values[fileIndex] || '').replace(/\\/g, '/').trim();
    const profileCode = String(values[codeIndex] || '').trim();
    if (!filename || !profileCode) throw new Error('Every manifest row needs a filename and profile_code.');
    const key = filename.toLowerCase();
    if (mapping.has(key)) throw new Error('Manifest contains a duplicate filename: ' + filename);
    mapping.set(key, profileCode);
  }
  return mapping;
}

export async function extractPassageZip(file, options = {}) {
  if (!file || !Number.isFinite(file.size) || file.size < 1 || file.size > PASSAGE_ARCHIVE_LIMITS.archiveBytes) {
    throw new Error('ZIP archive must be between 1 byte and 50 MB.');
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  let sawEndSignature = false;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i -= 1) {
    if (view.getUint32(i, true) !== 0x06054b50) continue;
    sawEndSignature = true;
    const candidateCommentLength = view.getUint16(i + 20, true);
    if (i + 22 + candidateCommentLength === bytes.length) { eocd = i; break; }
  }
  if (eocd < 0) {
    if (sawEndSignature) throw new Error('ZIP end record comment length or trailing data is invalid.');
    throw new Error('ZIP central directory was not found.');
  }
  const diskNumber = view.getUint16(eocd + 4, true);
  const directoryDisk = view.getUint16(eocd + 6, true);
  const diskCount = view.getUint16(eocd + 8, true);
  const count = view.getUint16(eocd + 10, true);
  const directorySize = view.getUint32(eocd + 12, true);
  const commentLength = view.getUint16(eocd + 20, true);
  let cursor = view.getUint32(eocd + 16, true);
  if (eocd + 22 + commentLength !== bytes.length) throw new Error('ZIP end record comment length or trailing data is invalid.');
  if (diskNumber !== 0 || directoryDisk !== 0 || diskCount !== count) throw new Error('Multi-disk ZIP archives are not supported.');
  if (count === 0xffff || directorySize === 0xffffffff || cursor === 0xffffffff) {
    throw new Error('ZIP64 archives are not supported yet.');
  }
  if (count > PASSAGE_ARCHIVE_LIMITS.files) throw new Error('ZIP contains more than 500 entries.');
  const directoryStart = cursor;
  const directoryEnd = directoryStart + directorySize;
  if (directoryEnd > eocd || directoryEnd < directoryStart) throw new Error('ZIP central directory bounds are invalid.');
  const files = [];
  let expandedBytes = 0;
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > bytes.length || view.getUint32(cursor, true) !== 0x02014b50) {
      throw new Error('ZIP central directory entry is invalid.');
    }
    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const expectedCrc = view.getUint32(cursor + 16, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const diskStart = view.getUint16(cursor + 34, true);
    const externalAttributes = view.getUint32(cursor + 38, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const entryEnd = cursor + 46 + nameLength + extraLength + commentLength;
    if (entryEnd > directoryEnd || entryEnd < cursor) throw new Error('ZIP central directory entry exceeds its declared bounds.');
    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    validateExtraFields(bytes, cursor + 46 + nameLength, extraLength, 'central directory');
    cursor = entryEnd;
    if (diskStart !== 0) throw new Error('ZIP entries split across disks are not supported.');
    if (name.endsWith('/')) continue;
    if (!safePath(name)) throw new Error('ZIP contains an unsafe path.');
    if ((flags & 1) !== 0) throw new Error('Encrypted ZIP entries are not supported.');
    const unixMode = externalAttributes >>> 16;
    if (((unixMode & 0xf000) === 0xa000)) throw new Error('ZIP symbolic links are not supported.');
    if (!SUPPORTED.test(name)) continue;
    if (files.length >= PASSAGE_ARCHIVE_LIMITS.files) throw new Error('ZIP contains more than 500 supported source files.');
    if (uncompressedSize > 10 * 1024 * 1024) throw new Error('ZIP entry exceeds the 10 MB per-file limit: ' + name);
    expandedBytes += uncompressedSize;
    if (expandedBytes > PASSAGE_ARCHIVE_LIMITS.expandedBytes) throw new Error('Expanded ZIP contents exceed 200 MB.');
    if (localOffset + 30 > directoryStart || view.getUint32(localOffset, true) !== 0x04034b50) {
      throw new Error('ZIP local file header is invalid.');
    }
    const localFlags = view.getUint16(localOffset + 6, true);
    const localMethod = view.getUint16(localOffset + 8, true);
    const localCrc = view.getUint32(localOffset + 14, true);
    const localCompressedSize = view.getUint32(localOffset + 18, true);
    const localUncompressedSize = view.getUint32(localOffset + 22, true);
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const localNameEnd = localOffset + 30 + localNameLength;
    const localHeaderEnd = localNameEnd + localExtraLength;
    if (localHeaderEnd > directoryStart || localHeaderEnd < localOffset) throw new Error('ZIP local file header exceeds its declared bounds.');
    const localName = decoder.decode(bytes.subarray(localOffset + 30, localNameEnd));
    validateExtraFields(bytes, localNameEnd, localExtraLength, 'local header');
    if (localFlags !== flags || localMethod !== method || localName !== name) throw new Error('ZIP local and central directory metadata do not match.');
    // When bit 3 is clear, the local header must carry the same integrity
    // metadata as the central directory. With a data descriptor, zero values
    // are permitted and the central directory remains authoritative.
    if ((flags & 0x0008) === 0 && (localCrc !== expectedCrc || localCompressedSize !== compressedSize || localUncompressedSize !== uncompressedSize)) {
      throw new Error('ZIP local and central directory checksum or size metadata do not match.');
    }
    const start = localHeaderEnd;
    const end = start + compressedSize;
    if (end > directoryStart || end < start) throw new Error('ZIP entry data is truncated or overlaps the central directory.');
    const compressed = bytes.slice(start, end);
    let content;
    if (method === 0) content = compressed;
    else if (method === 8) {
      if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot extract deflated ZIP archives. Upload the extracted files instead.');
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      const reader = stream.getReader();
      const chunks = []; let actualSize = 0;
      while (true) {
        const result = await reader.read();
        if (result.done) break;
        actualSize += result.value.byteLength;
        if (actualSize > uncompressedSize || actualSize > 10 * 1024 * 1024) {
          await reader.cancel();
          throw new Error('ZIP entry expanded beyond its declared or permitted size: ' + name);
        }
        chunks.push(result.value);
      }
      content = new Uint8Array(actualSize);
      let offset = 0;
      for (const chunk of chunks) { content.set(chunk, offset); offset += chunk.byteLength; }
    } else throw new Error('ZIP compression method is not supported for ' + name);
    if (content.byteLength !== uncompressedSize) throw new Error('ZIP entry size verification failed: ' + name);
    if (crc32(content) !== expectedCrc) throw new Error('ZIP entry checksum verification failed: ' + name);
    const parts = name.replace(/\\/g, '/').split('/');
    const folderProfileCode = parts.length > 1 ? parts[0] : '';
    const output = new File([content], parts.at(-1), { type: '', lastModified: Date.now() });
    Object.defineProperty(output, 'relativePath', { value: name });
    Object.defineProperty(output, 'folderProfileCode', { value: folderProfileCode });
    files.push(output);
  }
  if (cursor !== directoryEnd) throw new Error('ZIP central directory size does not match its entries.');
  if (files.length > PASSAGE_ARCHIVE_LIMITS.files) throw new Error('ZIP contains more than 500 supported source files.');
  return { files, expandedBytes };
}

export function resolveArchiveProfile(file, manifest, profiles) {
  const path = String(file?.relativePath || file?.webkitRelativePath || file?.name || '');
  const explicit = manifest?.get(path.toLowerCase()) || manifest?.get(String(file?.name || '').toLowerCase()) || file?.folderProfileCode || '';
  if (!explicit) return { examId: null, profileCode: null, needsManualAssignment: true };
  const profile = profiles.find(item => String(item.code || '').toLowerCase() === String(explicit).trim().toLowerCase());
  if (!profile || profile.active === false || profile.status === 'inactive') {
    return { examId: null, profileCode: null, needsManualAssignment: true, mappingError: 'Unknown or inactive profile code: ' + explicit };
  }
  return { examId: Number(profile.id), profileCode: String(profile.code), needsManualAssignment: false };
}

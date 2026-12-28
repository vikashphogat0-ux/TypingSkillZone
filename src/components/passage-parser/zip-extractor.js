const SUPPORTED = new Set(["txt", "docx", "doc", "pdf", "html", "htm", "rtf", "md", "csv"]);
const decoder = new TextDecoder("utf-8", { fatal: false });
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let value = n;
    for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[n] = value >>> 0;
  }
  return table;
})();
function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) value = crcTable[(value ^ byte) & 0xff] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}
function extension(name) {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
}
function mimeFor(ext) {
  return ({
    txt: "text/plain", md: "text/markdown", csv: "text/csv",
    html: "text/html", htm: "text/html", rtf: "application/rtf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    doc: "application/msword", pdf: "application/pdf"
  })[ext] || "application/octet-stream";
}
function safeEntryName(name) {
  const normalized = String(name).replace(/\\/g, "/");
  if (!normalized || normalized.startsWith("/") || /^[a-z]:/i.test(normalized)) return false;
  return !normalized.split("/").some(part => part === ".." || part === ".");
}
function findEndOfCentralDirectory(bytes, view) {
  const minimum = Math.max(0, bytes.length - 65557);
  for (let offset = bytes.length - 22; offset >= minimum; offset--) {
    if (view.getUint32(offset, true) === 0x06054b50) return offset;
  }
  throw new Error("The ZIP central directory is missing or corrupt.");
}
async function inflateRaw(bytes) {
  if (typeof DecompressionStream !== "function") throw new Error("ZIP extraction requires a browser with raw DEFLATE support. Extract the ZIP on your computer and upload one supported document.");
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch (error) {
    throw new Error("A ZIP entry could not be decompressed: " + (error?.message || "unsupported compression method"));
  }
}

/**
 * Read a single uploaded ZIP source safely. No paths are written to disk and
 * no manifest is required. Only supported document entries are returned.
 */
export async function extractZipDocuments(file, limits = {}) {
  const archiveBytes = Number(limits.archiveBytes || 50 * 1024 * 1024);
  const expandedBytes = Number(limits.expandedBytes || 200 * 1024 * 1024);
  const fileBytes = Number(limits.fileBytes || 8 * 1024 * 1024);
  const maxFiles = Number(limits.sourceFiles || 500);
  if (!file || !file.name || extension(file.name) !== "zip") throw new Error("Choose one .ZIP source archive.");
  if (file.size > archiveBytes) throw new Error("The ZIP archive exceeds the 50 MB upload limit.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = findEndOfCentralDirectory(bytes, view);
  const diskNumber = view.getUint16(eocd + 4, true);
  const centralDisk = view.getUint16(eocd + 6, true);
  const diskEntries = view.getUint16(eocd + 8, true);
  const totalEntries = view.getUint16(eocd + 10, true);
  const centralSize = view.getUint32(eocd + 12, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  if (diskNumber !== 0 || centralDisk !== 0 || diskEntries !== totalEntries) throw new Error("Multi-disk ZIP archives are not supported.");
  if (totalEntries === 0) throw new Error("The ZIP archive contains no files.");
  if (totalEntries === 0xffff || centralOffset === 0xffffffff || centralSize === 0xffffffff) throw new Error("ZIP64 archives are not supported by this upload flow.");
  if (totalEntries > maxFiles) throw new Error("The ZIP archive contains more than " + maxFiles + " entries.");
  if (centralOffset + centralSize > eocd || centralOffset + centralSize > bytes.length) throw new Error("The ZIP central directory is outside the archive bounds.");

  const entries = [];
  const warnings = [];
  let offset = centralOffset;
  let expandedTotal = 0;
  for (let index = 0; index < totalEntries; index++) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) throw new Error("A ZIP directory entry is malformed.");
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const expectedCrc = view.getUint32(offset + 16, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const externalAttributes = view.getUint32(offset + 38, true);
    const localOffset = view.getUint32(offset + 42, true);
    const end = offset + 46 + nameLength + extraLength + commentLength;
    if (end > bytes.length) throw new Error("A ZIP file name or directory record is truncated.");
    const entryName = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    offset = end;
    if (entryName.endsWith("/")) continue;
    if (!safeEntryName(entryName)) throw new Error("The ZIP archive contains an unsafe file path.");
    if (entryName.split("/").some(part => part.startsWith(".")) || entryName.startsWith("__MACOSX/")) continue;
    const ext = extension(entryName);
    if (!SUPPORTED.has(ext)) { warnings.push("Skipped unsupported archive entry: " + entryName); continue; }
    if ((flags & 1) !== 0) throw new Error("Encrypted ZIP entries are not supported: " + entryName);
    if ((externalAttributes >>> 16 & 0xf000) === 0xa000) throw new Error("Symbolic links are not allowed in ZIP uploads: " + entryName);
    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localOffset === 0xffffffff) throw new Error("ZIP64 entries are not supported.");
    if (uncompressedSize > fileBytes) throw new Error(entryName + " exceeds the 8 MB per-document limit.");
    expandedTotal += uncompressedSize;
    if (expandedTotal > expandedBytes) throw new Error("The ZIP expands beyond the 200 MB total extraction limit.");
    if (method !== 0 && method !== 8) throw new Error("Unsupported ZIP compression method for " + entryName + ".");
    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) throw new Error("The local ZIP header is invalid for " + entryName + ".");
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > bytes.length) throw new Error("Compressed data is truncated for " + entryName + ".");
    const compressed = bytes.subarray(dataStart, dataEnd);
    const content = method === 0 ? new Uint8Array(compressed) : await inflateRaw(compressed);
    if (content.length !== uncompressedSize) throw new Error("Expanded size validation failed for " + entryName + ".");
    if (crc32(content) !== expectedCrc) throw new Error("CRC validation failed for " + entryName + ".");
    const basename = entryName.split("/").pop();
    entries.push({ name: entryName, file: new File([content], basename, { type: mimeFor(ext), lastModified: file.lastModified || Date.now() }) });
    if (entries.length > maxFiles) throw new Error("The ZIP archive contains more than " + maxFiles + " supported documents.");
  }
  if (!entries.length) throw new Error("The ZIP contains no supported document files. Supported entries: TXT, DOCX, DOC, PDF, HTML, RTF, MD and CSV.");
  return { entries, expandedBytes: expandedTotal, warnings };
}

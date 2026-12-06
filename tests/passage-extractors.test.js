import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { File } from 'node:buffer';
import { extractPassageFile } from '../src/components/passage-parser/passage-extractors.js';

test('TXT extraction preserves literal tabs and line breaks in the source snapshot', async () => {
  const source = 'First line\twith a real tab.\nSecond line remains on its own line.\n\nThird paragraph.';
  const file = new File([source], 'preserved-source.txt', { type: 'text/plain' });
  const result = await extractPassageFile(file);
  assert.equal(result.sourceFormat, 'txt');
  assert.equal(result.sourceContent, source);
});

test('RTF extraction preserves paragraph boundaries', async () => {
  const source = String.raw`{\rtf1\ansi\deff0{\fonttbl{\f0 Times New Roman;}}\f0\fs24 First paragraph of an RTF file.\par\par Second paragraph is separated by a paragraph marker.}`;
  const file = new File([source], 'paragraphs.rtf', { type: 'application/rtf' });
  const result = await extractPassageFile(file);
  assert.equal(result.sourceFormat, 'rtf');
  assert.match(result.sourceContent, /First paragraph of an RTF file\./);
  assert.match(result.sourceContent, /Second paragraph is separated/);
  assert.equal(result.sourceContent.split(/\n\s*\n/u).filter(Boolean).length, 2);
});

test('digital PDF extraction returns selectable text', async () => {
  const stream = 'BT /F1 16 Tf 72 720 Td (First paragraph of a digital PDF passage.) Tj 0 -26 Td (Second paragraph preserves the line.) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + Buffer.byteLength(stream) + ' >>\nstream\n' + stream + '\nendstream'
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(Buffer.byteLength(pdf, 'binary'));
    pdf += (index + 1) + ' 0 obj\n' + objects[index] + '\nendobj\n';
  }
  const xref = Buffer.byteLength(pdf, 'binary');
  pdf += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
  for (const offset of offsets.slice(1)) pdf += String(offset).padStart(10, '0') + ' 00000 n \n';
  pdf += 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
  const file = new File([Buffer.from(pdf, 'binary')], 'selectable.pdf', { type: 'application/pdf' });
  const result = await extractPassageFile(file);
  assert.equal(result.sourceFormat, 'pdf');
  assert.match(result.sourceContent, /First paragraph of a digital PDF passage/);
  assert.match(result.sourceContent, /Second paragraph preserves the line/);
});

test('DOCX extraction retains document paragraph boundaries', async () => {
  const { OfficeConverter } = await import('officeparser/slim');
  const source = new File([
    '# Passage source\n\nFirst paragraph has enough text to represent a complete passage source.\n\nSecond paragraph also remains a distinct paragraph after extraction.'
  ], 'generated-source.md', { type: 'text/markdown' });
  const generated = await OfficeConverter.convert(source, 'docx');
  const docx = new File([generated.value], 'generated-source.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
  const result = await extractPassageFile(docx);
  assert.equal(result.sourceFormat, 'docx');
  assert.ok(result.sourceContent.includes('\n\n'));
  assert.equal(result.sourceContent.split(/\n\s*\n/u).filter(Boolean).length, 3);
});

test('legacy binary DOC extraction reads a genuine OLE Word document', async () => {
  const bytes = await readFile(new URL('./fixtures/sample-document-small.doc', import.meta.url));
  const file = new File([bytes], 'sample-document-small.doc', { type: 'application/msword' });
  const result = await extractPassageFile(file);
  assert.equal(result.sourceFormat, 'doc');
  assert.ok(result.sourceContent.length > 1000);
  assert.match(result.sourceContent, /Sample Business Document/);
});

test('unsupported source files fail with a clear format message', async () => {
  const file = new File(['data'], 'archive.zip', { type: 'application/zip' });
  await assert.rejects(() => extractPassageFile(file), /Unsupported file type \.zip/);
});

test('plain-text extraction preserves CRLF, double spaces and literal tabs verbatim', async () => {
  const source = 'First line with  two spaces.\r\n\r\nSecond line with a literal tab:\tkept.';
  const file = new File([source], 'exact-source.txt', { type: 'text/plain' });
  const result = await extractPassageFile(file);
  assert.equal(result.sourceContent, source);
  assert.equal(result.sourceFormat, 'txt');
});

test('files larger than the per-file limit are rejected before extraction', async () => {
  const file = new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'large.txt', { type: 'text/plain' });
  await assert.rejects(() => extractPassageFile(file), /8 MB per-file limit/);
});

test('extracted text exceeding the passage limit is rejected before import', async () => {
  const file = new File(['A'.repeat(250001)], 'oversized.txt', { type: 'text/plain' });
  await assert.rejects(() => extractPassageFile(file), /250,000 characters/);
});

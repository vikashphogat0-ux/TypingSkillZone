import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { File } from 'node:buffer';
import { extractPassageFile, composePassageBlocks, splitPassageBlocks } from '../src/components/passage-parser/passage-extractors.js';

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
  assert.ok(result.sourceContent.includes('First paragraph has enough text'));
  assert.ok(result.sourceContent.includes('Second paragraph also remains'));
  assert.ok(result.structuredBlocks.length >= 3);
  assert.ok(result.structuredBlocks.some(block => block.type === 'heading' && /Passage source/i.test(block.text)));
  assert.ok(result.structuredBlocks.some(block => block.type === 'paragraph' && /First paragraph has enough text/i.test(block.text)));
  assert.ok(result.structuredBlocks.some(block => block.type === 'paragraph' && /Second paragraph also remains/i.test(block.text)));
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


test('Markdown headings are identified as blocks and remain part of the passage body', async () => {
  const source = '# Importance of Education\n\nEducation builds knowledge and improves decision-making for people in every community.';
  const file = new File([source], 'education.md', { type: 'text/markdown' });
  const result = await extractPassageFile(file);
  assert.equal(result.structuredBlocks[0].type, 'heading');
  assert.match(composePassageBlocks(result.structuredBlocks), /^Importance of Education/);
  assert.match(result.sourceContent, /# Importance of Education/);
});

test('explicit passage markers split a combined source into separate candidates without discarding headings', () => {
  const blocks = [
    { id: 'B1', type: 'passage-marker', text: 'PASSAGE 1', includeInPassage: false },
    { id: 'B2', type: 'heading', text: 'Importance of Education', includeInPassage: true },
    { id: 'B3', type: 'paragraph', text: 'Education helps people acquire knowledge and useful skills.', includeInPassage: true },
    { id: 'B4', type: 'passage-marker', text: 'PASSAGE 2', includeInPassage: false },
    { id: 'B5', type: 'heading', text: 'Modern Technology', includeInPassage: true },
    { id: 'B6', type: 'paragraph', text: 'Technology changes how people communicate and work.', includeInPassage: true }
  ];
  const candidates = splitPassageBlocks(blocks);
  assert.equal(candidates.length, 2);
  assert.equal(candidates[0].title, 'Importance of Education');
  assert.equal(candidates[1].title, 'Modern Technology');
  assert.doesNotMatch(composePassageBlocks(candidates[0].blocks), /Importance of Education|PASSAGE 1/);
  assert.doesNotMatch(composePassageBlocks(candidates[1].blocks), /Modern Technology|PASSAGE 2/);
  assert.match(composePassageBlocks(candidates[0].blocks), /Education helps people acquire/);
  assert.match(composePassageBlocks(candidates[1].blocks), /Technology changes how people communicate/);
});

test('repeated document headers and footers can be retained in source but excluded from typing text', () => {
  const blocks = [
    { id: 'B1', type: 'header', text: 'Typing Skill Zone', includeInPassage: false },
    { id: 'B2', type: 'heading', text: 'The Value of Time', includeInPassage: true },
    { id: 'B3', type: 'paragraph', text: 'Time is valuable and should be used carefully.', includeInPassage: true },
    { id: 'B4', type: 'footer', text: 'Page 1 of 1', includeInPassage: false }
  ];
  assert.match(composePassageBlocks(blocks, { includeExcluded: true }), /Typing Skill Zone/);
  assert.match(composePassageBlocks(blocks, { includeExcluded: true }), /Page 1 of 1/);
  assert.doesNotMatch(composePassageBlocks(blocks), /Page 1 of 1/);
  assert.match(composePassageBlocks(blocks), /The Value of Time/);
});


test('explicit passage markers split plain text and extract headings into passage titles', async () => {
  const source = [
    'PASSAGE 1',
    'Importance of Education',
    'Education improves knowledge and supports better decisions in society.',
    'PASSAGE 2',
    'Modern Technology',
    'Technology affects communication, learning and the modern workplace.'
  ].join('\n');
  const file = new File([source], 'two-passages.txt', { type: 'text/plain' });
  const result = await extractPassageFile(file);
  const candidates = splitPassageBlocks(result.structuredBlocks);
  assert.equal(candidates.length, 2);
  assert.equal(candidates[0].title, 'Importance of Education');
  assert.equal(candidates[1].title, 'Modern Technology');
  assert.doesNotMatch(composePassageBlocks(candidates[0].blocks), /Importance of Education/);
  assert.doesNotMatch(composePassageBlocks(candidates[1].blocks), /Modern Technology/);
  assert.match(composePassageBlocks(candidates[0].blocks), /Education improves knowledge/);
  assert.match(composePassageBlocks(candidates[1].blocks), /Technology affects communication/);
});

test('descriptive passage markers become the saved passage titles', () => {
  const blocks = [
    { id: 'B1', type: 'heading', text: 'PASSAGE 1: Education and Society', includeInPassage: true },
    { id: 'B2', type: 'paragraph', text: 'Education helps citizens develop knowledge and useful skills.', includeInPassage: true },
    { id: 'B3', type: 'heading', text: 'PASSAGE 2: Technology', includeInPassage: true },
    { id: 'B4', type: 'paragraph', text: 'Technology changes how people communicate and work.', includeInPassage: true }
  ];
  const candidates = splitPassageBlocks(blocks);
  assert.equal(candidates.length, 2);
  assert.equal(candidates[0].title, 'Education and Society');
  assert.equal(candidates[1].title, 'Technology');
  assert.doesNotMatch(composePassageBlocks(candidates[0].blocks), /PASSAGE 1/);
  assert.doesNotMatch(composePassageBlocks(candidates[1].blocks), /PASSAGE 2/);
});


test('RKC-styled document headers and test-number headings produce two independent TypingSkillZone passage candidates', () => {
  const source = [
    'RKC Nawada, online Webbased Typing Test',
    'RKC Typing Test All Exam Link - https://rkcnawada.online/best-typing-software-rkc.php',
    'CRPF-hcm-Eng-Test-Dated-2025-02-01-Test NO.-19060',
    'In the Bay of Bengal, the Arabian Sea and the Indian Ocean region. It will neither be prudent nor practical to expect neighbors to always act according to our convenience. There is a need to maximize the potential of the Andaman and Nicobar Islands and Lakshadweep to keep an eye on the activities of PLA Navies.',
    'Word Count: 497, Character Length: 2943 characters',
    'RKC, Nawada Passage - Delhi_Police_Typing-Dated-2026-12-06-Test NO.-29690',
    'Delhi_Police_Typing-Dated-2026-12-06-Test NO.-29690',
    'Worldwide, AIFs play a pivotal role in the future of real estate investments. There has been a wave of venture capital investments in India for the past few years.',
    'Investment managers achieve consistent and compelling value propositions for their investors. They bring adequate AIF investment opportunities and manage financial assets.',
    'As a result, it offers the advantage of a defensive investment option. Real estate alternative capital funds offer an efficient hedge mechanism through portfolio diversification.',
    'Undoubtedly, the AIF popularity is growing in India. For the continuous growth of AIFs in India, the Government must accept the industry anticipations.',
    'Sebi regulatory framework will encourage capital formation and go a long way toward meeting India requirements for investment in Real estate.'
  ].join('\n');

  const candidates = splitPassageBlocks([
    { id: 'B0001', type: 'paragraph', text: source, includeInPassage: true }
  ]);

  assert.equal(candidates.length, 2);
  assert.equal(candidates[0].title, 'CRPF-hcm-Eng-Test-Dated-2025-02-01-Test NO.-19060');
  assert.equal(candidates[1].title, 'Delhi_Police_Typing-Dated-2026-12-06-Test NO.-29690');

  const first = composePassageBlocks(candidates[0].blocks);
  const second = composePassageBlocks(candidates[1].blocks);
  assert.match(first, /In the Bay of Bengal/);
  assert.match(second, /Worldwide, AIFs play/);
  assert.doesNotMatch(first, /RKC Nawada|Word Count|rkcnawada\.online/i);
  assert.doesNotMatch(second, /RKC, Nawada Passage|rkcnawada\.online/i);
  assert.match(composePassageBlocks(candidates[0].blocks, { includeExcluded: true }), /CRPF-hcm-Eng-Test/);
});

test('separate structured document headings split passages without requiring a marker line', () => {
  const candidates = splitPassageBlocks([
    { id:'B1', type:'heading', text:'CRPF-hcm-Eng-Test-Dated-2025-02-01-Test NO.-19060' },
    { id:'B2', type:'paragraph', text:'The first passage body is long enough to be stored independently and keep its own title.' },
    { id:'B3', type:'heading', text:'Delhi_Police_Typing-Dated-2026-12-06-Test NO.-29690' },
    { id:'B4', type:'paragraph', text:'The second passage body is also long enough to create a separate saved passage record.' }
  ]);
  assert.equal(candidates.length, 2);
  assert.equal(candidates[0].title, 'CRPF-hcm-Eng-Test-Dated-2025-02-01-Test NO.-19060');
  assert.equal(candidates[1].title, 'Delhi_Police_Typing-Dated-2026-12-06-Test NO.-29690');
});


test('CSV bulk import creates one independent passage candidate per row and excludes CSV columns from typing content', async () => {
  const quote = value => '"' + String(value).replace(/"/gu, '""') + '"';
  const rows = [
    ['passage_number', 'title', 'content', 'language', 'script', 'source_reference']
  ];
  for (let index = 1; index <= 10; index += 1) {
    rows.push([
      String(index),
      'Passage heading ' + index,
      'Passage ' + index + ' begins with a quoted phrase, "a separate idea", and enough text for a real typing examination.\\n\\nThe second paragraph of passage ' + index + ' includes commas, dates such as 07, December 2026, and a complete independent conclusion.',
      'English',
      'QWERTY',
      'source-row-' + index
    ]);
  }
  const csv = rows.map(row => row.map(quote).join(',')).join('\\r\\n');
  const file = new File([csv], 'first-ten-passages.csv', { type: 'text/csv' });
  const extracted = await extractPassageFile(file);
  const candidates = splitPassageBlocks(extracted.structuredBlocks);

  assert.equal(extracted.sourceFormat, 'csv');
  assert.equal(extracted.sourceContent, csv, 'the original CSV snapshot is preserved verbatim');
  assert.equal(candidates.length, 10, 'each CSV data row becomes a separate candidate');

  candidates.forEach((candidate, index) => {
    const number = index + 1;
    const body = composePassageBlocks(candidate.blocks);
    const fullSource = composePassageBlocks(candidate.blocks, { includeExcluded: true });
    assert.equal(candidate.title, 'Passage heading ' + number);
    assert.equal(candidate.passageNumber, number);
    assert.equal(candidate.language, 'English');
    assert.equal(candidate.script, 'QWERTY');
    assert.match(body, new RegExp('Passage ' + number + ' begins'));
    assert.match(body, new RegExp('independent conclusion'));
    assert.doesNotMatch(body, /passage_number,title,content|source_reference|source-row-/i);
    assert.match(fullSource, new RegExp('source-row-' + number));
    if (number < 10) assert.doesNotMatch(fullSource, new RegExp('source-row-' + (number + 1)));
  });
});

test('CSV parser handles quoted commas, escaped quotes, and multiline passage cells', async () => {
  const csv = [
    'passage_number,title,content,language,script,source_reference',
    '1,"Public policy, governance","The passage contains a comma, an escaped quote ""quoted words"", and a separate paragraph.',
    'A second line belongs to the same CSV cell and must not create another passage row.","English","QWERTY","policy-source"'
  ].join('\\r\\n');
  const file = new File([csv], 'quoted-passages.csv', { type: 'text/csv' });
  const extracted = await extractPassageFile(file);
  const candidates = splitPassageBlocks(extracted.structuredBlocks);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].title, 'Public policy, governance');
  const body = composePassageBlocks(candidates[0].blocks);
  assert.match(body, /"quoted words"/);
  assert.match(body, /A second line belongs to the same CSV cell/);
  assert.doesNotMatch(body, /passage_number,title,content/);
});

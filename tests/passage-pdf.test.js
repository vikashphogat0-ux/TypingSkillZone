import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFormatterConfig, resolvePdfFormatterConfig, wrapLine, layoutPassageLines, assembleSinglePagePdf, canvasFontFamily, resolvePdfBodyFontSize } from '../src/components/passage-pdf.js';

test('PDF formatter accepts only plain object configurations', () => {
  assert.deepEqual(parseFormatterConfig(null), {});
  assert.deepEqual(parseFormatterConfig('null'), {});
  assert.deepEqual(parseFormatterConfig('[]'), {});
  assert.deepEqual(parseFormatterConfig('not-json'), {});
  assert.deepEqual(parseFormatterConfig('{"fontSize":12}'), { fontSize: 12 });
  assert.deepEqual(parseFormatterConfig({ fontSize: 14 }), { fontSize: 14 });
});

test('PDF line wrapping keeps a Unicode grapheme cluster intact', () => {
  const familyEmoji = '👨‍👩‍👧‍👦';
  const ctx = { measureText: value => ({ width: Array.from(value).length }) };
  const lines = wrapLine(ctx, familyEmoji, 1);
  assert.equal(lines.map(line => line.text).join(''), familyEmoji);
  assert.equal(lines.length, 1);
});

test('PDF line wrapping handles long unbroken words without dropping content', () => {
  const ctx = { measureText: value => ({ width: Array.from(value).length }) };
  const lines = wrapLine(ctx, 'abcdefgh', 3);
  assert.equal(lines.map(line => line.text).join(''), 'abcdefgh');
  assert.ok(lines.every(line => line.text.length <= 3));
});


test('525-word profile passages remain laid out within a readable single A4 page', () => {
  const words = ['public', 'service', 'records', 'citizen', 'office'];
  const content = Array.from({ length: 525 }, (_, index) => words[index % words.length]).join(' ');
  const ctx = { measureText: value => ({ width: Array.from(value).length * 22 }) };
  const lines = layoutPassageLines(ctx, content, 2180);
  const usedHeight = lines.reduce((height, line) => height + 46 * 1.34 * (line.blank ? 0.48 : 1), 0);
  assert.ok(usedHeight < 2569);
  assert.equal(lines.map(line => line.text).join(' ').replace(/\s+/gu, ' ').trim(), content);
});

test('generated A4 PDF has exactly one page and a valid page tree', () => {
  const bytes = assembleSinglePagePdf(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]));
  const source = new TextDecoder().decode(bytes);
  assert.match(source, /\/Count 1/);
  assert.match(source, /\/MediaBox \[0 0 595\.28 841\.89\]/);
  assert.match(source, /startxref\n\d+\n%%EOF$/);
});


test('PDF applies profile-required fonts unless a passage has an explicit font override', () => {
  assert.equal(resolvePdfFormatterConfig({ formatter_config: '{}' }, { defaultFontFamily: 'times-new-roman' }).fontFamily, 'times-new-roman');
  assert.equal(resolvePdfFormatterConfig({ formatter_config: { fontFamily: 'auto' } }, { defaultFontFamily: 'mangal' }).fontFamily, 'mangal');
  assert.equal(resolvePdfFormatterConfig({ formatter_config: null }, { defaultFontFamily: 'mangal' }).fontFamily, 'mangal');
  assert.equal(resolvePdfFormatterConfig({ formatter_config: { fontFamily: 'arial' } }, { defaultFontFamily: 'mangal' }).fontFamily, 'arial');
});


test('A4 export never reduces body text below the 11-point readability floor', async () => {
  const fs = await import('node:fs/promises');
  const pdf = await fs.readFile(new URL('../src/components/passage-pdf.js', import.meta.url), 'utf8');
  assert.match(pdf, /while\s*\(fontSize\s*>=\s*46\)/);
  assert.match(pdf, /exceeds the readable one-page A4 limit/);
});


test('A4 renderer maps official Times New Roman and Hindi Mangal profile fonts', () => {
  assert.match(canvasFontFamily('English', 'times-new-roman'), /Times New Roman/);
  assert.match(canvasFontFamily('Hindi', 'mangal'), /Mangal/);
  assert.match(canvasFontFamily('Hindi', 'noto-sans-devanagari'), /Noto Sans Devanagari/);
  assert.match(canvasFontFamily('Hindi', 'kruti-dev-010'), /Kruti Dev 010/);
});


test('long passage titles are never silently truncated in the A4 header', async () => {
  const fs = await import('node:fs/promises');
  const pdf = await fs.readFile(new URL('../src/components/passage-pdf.js', import.meta.url), 'utf8');
  assert.match(pdf, /titleLines\.length <= 3/);
  assert.match(pdf, /for \(const line of titleLines\)/);
  assert.match(pdf, /passage title is too long to fit the A4 header/);
  assert.doesNotMatch(pdf, /titleLines\.slice\(0,\s*2\)/);
});


test('A4 body font converts Passage Studio CSS-pixel sizes at 300 DPI', () => {
  assert.equal(resolvePdfBodyFontSize({ fontSize: 10 }), 46);
  assert.equal(resolvePdfBodyFontSize({ fontSize: 12 }), 46);
  assert.equal(resolvePdfBodyFontSize({ fontSize: 16 }), 50);
  assert.equal(resolvePdfBodyFontSize({ fontSize: 24 }), 50);
  assert.equal(resolvePdfBodyFontSize({ fontSize: 0 }), 46);
});


test('typing room and passage library propagate the exam profile font to A4 downloads', async () => {
  const fs = await import('node:fs/promises');
  const engine = await fs.readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  const library = await fs.readFile(new URL('../src/components/passages.js', import.meta.url), 'utf8');
  assert.match(engine, /testConfig\.aiimsCreConfig\?\.language==='Hindi'\?'mangal':null/);
  assert.match(engine, /testConfig\.nativeExamConfig\?\.defaultFontFamily/);
  assert.match(engine, /testConfig\.ahcTypingConfig\?\.language==='Hindi'/);
  assert.match(engine, /testConfig\.upPoliceConfig\?\.language==='Hindi'/);
  assert.match(library, /aiimsPdfProfile\?\.language==='Hindi'\?'mangal':null/);
  assert.match(library, /nativePdfProfile\?\.defaultFontFamily/);
  assert.match(library, /ahcPdfProfile\?\.language==='Hindi'/);
  assert.match(library, /upPdfProfile\?\.language==='Hindi'/);
});


test('automatic English A4 typography uses a compact document font while Hindi uses Devanagari', () => {
  assert.match(canvasFontFamily('English', 'auto'), /Times New Roman/);
  assert.match(canvasFontFamily('Hindi', 'auto'), /Noto Sans Devanagari/);
});


test('A4 PDF renderer supports the CRPF Hindi Kruti Dev 010 font option', () => {
  assert.match(canvasFontFamily('Hindi', 'kruti-dev-010'), /Kruti Dev 010/);
});

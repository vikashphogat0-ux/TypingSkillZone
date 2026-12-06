const extension = (name) => String(name || '').split('.').pop().toLowerCase();

const cleanRtf = (value) => String(value || '')
  .replace(/\\'([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  .replace(/\\par[d]?\b/g, '\n')
  .replace(/\\tab\b/g, '\t')
  .replace(/\\[a-z]+-?\d* ?/gi, '')
  .replace(/[{}]/g, '')
  .replace(/\\\\/g, '\\');

async function htmlToText(file) {
  const source = await file.text();
  const doc = new DOMParser().parseFromString(source, 'text/html');
  doc.querySelectorAll('script,style,noscript,svg,template').forEach(node => node.remove());
  const value = (doc.body.innerText || doc.body.textContent || '').replace(/\u00a0/g, ' ');
  return value.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function extractOffice(file, type) {
  const { OfficeParser } = await import('officeparser/slim');
  const ast = await OfficeParser.parseOffice(file, {
    fileType: type,
    extractAttachments: false,
    ocr: false,
    pdfParserConfig: { extractTextColor: false }
  });
  const result = await ast.to('text', {
    textConfig: {
      newlineDelimiter: '\n\n',
      pageSeparator: '\n\n',
      preserveLayout: true
    }
  });
  const text = typeof result === 'string' ? result : result?.value;
  if (!text || !String(text).trim()) throw new Error('No selectable text was found. This file may be scanned; OCR is required before importing it.');
  return {
    text: String(text).replace(/\r\n?/g, '\n'),
    detectedType: type,
    title: ast.metadata?.title || '',
    author: ast.metadata?.author || ''
  };
}

async function extractLegacyDoc(file) {
  const [wordModule, bufferModule] = await Promise.all([
    import('word-extractor'),
    import('buffer/index.js')
  ]);
  const WordExtractor = wordModule.default || wordModule.WordExtractor;
  const BufferClass = bufferModule.Buffer || bufferModule.default?.Buffer ||
    bufferModule.default || globalThis.Buffer;
  if (typeof WordExtractor !== 'function' || typeof BufferClass?.from !== 'function') {
    throw new Error('Browser-compatible DOC extraction dependencies could not be initialized.');
  }
  const bytes = await file.arrayBuffer();
  const document = await new WordExtractor().extract(BufferClass.from(bytes));
  const text = document.getBody();
  if (!text || !text.trim()) throw new Error('No text was detected in this legacy DOC file.');
  return { text: String(text).replace(/\r\n?/g, '\n'), detectedType: 'doc' };
}

export async function extractPassageFile(file) {
  if (!file || !file.name) throw new Error('Choose a file first.');
  const ext = extension(file.name);
  if (file.size > 8 * 1024 * 1024) throw new Error(file.name + ' exceeds the 8 MB per-file limit.');
  let result;
  if (['txt','md','csv'].includes(ext)) {
    result = { text: await file.text(), detectedType: ext };
  } else if (['html','htm'].includes(ext)) {
    result = { text: await htmlToText(file), detectedType: 'html' };
  } else if (ext === 'rtf') {
    result = await extractOffice(file, 'rtf');
  } else if (ext === 'docx') {
    result = await extractOffice(file, 'docx');
  } else if (ext === 'pdf') {
    result = await extractOffice(file, 'pdf');
  } else if (ext === 'doc') {
    try {
      result = await extractLegacyDoc(file);
    } catch (error) {
      throw new Error('Legacy .DOC extraction failed: ' + (error?.message || 'unsupported Word file') + '. Try opening it in Word and saving as .DOCX or .TXT.');
    }
  } else {
    throw new Error('Unsupported file type .' + ext + '. Supported: TXT, DOCX, DOC, PDF, HTML, HTM, RTF, MD and CSV.');
  }
  const text = String(result.text ?? '');
  if (!text.trim()) throw new Error(file.name + ' contains no extractable text.');
  if (text.length > 250000) throw new Error(file.name + ' extracts to more than 250,000 characters. Split the document into smaller passages before importing.');
  return {
    filename: file.name,
    mimeType: file.type || 'application/octet-stream',
    sourceFormat: result.detectedType || ext,
    sourceContent: text,
    suggestedTitle: result.title || file.name.replace(/\.[^.]+$/, ''),
    author: result.author || ''
  };
}

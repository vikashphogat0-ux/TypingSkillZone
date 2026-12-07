const extension = (name) => String(name || '').split('.').pop().toLowerCase();

const normaliseNewlines = (value) => String(value || '').replace(/\r\n?/g, '\n');
const cleanBlockText = (value) => String(value ?? '')
  .replace(/\u00a0/g, ' ')
  .replace(/\u0000/g, '')
  .replace(/[ \t]+\n/g, '\n')
  .trim();

function makeBlock(text, type = 'paragraph', id = '', extra = {}) {
  return {
    id,
    type,
    text: cleanBlockText(text),
    includeInPassage: !['header', 'footer', 'page-number', 'passage-marker', 'metadata'].includes(type),
    confidence: type === 'paragraph' ? 0.9 : 0.98,
    ...extra
  };
}

function textOfNode(node) {
  if (!node || typeof node !== 'object') return '';
  if (typeof node.text === 'string' && node.text.trim()) return node.text;
  if (Array.isArray(node.children)) return node.children.map(textOfNode).filter(Boolean).join('');
  return '';
}

function styleValue(node) {
  const values = [
    node?.metadata?.style,
    node?.metadata?.paragraphStyle,
    node?.metadata?.styleName,
    node?.style,
    node?.formatting?.style
  ].filter(Boolean);
  return values.map(value => typeof value === 'string' ? value : JSON.stringify(value)).join(' ');
}

function officeBlockType(node) {
  const type = String(node?.type || '').toLowerCase();
  const style = styleValue(node);
  if (type === 'header') return 'header';
  if (type === 'footer') return 'footer';
  if (type === 'heading' || /\bheading\s*[1-6]\b|\btitle\b/i.test(style)) return 'heading';
  if (type === 'listitem' || type === 'list-item' || type === 'list_item') return 'list-item';
  if (type === 'list') return 'list';
  if (type === 'table') return 'table';
  if (type === 'paragraph') return 'paragraph';
  if (type === 'note' || type === 'footnote' || type === 'endnote') return 'note';
  if (type === 'page-number' || type === 'pagenumber') return 'page-number';
  return '';
}

function tableText(node) {
  const children = Array.isArray(node?.children) ? node.children : [];
  const rows = children.filter(child => String(child?.type || '').toLowerCase() === 'row');
  if (!rows.length) return textOfNode(node);
  return rows.map(row => {
    const cells = (row.children || []).filter(child => String(child?.type || '').toLowerCase() === 'cell');
    return (cells.length ? cells : row.children || []).map(textOfNode).join('\t');
  }).join('\n');
}

function officeBlocks(ast) {
  const blocks = [];
  let sequence = 0;
  let currentPage = 1;
  const add = (node, type, text) => {
    const value = cleanBlockText(text);
    if (!value) return;
    sequence += 1;
    const page = Number(node?.metadata?.pageNumber ?? node?.pageNumber ?? node?.bounds?.pageNumber ?? currentPage) || currentPage;
    const metadata = {};
    if (node?.metadata?.level !== undefined) metadata.level = node.metadata.level;
    if (node?.metadata?.style !== undefined) metadata.style = node.metadata.style;
    if (node?.bounds && typeof node.bounds === 'object') metadata.bounds = node.bounds;
    blocks.push(makeBlock(value, type, 'B' + String(sequence).padStart(4, '0'), {
      source: ast.type || 'office',
      page,
      confidence: type === 'heading' ? 0.99 : 0.96,
      metadata
    }));
  };

  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    const type = String(node.type || '').toLowerCase();
    if (type === 'break' && String(node.metadata?.kind || node.metadata?.type || '').toLowerCase().includes('page')) {
      currentPage += 1;
      return;
    }
    const kind = officeBlockType(node);
    if (kind === 'table') {
      add(node, 'table', tableText(node));
      return;
    }
    if (kind === 'heading' || kind === 'paragraph' || kind === 'list-item' || kind === 'header' || kind === 'footer' || kind === 'note' || kind === 'page-number') {
      add(node, kind, textOfNode(node));
      return;
    }
    if (kind === 'list' && !node.children?.length) {
      add(node, 'list', textOfNode(node));
      return;
    }
    if (Array.isArray(node.children) && node.children.length) {
      node.children.forEach(visit);
      return;
    }
    const text = textOfNode(node);
    if (text) add(node, kind || 'paragraph', text);
  };

  (ast.content || []).forEach(visit);
  const appendAuxiliary = (nodes, type) => {
    (nodes || []).forEach(node => {
      if (Array.isArray(node.children) && node.children.length) {
        node.children.forEach(child => add(child, type, textOfNode(child)));
      } else {
        add(node, type, textOfNode(node));
      }
    });
  };
  appendAuxiliary(ast.auxiliary?.headers, 'header');
  appendAuxiliary(ast.auxiliary?.footers, 'footer');
  return blocks;
}

function splitTextIntoBlocks(source, sourceType = 'txt') {
  const raw = normaliseNewlines(source);
  const blocks = [];
  let sequence = 0;
  const paragraphs = raw.split(/\n\s*\n/u);
  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) continue;
    const lines = paragraph.split('\n');
    let type = 'paragraph';
    let text = paragraph;
    if (sourceType === 'md') {
      const heading = paragraph.match(/^\s{0,3}(#{1,6})\s+([\s\S]+)$/u);
      if (heading) {
        type = 'heading';
        text = heading[2].trim();
      } else if (/^\s*(?:[-*+]|\d+[.)])\s+/u.test(paragraph)) {
        type = 'list';
        text = paragraph.replace(/^\s*(?:[-*+]|\d+[.)])\s+/gmu, '• ');
      }
    }
    // Explicit passage markers are kept as separate, excluded source blocks.
    const markerInfo = lines.length === 1 ? passageMarkerInfo(text) : { isMarker: false, title: '' };
    if (markerInfo.isMarker) type = 'passage-marker';
    sequence += 1;
    blocks.push(makeBlock(text, type, 'B' + String(sequence).padStart(4, '0'), {
      source: sourceType,
      confidence: type === 'heading' ? 0.99 : type === 'passage-marker' ? 1 : 0.85,
      ...(markerInfo.isMarker ? { includeInPassage: Boolean(markerInfo.title) } : {})
    }));
  }
  return blocks;
}

function passageMarkerInfo(value) {
  const match = String(value || '').match(/^\s*(?:[-=*#]+\s*)?(?:passage|text)\s*(?:(?:no\.?|number)\s*)?(?:#\s*)?(?:\d{1,3}|[ivxlcdm]{1,8})(?:\s*[:.)-]\s*(.*))?\s*$/iu);
  return match ? { isMarker: true, title: String(match[1] || '').trim() } : { isMarker: false, title: '' };
}
function isPassageMarker(value) {
  return passageMarkerInfo(value).isMarker;
}

export function composePassageBlocks(blocks, options = {}) {
  const includeExcluded = Boolean(options.includeExcluded);
  const selected = (Array.isArray(blocks) ? blocks : [])
    .filter(block => block && typeof block.text === 'string' && block.text.trim())
    .filter(block => includeExcluded || block.includeInPassage !== false);
  let output = '';
  let previousType = '';
  for (const block of selected) {
    const type = String(block.type || 'paragraph');
    const text = block.text;
    const listType = type === 'list' || type === 'list-item';
    const separator = !output ? '' : listType && (previousType === 'list' || previousType === 'list-item') ? '\n' : '\n\n';
    output += separator + text;
    previousType = type;
  }
  return output.trim();
}

function isSourceBrandingText(value) {
  const text = String(value || '').trim();
  return /^RKC\b/i.test(text) ||
    /\brkcnawada\.online\b/i.test(text) ||
    /typing test all exam link/i.test(text) ||
    /online webbased typing test/i.test(text);
}

function isSourceMetadataText(value) {
  const text = String(value || '').trim();
  return /^(?:word\s*count|character\s*length|characters?\s*count)\s*[:,-]/i.test(text) ||
    /^page\s+\d+\s+of\s+\d+$/i.test(text);
}

function isExamPassageTitleText(value) {
  const text = String(value || '').replace(/\s+/gu, ' ').trim();
  if (!text || text.length > 180 || isSourceBrandingText(text) || isSourceMetadataText(text)) return false;
  const hasDate = /\bdated[-_\s]?\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/i.test(text);
  const hasTestNumber = /\btest[\s_-]*(?:no\.?|number|#)[\s._:#-]*\d{2,}\b/i.test(text);
  return hasDate && hasTestNumber;
}

function isShortPassageHeading(value) {
  const text = String(value || '').trim();
  const words = text ? text.split(/\s+/u).length : 0;
  return text.length >= 3 && text.length <= 150 && words <= 18 &&
    !/[.!?;:,]$/u.test(text) && !isSourceBrandingText(text) && !isSourceMetadataText(text);
}

function isStructuredPassageTitle(block) {
  if (String(block?.type || '').toLowerCase() !== 'heading') return false;
  const style = String(block?.metadata?.style || '');
  const tag = String(block?.metadata?.tag || '').toLowerCase();
  return /\btitle\b|heading[\s_-]*1\b|\bh1\b/i.test(style) || tag === 'h1';
}

function expandPassageCandidates(inputBlocks) {
  const expanded = [];
  let sequence = 0;
  for (const original of Array.isArray(inputBlocks) ? inputBlocks : []) {
    if (!original || typeof original.text !== 'string' || !original.text.trim()) continue;
    const type = String(original.type || '').toLowerCase();
    if (['header', 'footer', 'page-number', 'note', 'footnote', 'endnote'].includes(type)) {
      expanded.push({ ...original, includeInPassage: false });
      continue;
    }

    const rawText = normaliseNewlines(original.text);
    const lines = rawText.split('\n');
    const hasUsefulBoundary = lines.some(line =>
      isPassageMarker(line) || isExamPassageTitleText(line) ||
      isSourceBrandingText(line) || isSourceMetadataText(line)
    );
    const whole = rawText.trim();
    if (lines.length === 1 || !hasUsefulBoundary) {
      if (isSourceBrandingText(whole) || isSourceMetadataText(whole)) {
        expanded.push({ ...original, type: isSourceMetadataText(whole) ? 'source-metadata' : 'source-header', includeInPassage: false });
      } else if (isPassageMarker(whole)) {
        const info = passageMarkerInfo(whole);
        expanded.push({
          ...original,
          type: 'passage-marker',
          text: whole,
          passageTitle: info.title || '',
          includeInPassage: Boolean(info.title)
        });
      } else if (isExamPassageTitleText(whole)) {
        expanded.push({ ...original, type: 'passage-title', text: whole, passageTitle: whole, includeInPassage: false });
      } else {
        expanded.push(original);
      }
      continue;
    }

    let ordinaryLines = [];
    let pendingTitleAfterMarker = false;
    const flush = () => {
      const text = ordinaryLines.join('\n').trim();
      if (text) {
        sequence += 1;
        expanded.push({ ...original, id: String(original.id || 'B') + '-part-' + sequence, text });
      }
      ordinaryLines = [];
    };

    for (const line of lines) {
      const text = line.trim();
      if (!text) {
        ordinaryLines.push('');
        continue;
      }
      if (isPassageMarker(text)) {
        flush();
        const info = passageMarkerInfo(text);
        sequence += 1;
        expanded.push({
          ...original,
          id: String(original.id || 'B') + '-marker-' + sequence,
          type: 'passage-marker',
          text,
          passageTitle: info.title || '',
          includeInPassage: Boolean(info.title)
        });
        pendingTitleAfterMarker = !info.title;
        continue;
      }
      if (isSourceBrandingText(text) || isSourceMetadataText(text)) {
        flush();
        sequence += 1;
        expanded.push({
          ...original,
          id: String(original.id || 'B') + '-meta-' + sequence,
          type: isSourceMetadataText(text) ? 'source-metadata' : 'source-header',
          text,
          includeInPassage: false
        });
        pendingTitleAfterMarker = false;
        continue;
      }
      if (isExamPassageTitleText(text)) {
        flush();
        sequence += 1;
        expanded.push({
          ...original,
          id: String(original.id || 'B') + '-title-' + sequence,
          type: 'passage-title',
          text,
          passageTitle: text,
          includeInPassage: false
        });
        pendingTitleAfterMarker = false;
        continue;
      }
      if (pendingTitleAfterMarker && isShortPassageHeading(text)) {
        flush();
        sequence += 1;
        expanded.push({
          ...original,
          id: String(original.id || 'B') + '-title-' + sequence,
          type: 'passage-title',
          text,
          passageTitle: text,
          includeInPassage: false,
          confidence: 0.82
        });
        pendingTitleAfterMarker = false;
        continue;
      }
      if (text) pendingTitleAfterMarker = false;
      ordinaryLines.push(line);
    }
    flush();
  }
  for (let index = 0; index < expanded.length; index += 1) {
    const marker = expanded[index];
    if (marker?.type !== 'passage-marker' || String(marker.passageTitle || '').trim()) continue;
    for (let next = index + 1; next < expanded.length; next += 1) {
      const candidate = expanded[next];
      if (!candidate || ['source-header', 'source-metadata'].includes(candidate.type)) continue;
      if (candidate.type === 'passage-marker' || candidate.type === 'passage-title') break;
      if (['heading', 'paragraph'].includes(candidate.type) && isShortPassageHeading(candidate.text)) {
        candidate.type = 'passage-title';
        candidate.passageTitle = String(candidate.text || '').trim();
        candidate.includeInPassage = false;
      }
      break;
    }
  }
  return expanded;
}

function passageSegmentTitle(segmentBlocks) {
  const marker = segmentBlocks.find(block => block?.type === 'passage-marker');
  if (marker) {
    const markerTitle = String(marker.passageTitle || passageMarkerInfo(marker.text).title || '').trim();
    marker.includeInPassage = false;
    if (markerTitle) return markerTitle;
  }
  const titleBlock = segmentBlocks.find(block =>
    block?.type === 'passage-title' || isStructuredPassageTitle(block)
  );
  if (!titleBlock) return '';
  titleBlock.includeInPassage = false;
  return String(titleBlock.passageTitle || titleBlock.text || '').trim();
}

export function splitPassageBlocks(blocks) {
  const expanded = expandPassageCandidates(blocks);
  if (!expanded.length) return [];

  const markers = expanded.map((block, index) => ({ block, index }))
    .filter(item => item.block?.type === 'passage-marker');
  let starts = markers.map(item => item.index);

  if (!starts.length) {
    const labelled = expanded.map((block, index) => ({ block, index }))
      .filter(item => item.block?.type === 'passage-title');
    const styled = expanded.map((block, index) => ({ block, index }))
      .filter(item => isStructuredPassageTitle(item.block));
    const selected = labelled.length >= 2 ? labelled : styled.length >= 2 ? styled : labelled.length ? labelled : styled.slice(0, 1);
    starts = selected.map(item => item.index);
  }

  if (!starts.length) {
    return [{ label: '', title: '', blocks: expanded }];
  }

  if (starts.length > 1) {
    const eligible = starts.filter((start, index) => {
      const end = starts[index + 1] ?? expanded.length;
      const body = expanded.slice(start + 1, end)
        .filter(block => block && block.includeInPassage !== false &&
          !['passage-marker', 'passage-title', 'source-header', 'source-metadata'].includes(block.type))
        .map(block => String(block.text || ''))
        .join(' ')
        .trim();
      return body.length >= 40;
    });
    if (eligible.length) starts = eligible;
  }

  const segments = [];
  for (let index = 0; index < starts.length; index += 1) {
    const start = starts[index];
    const end = starts[index + 1] ?? expanded.length;
    const segmentBlocks = expanded.slice(start, end);
    if (index === 0 && start > 0) {
      const sourcePrefix = expanded.slice(0, start).map(block => ({ ...block, includeInPassage: false }));
      segmentBlocks.unshift(...sourcePrefix);
    }
    const title = passageSegmentTitle(segmentBlocks);
    segments.push({
      label: title || (markers.length ? 'Passage ' + (index + 1) : ''),
      title,
      blocks: segmentBlocks
    });
  }
  return segments;
}

async function htmlToBlocks(file) {
  const source = await file.text();
  if (typeof DOMParser === 'undefined') throw new Error('HTML extraction requires a browser DOM parser.');
  const doc = new DOMParser().parseFromString(source, 'text/html');
  doc.querySelectorAll('script,style,noscript,svg,template,iframe,object').forEach(node => node.remove());
  const blocks = [];
  let sequence = 0;
  const push = (element, type) => {
    const text = cleanBlockText(element.innerText || element.textContent || '');
    if (!text) return;
    sequence += 1;
    blocks.push(makeBlock(text, type, 'B' + String(sequence).padStart(4, '0'), {
      source: 'html',
      confidence: type === 'heading' ? 0.99 : 0.96,
      metadata: { tag: element.tagName.toLowerCase() }
    }));
  };
  const walk = (root) => {
    for (const child of Array.from(root.children || [])) {
      const tag = child.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) push(child, 'heading');
      else if (tag === 'p' || tag === 'blockquote' || tag === 'pre') push(child, tag === 'blockquote' ? 'quote' : 'paragraph');
      else if (tag === 'ul' || tag === 'ol') {
        for (const item of child.querySelectorAll(':scope > li')) push(item, 'list-item');
      } else if (tag === 'table') {
        const rows = Array.from(child.querySelectorAll('tr')).map(row =>
          Array.from(row.querySelectorAll(':scope > th, :scope > td')).map(cell => cleanBlockText(cell.innerText || cell.textContent || '')).join('\t')
        ).filter(Boolean);
        if (rows.length) {
          sequence += 1;
          blocks.push(makeBlock(rows.join('\n'), 'table', 'B' + String(sequence).padStart(4, '0'), { source: 'html', confidence: 0.96 }));
        }
      } else {
        walk(child);
      }
    }
  };
  walk(doc.body);
  if (!blocks.length) {
    const fallback = cleanBlockText(doc.body.innerText || doc.body.textContent || '');
    if (fallback) blocks.push(makeBlock(fallback, 'paragraph', 'B0001', { source: 'html', confidence: 0.7 }));
  }
  return blocks;
}

async function extractOffice(file, type) {
  const { OfficeParser } = await import('officeparser/slim');
  const ast = await OfficeParser.parseOffice(file, {
    fileType: type,
    extractAttachments: false,
    ocr: false,
    ignoreComments: true,
    pdfParserConfig: { extractTextColor: false }
  });
  const blocks = officeBlocks(ast);
  let sourceContent = composePassageBlocks(blocks, { includeExcluded: true });
  try {
    const converted = await ast.to('md');
    const markdown = typeof converted === 'string' ? converted : converted?.value;
    if (typeof markdown === 'string' && markdown.trim()) sourceContent = markdown;
  } catch {
    // The structured block snapshot remains a safe fallback.
  }
  if (!sourceContent.trim()) throw new Error('No selectable text was found. This file may be scanned; use OCR before importing it.');
  return {
    text: sourceContent,
    blocks,
    detectedType: type,
    title: ast.metadata?.title || '',
    author: ast.metadata?.author || '',
    warnings: (ast.warnings || []).map(warning => warning?.message || String(warning))
  };
}

async function extractLegacyDoc(file) {
  const wordModule = await import('word-extractor');
  const WordExtractor = wordModule.default || wordModule.WordExtractor;
  if (typeof WordExtractor !== 'function') throw new Error('Browser-compatible DOC extraction dependencies could not be initialized.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const document = await new WordExtractor().extract(bytes);
  const text = document.getBody();
  if (!text || !text.trim()) throw new Error('No text was detected in this legacy DOC file.');
  const blocks = splitTextIntoBlocks(text, 'doc');
  return { text: String(text).replace(/\r\n?/g, '\n'), blocks, detectedType: 'doc' };
}

export async function extractPassageFile(file) {
  if (!file || !file.name) throw new Error('Choose a file first.');
  const ext = extension(file.name);
  if (file.size > 8 * 1024 * 1024) throw new Error(file.name + ' exceeds the 8 MB per-file limit.');
  let result;
  if (['txt', 'md', 'csv'].includes(ext)) {
    const source = await file.text();
    result = {
      text: source,
      blocks: splitTextIntoBlocks(source, ext),
      detectedType: ext
    };
  } else if (['html', 'htm'].includes(ext)) {
    const blocks = await htmlToBlocks(file);
    result = { text: composePassageBlocks(blocks, { includeExcluded: true }), blocks, detectedType: 'html' };
  } else if (['rtf', 'docx', 'pdf'].includes(ext)) {
    result = await extractOffice(file, ext);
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
    structuredBlocks: result.blocks || splitTextIntoBlocks(text, ext),
    suggestedTitle: result.title || file.name.replace(/\.[^.]+$/, ''),
    author: result.author || '',
    warnings: result.warnings || []
  };
}

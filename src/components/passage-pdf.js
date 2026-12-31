const A4_WIDTH = 2480;
const A4_HEIGHT = 3508;
const PAGE_MARGIN = 150;
const BODY_BOTTOM = 3260;

export function parseFormatterConfig(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function resolvePdfFormatterConfig(passage, profile) {
  const config = parseFormatterConfig(passage?.formatter_config);
  if ((!config.fontFamily || String(config.fontFamily).toLowerCase() === 'auto') && profile?.defaultFontFamily) config.fontFamily = profile.defaultFontFamily;
  return config;
}

function graphemeSegments(value) {
  const text = String(value ?? '');
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), item => item.segment);
  }
  return Array.from(text);
}

export function canvasFontFamily(language, choice) {
  const fonts = {
    'ibm-plex-mono': '"IBM Plex Mono", monospace',
    arial: 'Arial, sans-serif',
    'times-new-roman': '"Times New Roman", Times, serif',
    'courier-new': '"Courier New", monospace',
    'noto-sans-devanagari': '"Noto Sans Devanagari", Mangal, sans-serif',
    mangal: 'Mangal, "Noto Sans Devanagari", sans-serif',
    'kruti-dev-010': '"Kruti Dev 010", "Kruti Dev", sans-serif'
  };
  if (fonts[choice]) return fonts[choice];
  return /hindi|devanagari/i.test(String(language || ''))
    ? fonts['noto-sans-devanagari']
    : fonts['times-new-roman'];
}

export function wrapLine(ctx, source, maxWidth) {
  const text = String(source ?? '').replace(/\t/gu, '    ');
  const width = Math.max(1, Number(maxWidth) || 1);
  if (!text.trim()) return [{ text: '', blank: true }];

  const tokens = text.match(/\s+|\S+/gu) || [];
  const lines = [];
  let line = '';
  const pushLine = () => {
    lines.push({ text: line.trimEnd(), blank: false });
    line = '';
  };

  for (const token of tokens) {
    if (/^\s+$/u.test(token)) {
      if (!line) {
        line = token;
      } else if (ctx.measureText(line + token).width <= width) {
        line += token;
      } else {
        pushLine();
        line = token;
      }
      continue;
    }

    if (ctx.measureText(line + token).width <= width) {
      line += token;
      continue;
    }
    if (line.trim()) pushLine();
    else if (line) {
      lines.push({ text: line, blank: false });
      line = '';
    }

    let fragment = '';
    for (const character of graphemeSegments(token)) {
      if (fragment && ctx.measureText(fragment + character).width > width) {
        lines.push({ text: fragment, blank: false });
        fragment = character;
      } else {
        fragment += character;
      }
    }
    line = fragment;
  }

  if (line.trim()) lines.push({ text: line.trimEnd(), blank: false });
  return lines.length ? lines : [{ text: '', blank: true }];
}

export function resolvePdfBodyFontSize(config = {}) {
  const configuredPoints = Number(config.fontSize ?? 12);
  const points = Number.isFinite(configuredPoints) && configuredPoints > 0 ? configuredPoints : 12;
  // Passage Studio stores CSS pixels. Convert 96-DPI CSS pixels to 300-DPI canvas pixels.
  return Math.min(50, Math.max(46, points * (300 / 96)));
}

export function layoutPassageLines(ctx, content, maxWidth) {
  const sourceLines = String(content || '').replace(/\r\n?/gu, '\n').split('\n');
  const output = [];
  for (const line of sourceLines) {
    output.push(...wrapLine(ctx, line, maxWidth));
  }
  return output;
}

function roundedRect(ctx, x, y, width, height, radius, fill) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, width, height, radius);
  else ctx.rect(x, y, width, height);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawA4Page(passage, profile, config) {
  const canvas = document.createElement('canvas');
  canvas.width = A4_WIDTH;
  canvas.height = A4_HEIGHT;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Your browser could not prepare the A4 page.');

  const ctx = context;
  const language = passage.language || profile?.profile_language || profile?.exam_language || 'English';
  const family = canvasFontFamily(language, config.fontFamily);
  const examName = profile?.exam_name || profile?.name || 'TypingSkillZone Examination';
  const title = passage.title || ('Passage ' + passage.passage_number);
  const bodyWidth = A4_WIDTH - PAGE_MARGIN * 2;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, A4_WIDTH, A4_HEIGHT);
  ctx.fillStyle = '#101C35';
  ctx.fillRect(0, 0, A4_WIDTH, 28);

  roundedRect(ctx, PAGE_MARGIN, 92, bodyWidth, 176, 22, '#F4F7FC');
  roundedRect(ctx, PAGE_MARGIN + 28, 126, 106, 106, 20, '#101C35');
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 36px "IBM Plex Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TSZ', PAGE_MARGIN + 81, 179);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#17243B';
  ctx.font = '700 50px "IBM Plex Sans", Arial, sans-serif';
  ctx.fillText('TypingSkillZone', PAGE_MARGIN + 164, 164);
  ctx.fillStyle = '#66758B';
  ctx.font = '600 22px "IBM Plex Sans", Arial, sans-serif';
  ctx.fillText('GOVERNMENT EXAM TYPING PRACTICE', PAGE_MARGIN + 166, 207);

  ctx.fillStyle = '#66758B';
  ctx.font = '700 24px "IBM Plex Sans", Arial, sans-serif';
  ctx.fillText(String(examName + ' · ' + language).toUpperCase(), PAGE_MARGIN, 346);

  let titleSize = 62;
  let titleLines = [];
  while (titleSize >= 30) {
    ctx.font = '700 ' + titleSize + 'px "IBM Plex Sans Condensed", "IBM Plex Sans", Arial, sans-serif';
    titleLines = wrapLine(ctx, title, bodyWidth).filter(line => !line.blank);
    if (titleLines.length <= 3) break;
    titleSize -= 2;
  }
  if (titleLines.length > 3) {
    throw new Error('The passage title is too long to fit the A4 header. Shorten the title and try again.');
  }

  ctx.fillStyle = '#17243B';
  ctx.font = '700 ' + titleSize + 'px "IBM Plex Sans Condensed", "IBM Plex Sans", Arial, sans-serif';
  let titleY = 444;
  for (const line of titleLines) {
    ctx.fillText(line.text, PAGE_MARGIN, titleY);
    titleY += titleSize * 1.18;
  }

  const metadataY = Math.max(586, titleY + 32);
  ctx.fillStyle = '#66758B';
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.fillText(
    'PASSAGE ' + String(passage.passage_number || 0).padStart(2, '0') +
    '     ·     PASSAGE ID ' + String(passage.id) +
    '     ·     ' + String(passage.format || 'continuous').toUpperCase(),
    PAGE_MARGIN,
    metadataY
  );
  ctx.strokeStyle = '#E3E9F2';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(PAGE_MARGIN, metadataY + 42);
  ctx.lineTo(A4_WIDTH - PAGE_MARGIN, metadataY + 42);
  ctx.stroke();

  const bodyTop = metadataY + 105;
  const bodyHeight = BODY_BOTTOM - bodyTop;
  const maxBodyWidth = bodyWidth - 12;
  let fontSize = resolvePdfBodyFontSize(config);
  let lines = [];
  let lineHeight = 0;
  let usedHeight = Number.POSITIVE_INFINITY;

  while (fontSize >= 46) {
    ctx.font = fontSize + 'px ' + family;
    lines = layoutPassageLines(ctx, passage.content, maxBodyWidth);
    lineHeight = fontSize * 1.34;
    usedHeight = lines.reduce((height, line) => height + (line.blank ? lineHeight * 0.48 : lineHeight), 0);
    if (usedHeight <= bodyHeight) break;
    fontSize -= 1;
  }
  if (usedHeight > bodyHeight) {
    throw new Error('This passage exceeds the readable one-page A4 limit. Reduce its length or adjust the passage formatting before exporting.');
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(PAGE_MARGIN, bodyTop - 6, bodyWidth, bodyHeight + 12);
  ctx.clip();
  ctx.fillStyle = '#24374F';
  ctx.font = fontSize + 'px ' + family;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let y = bodyTop + fontSize;
  for (const line of lines) {
    if (line.blank) {
      y += lineHeight * 0.52;
      continue;
    }
    ctx.fillText(line.text, PAGE_MARGIN + 6, y, maxBodyWidth);
    y += lineHeight;
  }
  ctx.restore();

  const words = (String(passage.content || '').match(/\S+/gu) || []).length;
  const characters = Array.from(String(passage.content || '')).length;
  ctx.strokeStyle = '#E3E9F2';
  ctx.beginPath();
  ctx.moveTo(PAGE_MARGIN, 3340);
  ctx.lineTo(A4_WIDTH - PAGE_MARGIN, 3340);
  ctx.stroke();
  ctx.fillStyle = '#66758B';
  ctx.font = '600 22px "IBM Plex Sans", Arial, sans-serif';
  ctx.fillText('Word Count: ' + words + '    ·    Character Length: ' + characters, PAGE_MARGIN, 3394);
  ctx.textAlign = 'right';
  ctx.fillText('TypingSkillZone · A4 · 1 page', A4_WIDTH - PAGE_MARGIN, 3394);
  ctx.textAlign = 'left';

  return canvas;
}

export function assembleSinglePagePdf(jpegBytes) {
  const encoder = new TextEncoder();
  const chunks = [];
  let byteLength = 0;
  const offsets = [0];
  const appendText = value => {
    const bytes = encoder.encode(value);
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const appendBytes = bytes => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };

  appendText('%PDF-1.4\n%TSZ\n');
  offsets[1] = byteLength;
  appendText('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offsets[2] = byteLength;
  appendText('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  offsets[3] = byteLength;
  appendText('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n');
  offsets[4] = byteLength;
  appendText('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + A4_WIDTH + ' /Height ' + A4_HEIGHT + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpegBytes.length + ' >>\nstream\n');
  appendBytes(jpegBytes);
  appendText('\nendstream\nendobj\n');
  const pageContent = 'q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';
  const pageBytes = encoder.encode(pageContent);
  offsets[5] = byteLength;
  appendText('5 0 obj\n<< /Length ' + pageBytes.length + ' >>\nstream\n');
  appendBytes(pageBytes);
  appendText('endstream\nendobj\n');

  const xrefOffset = byteLength;
  appendText('xref\n0 6\n0000000000 65535 f \n');
  for (let index = 1; index <= 5; index += 1) {
    appendText(String(offsets[index]).padStart(10, '0') + ' 00000 n \n');
  }
  appendText('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xrefOffset + '\n%%EOF');

  const output = new Uint8Array(byteLength);
  let position = 0;
  for (const chunk of chunks) {
    output.set(chunk, position);
    position += chunk.length;
  }
  return output;
}

function safeFilename(value) {
  const normalized = String(value || 'passage')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/gu, '')
    .replace(/[^a-z0-9-_]+/giu, '-')
    .replace(/^-+|-+$/gu, '')
    .slice(0, 70);
  return normalized || 'passage';
}

export async function downloadPassageA4Pdf(passage, profile) {
  if (!passage || !passage.content) throw new Error('This passage has no printable content.');
  const config = resolvePdfFormatterConfig(passage, profile);
  if (document.fonts?.ready) await document.fonts.ready;
  const canvas = drawA4Page(passage, profile, config);
  let jpeg;
  try {
    const jpegBlob = await new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The browser could not encode the A4 page.')), 'image/jpeg', 0.92);
    });
    jpeg = new Uint8Array(await jpegBlob.arrayBuffer());
  } finally {
    // Release the 2480 × 3508 backing store before constructing the PDF blob.
    canvas.width = 0;
    canvas.height = 0;
  }
  const pdfBytes = assembleSinglePagePdf(jpeg);
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeFilename(
    (profile?.exam_name || 'TypingSkillZone') + '-Passage-' + passage.passage_number + '-' + passage.title
  ) + '.pdf';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

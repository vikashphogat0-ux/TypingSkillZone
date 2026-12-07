function splitSourceParagraphs(source) {
  const normalized = String(source ?? '').replace(/\r\n?/gu, '\n').trim();
  if (!normalized) return [];
  return normalized
    .split(/\n[ \t]*\n+/u)
    .map(paragraph => paragraph
      .replace(/[ \t]*\n[ \t]*/gu, ' ')
      .replace(/[ \t]{2,}/gu, ' ')
      .trim())
    .filter(Boolean);
}

export function formatPassageText(source, format = 'continuous', config = {}) {
  const normalized = String(source ?? '').replace(/\r\n?/gu, '\n').trim();
  if (!normalized) return '';
  if (format === 'continuous') return normalized.replace(/[ \t\n]+/gu, ' ').trim();

  const paragraphs = splitSourceParagraphs(normalized);
  const separator = config.paragraphSeparator === 'single' ? '\n' : '\n\n';

  if (format === 'normal') return paragraphs.join('\n');
  if (format === 'paragraph') return paragraphs.join(separator);
  if (format === 'tabbed') return paragraphs.map(paragraph => '\t' + paragraph).join(separator);

  return normalized;
}

export { splitSourceParagraphs };

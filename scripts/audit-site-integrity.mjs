import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const RESOURCE_ATTRIBUTES = [
  { tag: 'script', attribute: 'src' },
  { tag: 'link', attribute: 'href' },
  { tag: 'img', attribute: 'src' },
  { tag: 'source', attribute: 'src' },
  { tag: 'video', attribute: 'poster' }
];
const RESOURCE_EXTENSIONS = new Set([
  '.html', '.js', '.mjs', '.css', '.json', '.webmanifest',
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico',
  '.woff', '.woff2', '.ttf', '.otf', '.pdf'
]);

function isExternalOrDynamic(value) {
  return !value || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value)
    || /[{}<>]/.test(value);
}

function resolveLocalPath(value) {
  if (isExternalOrDynamic(value)) return null;
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(value, 'https://typingskillzone.local').pathname);
  } catch {
    return null;
  }
  if (!pathname || pathname === '/') pathname = '/index.html';
  const relative = pathname.replace(/^\/+/, '');
  const resolved = path.resolve(root, relative);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) return null;
  return resolved;
}

function readAttributes(tag) {
  const attributes = {};
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/gs)) {
    attributes[match[1].toLowerCase()] = match[3].trim();
  }
  return attributes;
}

export function auditSite(directory = root) {
  const pages = fs.readdirSync(directory)
    .filter(name => name.toLowerCase().endsWith('.html'))
    .sort();
  const report = [];

  for (const page of pages) {
    const source = fs.readFileSync(path.join(directory, page), 'utf8');
    const missingResources = [];
    const ids = new Map();
    const duplicateIds = [];
    const resourceCounts = { scripts: 0, stylesheets: 0, images: 0, links: 0 };
    const title = source.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim() || '';
    const malformedMetaDescriptions = [...source.matchAll(/<meta\b(?=[^>]*\bname=["']description["'])[^>]*>/gi)]
      .filter(match => !/\bcontent\s*=\s*(["'])[^"']*\1/i.test(match[0]))
      .map(match => match[0]);

    for (const match of source.matchAll(/<([a-z][\w-]*)\b[^>]*>/gi)) {
      const tagName = match[1].toLowerCase();
      const attributes = readAttributes(match[0]);

      if (attributes.id) {
        const count = (ids.get(attributes.id) || 0) + 1;
        ids.set(attributes.id, count);
        if (count === 2) duplicateIds.push(attributes.id);
      }

      if (tagName === 'script' && attributes.src) resourceCounts.scripts += 1;
      if (tagName === 'link' && attributes.href && /stylesheet/i.test(attributes.rel || '')) resourceCounts.stylesheets += 1;
      if (tagName === 'img' && attributes.src) resourceCounts.images += 1;
      if (tagName === 'a' && attributes.href) resourceCounts.links += 1;

      for (const descriptor of RESOURCE_ATTRIBUTES) {
        if (descriptor.tag !== tagName) continue;
        const value = attributes[descriptor.attribute];
        if (!value) continue;
        const resolved = resolveLocalPath(value);
        if (!resolved) continue;
        const extension = path.extname(resolved).toLowerCase();
        if (!RESOURCE_EXTENSIONS.has(extension)) continue;
        if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
          missingResources.push({ tag: tagName, attribute: descriptor.attribute, value });
        }
      }

      if (tagName === 'a' && attributes.href) {
        const resolved = resolveLocalPath(attributes.href);
        if (resolved && path.extname(resolved).toLowerCase() === '.html'
          && (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile())) {
          missingResources.push({ tag: tagName, attribute: 'href', value: attributes.href });
        }
      }
    }

    report.push({
      page,
      title,
      malformedMetaDescriptions,
      ...resourceCounts,
      duplicateIds,
      missingResources,
      inlineEventHandlers: (source.match(/\son[a-z]+\s*=/gi) || []).length
    });
  }

  return {
    pageCount: report.length,
    totals: report.reduce((totals, page) => {
      for (const key of ['scripts', 'stylesheets', 'images', 'links', 'inlineEventHandlers']) {
        totals[key] += page[key];
      }
      totals.duplicateIds += page.duplicateIds.length;
      totals.missingResources += page.missingResources.length;
      return totals;
    }, { scripts: 0, stylesheets: 0, images: 0, links: 0, inlineEventHandlers: 0, duplicateIds: 0, missingResources: 0 }),
    pages: report
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const report = auditSite();
  console.log(JSON.stringify(report, null, 2));
  if (report.totals.missingResources > 0) process.exitCode = 1;
}

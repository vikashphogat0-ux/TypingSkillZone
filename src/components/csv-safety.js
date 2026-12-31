export function escapeCsvCell(value) {
  const raw = String(value ?? '');
  // Quoting alone does not stop spreadsheet applications evaluating formulas.
  const safe = /^[\s\u0000-\u001f]*[=+\-@|]|^[\t\r]/u.test(raw) ? "'" + raw : raw;
  return '"' + safe.replace(/"/g, '""') + '"';
}

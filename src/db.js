// Cloudflare D1 binding adapter.
// Schema creation and seeding are migration/deployment tasks, never request middleware.
export function createDb(d1Database) {
  if (!d1Database || typeof d1Database.prepare !== 'function') {
    throw new Error('Cloudflare D1 binding DB is not configured.');
  }
  return d1Database;
}

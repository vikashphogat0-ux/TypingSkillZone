import { readdir, mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const outdir = resolve('src/components/passage-parser');
await mkdir(outdir, { recursive: true });

for (const entry of await readdir(outdir, { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith('.js')) {
    await rm(resolve(outdir, entry.name), { force: true });
  }
}

await build({
  entryPoints: [resolve('src/components/passage-extractors.js')],
  bundle: true,
  format: 'esm',
  splitting: true,
  platform: 'browser',
  target: ['es2022'],
  minify: true,
  entryNames: 'passage-extractors',
  chunkNames: 'chunk-[hash]',
  outdir,
  alias: {
    buffer: 'buffer/',
    stream: 'stream-browserify',
    path: 'path-browserify',
    events: 'events',
    fs: resolve('src/components/shims/empty-fs.cjs'),
    yauzl: resolve('src/components/shims/empty-yauzl.cjs'),
    zlib: resolve('src/components/shims/empty-zlib.cjs')
  },
  logLevel: 'info'
});

console.log('Passage Studio browser parser bundle is ready.');

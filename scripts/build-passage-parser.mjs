import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const parent = resolve('src/components');
const outdir = resolve(parent, 'passage-parser');
const buildDir = resolve(parent, `.passage-parser-build-${process.pid}`);
const backupDir = resolve(parent, `.passage-parser-backup-${process.pid}`);

await mkdir(parent, { recursive: true });
await rm(buildDir, { recursive: true, force: true });
await rm(backupDir, { recursive: true, force: true });
await mkdir(buildDir, { recursive: true });

try {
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
    outdir: buildDir,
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

  await stat(resolve(buildDir, 'passage-extractors.js'));

  let movedOldOutput = false;
  try {
    await rename(outdir, backupDir);
    movedOldOutput = true;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  try {
    await rename(buildDir, outdir);
  } catch (error) {
    if (movedOldOutput) await rename(backupDir, outdir);
    throw error;
  }

  await rm(backupDir, { recursive: true, force: true });
  console.log('Passage Studio browser parser bundle is ready.');
} catch (error) {
  await rm(buildDir, { recursive: true, force: true });
  throw error;
}

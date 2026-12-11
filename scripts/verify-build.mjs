#!/usr/bin/env node
/**
 * Validates the production build for static/GitHub Pages hosting and offline
 * PWA support. Run after `npm run build` with: npm run verify-build
 *
 * Checks:
 *   - dist/index.html exists and references relative assets (./assets/...)
 *   - all nine generation chunks are emitted
 *   - dist/sw.js and dist/manifest.webmanifest exist
 *   - the service worker precache manifest includes every generation chunk
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(SCRIPT_DIR, '..', 'dist');
const ASSETS_DIR = path.join(DIST_DIR, 'assets');
const GENERATIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const failures = [];

function fail(message) {
  failures.push(message);
}

async function fileSize(filePath) {
  try {
    return (await stat(filePath)).size;
  } catch {
    return null;
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function main() {
  let index;
  try {
    index = await readFile(path.join(DIST_DIR, 'index.html'), 'utf8');
  } catch {
    fail('dist/index.html is missing; run `npm run build` first.');
    return;
  }

  if (!/(?:src|href)="\.\/assets\//.test(index)) {
    fail('dist/index.html does not reference assets with a relative ./assets/ URL.');
  }
  if (/(?:src|href)="\/(?!\/)/.test(index)) {
    fail('dist/index.html contains root-absolute asset URLs; base "./" is broken.');
  }

  let assetFiles;
  try {
    assetFiles = await readdir(ASSETS_DIR);
  } catch {
    fail('dist/assets/ is missing.');
    assetFiles = [];
  }

  const generationChunks = new Map();
  for (const file of assetFiles) {
    const match = /^gen([1-9])-[^/]+\.js$/.exec(file);
    if (match) {
      generationChunks.set(Number(match[1]), file);
    }
  }

  for (const generation of GENERATIONS) {
    if (!generationChunks.has(generation)) {
      fail(`Generation ${generation} chunk is missing from dist/assets/.`);
    }
  }

  const swPath = path.join(DIST_DIR, 'sw.js');
  let serviceWorker = null;
  try {
    serviceWorker = await readFile(swPath, 'utf8');
  } catch {
    fail('dist/sw.js is missing.');
  }

  const manifestPath = path.join(DIST_DIR, 'manifest.webmanifest');
  const manifestSize = await fileSize(manifestPath);
  if (manifestSize === null) {
    fail('dist/manifest.webmanifest is missing.');
  }

  if (serviceWorker !== null) {
    for (const [generation, file] of generationChunks) {
      if (!serviceWorker.includes(file)) {
        fail(`The service worker precache does not include gen${generation} (${file}).`);
      }
    }
  }

  if (failures.length > 0) {
    for (const failure of failures) {
      console.error(`FAILED: ${failure}`);
    }
    process.exitCode = 1;
    return;
  }

  let assetBytes = 0;
  for (const file of assetFiles) {
    assetBytes += (await fileSize(path.join(ASSETS_DIR, file))) ?? 0;
  }

  const indexSize = (await fileSize(path.join(DIST_DIR, 'index.html'))) ?? 0;
  const swSize = (await fileSize(swPath)) ?? 0;

  console.log('OK: relative asset URLs, 9 generation chunks, sw.js and manifest.webmanifest.');
  console.log(
    `Sizes: index ${formatBytes(indexSize)} · assets ${formatBytes(assetBytes)} · sw.js ${formatBytes(swSize)} · manifest ${formatBytes(manifestSize ?? 0)}`,
  );
  for (const generation of GENERATIONS) {
    const file = generationChunks.get(generation);
    if (file) {
      const size = (await fileSize(path.join(ASSETS_DIR, file))) ?? 0;
      console.log(`  gen${generation}: ${file} (${formatBytes(size)})`);
    }
  }
}

main().catch((error) => {
  console.error(`FAILED: ${error?.message ?? error}`);
  process.exitCode = 1;
});

#!/usr/bin/env node
/**
 * Validates the generated static dataset in src/data/.
 * Run with: npm run verify-data
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(SCRIPT_DIR, '..', 'src', 'data');
const EXPECTED_TOTAL = 1025;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const DATA_URI_PREFIX = 'data:image/png;base64,';

const GENERATIONS = [
  { gen: 1, startId: 1, endId: 151 },
  { gen: 2, startId: 152, endId: 251 },
  { gen: 3, startId: 252, endId: 386 },
  { gen: 4, startId: 387, endId: 493 },
  { gen: 5, startId: 494, endId: 649 },
  { gen: 6, startId: 650, endId: 721 },
  { gen: 7, startId: 722, endId: 809 },
  { gen: 8, startId: 810, endId: 905 },
  { gen: 9, startId: 906, endId: 1025 },
];

function fail(message) {
  throw new Error(message);
}

async function readJson(name) {
  return JSON.parse(await readFile(path.join(DATA_DIR, name), 'utf8'));
}

function assertSprite(id, sprite) {
  if (typeof sprite !== 'string' || !sprite.startsWith(DATA_URI_PREFIX)) {
    fail(`#${id}: sprite is not a "data:image/png;base64," URI`);
  }
  const bytes = Buffer.from(sprite.slice(DATA_URI_PREFIX.length), 'base64');
  if (!bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    fail(`#${id}: sprite payload is not a PNG`);
  }
  if (bytes.length <= PNG_SIGNATURE.length) {
    fail(`#${id}: sprite payload is empty`);
  }
}

async function main() {
  const names = await readJson('names.json');

  if (!Array.isArray(names) || names.length !== EXPECTED_TOTAL) {
    fail(`names.json must contain ${EXPECTED_TOTAL} entries, got ${names?.length}`);
  }

  const seen = new Set();
  let previousId = 0;
  for (const entry of names) {
    if (!Number.isInteger(entry.id) || entry.id < 1 || entry.id > EXPECTED_TOTAL) {
      fail(`names.json has an out-of-range id: ${JSON.stringify(entry.id)}`);
    }
    if (seen.has(entry.id)) {
      fail(`names.json has a duplicate id: #${entry.id}`);
    }
    if (entry.id <= previousId) {
      fail(`names.json is not strictly sorted by id near #${entry.id}`);
    }
    if (typeof entry.name !== 'string' || entry.name.length === 0) {
      fail(`#${entry.id}: missing name`);
    }
    if (!Number.isInteger(entry.generation) || entry.generation < 1 || entry.generation > 9) {
      fail(`#${entry.id}: invalid generation`);
    }
    seen.add(entry.id);
    previousId = entry.id;
  }

  const nameById = new Map(names.map((entry) => [entry.id, entry.name]));

  for (const { gen, startId, endId } of GENERATIONS) {
    const chunk = await readJson(`gen${gen}.json`);
    const expected = endId - startId + 1;

    if (!Array.isArray(chunk) || chunk.length !== expected) {
      fail(`gen${gen}.json must contain ${expected} entries, got ${chunk?.length}`);
    }

    let expectedId = startId;
    for (const entry of chunk) {
      if (entry.id !== expectedId) {
        fail(`gen${gen}.json expected #${expectedId} in order, got #${entry.id}`);
      }
      if (entry.generation !== gen) {
        fail(`#${entry.id}: generation is ${entry.generation}, expected ${gen}`);
      }
      if (entry.name !== nameById.get(entry.id)) {
        fail(`#${entry.id}: name mismatch between gens and names.json`);
      }
      assertSprite(entry.id, entry.sprite);
      expectedId += 1;
    }
  }

  console.log(`OK: ${names.length} names, 9 generation chunks, all sprites are PNG data URIs.`);
}

main().catch((error) => {
  console.error(`FAILED: ${error?.message ?? error}`);
  process.exitCode = 1;
});

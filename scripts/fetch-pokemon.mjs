#!/usr/bin/env node
/**
 * Generates the static Pokédex dataset:
 *   - src/data/names.json  (PokemonName[], minified, sorted by id)
 *   - src/data/gen1.json .. gen9.json (Pokemon[], minified, sorted by id)
 *
 * A --limit below 1025 writes a partial dataset under
 * `.opencode/scratch/pokemon-fetch/partial/` instead, so the committed full
 * dataset in src/data is never truncated by accident.
 *
 * Sources:
 *   - https://pokeapi.co/api/v2/pokemon-species/{id}        (English name)
 *   - https://raw.githubusercontent.com/PokeAPI/sprites/... (front sprite)
 *
 * Species JSON and sprite PNGs are cached under
 * `.opencode/scratch/pokemon-fetch/` so reruns are fast. The cache is the only
 * temporary location used by this script.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..');
const DATA_DIR = path.join(ROOT_DIR, 'src', 'data');
const SCRATCH_DIR = path.join(ROOT_DIR, '.opencode', 'scratch', 'pokemon-fetch');
const SPECIES_DIR = path.join(SCRATCH_DIR, 'species');
const SPRITES_DIR = path.join(SCRATCH_DIR, 'sprites');

const MAX_LIMIT = 1025;
const API_CONCURRENCY_CAP = 16;
const RETRIES = 3;
const TIMEOUT_MS = 20_000;
const PROGRESS_EVERY = 50;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const GENERATIONS = [
  { gen: 1, startId: 1, endId: 151, count: 151 },
  { gen: 2, startId: 152, endId: 251, count: 100 },
  { gen: 3, startId: 252, endId: 386, count: 135 },
  { gen: 4, startId: 387, endId: 493, count: 107 },
  { gen: 5, startId: 494, endId: 649, count: 156 },
  { gen: 6, startId: 650, endId: 721, count: 72 },
  { gen: 7, startId: 722, endId: 809, count: 88 },
  { gen: 8, startId: 810, endId: 905, count: 96 },
  { gen: 9, startId: 906, endId: 1025, count: 120 },
];

function usage() {
  return `Usage: node scripts/fetch-pokemon.mjs [options]

Fetch Pokémon names and embedded sprites and write src/data/*.json.

Options:
  --limit <n>         Number of national-dex ids to fetch (1..1025, default 1025)
  --concurrency <n>   Parallel API requests (1..${API_CONCURRENCY_CAP}, default 8)
  --force             Ignore the local cache and refetch everything
  --help, -h          Show this help and exit

Only --limit 1025 writes src/data/*.json. Lower limits write a partial dataset
to .opencode/scratch/pokemon-fetch/partial/ so the committed full dataset is
never overwritten. Cached data lives in .opencode/scratch/pokemon-fetch/.
`;
}

function positiveInt(value, flag) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`${flag} expects a positive integer, got: ${value}`);
  }
  return parsed;
}

function parseArgs(argv) {
  const options = { limit: MAX_LIMIT, concurrency: 8, force: false, help: false };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg === '--limit') {
      options.limit = positiveInt(argv[++i], '--limit');
    } else if (arg === '--concurrency') {
      options.concurrency = positiveInt(argv[++i], '--concurrency');
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (options.limit > MAX_LIMIT) {
    throw new Error(`--limit must be <= ${MAX_LIMIT}, got: ${options.limit}`);
  }
  if (options.concurrency > API_CONCURRENCY_CAP) {
    console.warn(
      `--concurrency ${options.concurrency} exceeds the ${API_CONCURRENCY_CAP} cap; using ${API_CONCURRENCY_CAP}.`,
    );
    options.concurrency = API_CONCURRENCY_CAP;
  }

  return options;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isPng(buffer) {
  return (
    buffer.length > PNG_SIGNATURE.length &&
    buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)
  );
}

/**
 * Fetches a URL with a 20s timeout and up to 3 attempts using exponential
 * backoff. 4xx responses other than 429 are treated as non-retryable.
 */
async function fetchWithRetry(url) {
  let lastError;

  for (let attempt = 1; attempt <= RETRIES; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { 'user-agent': 'pokedex-speed-trainer/1.0' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });

      if (!response.ok) {
        const error = new Error(`HTTP ${response.status} for ${url}`);
        error.retryable = response.status === 429 || response.status >= 500;
        throw error;
      }

      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      lastError = error;
      const retryable = error.retryable !== false;

      if (!retryable || attempt === RETRIES) {
        break;
      }

      const delay = 250 * 2 ** (attempt - 1);
      console.warn(
        `  retry ${attempt}/${RETRIES - 1} for ${url} in ${delay}ms (${error.message})`,
      );
      await sleep(delay);
    }
  }

  throw lastError;
}

function titleCase(rawName) {
  return rawName
    .split('-')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
    .join(' ');
}

function englishName(species, id) {
  const english = species?.names?.find((entry) => entry.language?.name === 'en');
  const name = english?.name ?? (species?.name ? titleCase(species.name) : undefined);

  if (!name) {
    throw new Error(`Could not resolve an English name for #${id}`);
  }

  return name;
}

async function fetchSpecies(id) {
  const cachePath = path.join(SPECIES_DIR, `${id}.json`);

  if (!options.force && existsSync(cachePath)) {
    return JSON.parse(await readFile(cachePath, 'utf8'));
  }

  const url = `https://pokeapi.co/api/v2/pokemon-species/${id}`;
  const buffer = await fetchWithRetry(url);
  const text = buffer.toString('utf8');
  const species = JSON.parse(text);

  await writeFile(cachePath, text);
  return species;
}

async function defaultSpriteUrl(species, id) {
  const variety = species?.varieties?.find((entry) => entry.is_default) ?? species?.varieties?.[0];
  const pokemonUrl = variety?.pokemon?.url;

  if (!pokemonUrl) {
    return undefined;
  }

  const buffer = await fetchWithRetry(pokemonUrl);
  const pokemon = JSON.parse(buffer.toString('utf8'));
  const frontDefault = pokemon?.sprites?.front_default;

  if (!frontDefault) {
    throw new Error(`Default variety for #${id} has no front_default sprite (${pokemonUrl})`);
  }

  return frontDefault;
}

async function fetchSprite(id, species) {
  const cachePath = path.join(SPRITES_DIR, `${id}.png`);

  if (!options.force && existsSync(cachePath)) {
    const cached = await readFile(cachePath);
    if (isPng(cached)) {
      return cached;
    }
    console.warn(`  cached sprite for #${id} is not a PNG; refetching.`);
  }

  const rawUrl = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;

  try {
    const buffer = await fetchWithRetry(rawUrl);
    if (!isPng(buffer)) {
      throw new Error(`Invalid PNG body (${buffer.length} bytes) from ${rawUrl}`);
    }
    await writeFile(cachePath, buffer);
    return buffer;
  } catch (rawError) {
    const fallbackUrl = await defaultSpriteUrl(species, id);
    const buffer = await fetchWithRetry(fallbackUrl);
    if (!isPng(buffer)) {
      throw new Error(`Invalid PNG body (${buffer.length} bytes) from ${fallbackUrl}`);
    }
    console.warn(`  using default-variety sprite for #${id} (${fallbackUrl}); raw URL failed.`);
    await writeFile(cachePath, buffer);
    return buffer;
  }
}

function generationForId(id) {
  const generation = GENERATIONS.find(({ startId, endId }) => id >= startId && id <= endId);
  if (!generation) {
    throw new Error(`No generation defined for id #${id}`);
  }
  return generation.gen;
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;
  let completed = 0;
  let failure;

  async function run() {
    while (!failure) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) {
        return;
      }

      try {
        results[index] = await worker(items[index], index);
      } catch (error) {
        failure = error;
        return;
      }

      completed += 1;
      if (completed % PROGRESS_EVERY === 0 || completed === items.length) {
        console.log(`  progress: ${completed}/${items.length} Pokémon processed`);
      }
    }
  }

  const workers = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workers }, run));

  if (failure) {
    throw failure;
  }

  return results;
}

let options = {};

async function main() {
  const startedAt = Date.now();
  options = parseArgs(process.argv.slice(2));

  if (options.help) {
    process.stdout.write(usage());
    return;
  }

  const partial = options.limit < MAX_LIMIT;
  const outputDir = partial
    ? path.join(SCRATCH_DIR, 'partial')
    : DATA_DIR;

  await Promise.all([
    mkdir(SPECIES_DIR, { recursive: true }),
    mkdir(SPRITES_DIR, { recursive: true }),
    mkdir(outputDir, { recursive: true }),
  ]);

  if (partial) {
    console.warn(
      `WARNING: --limit ${options.limit} is below ${MAX_LIMIT}; writing partial data to ` +
        `${path.relative(ROOT_DIR, outputDir)}/ instead of src/data/. ` +
        `Use --limit ${MAX_LIMIT} to regenerate the committed dataset.`,
    );
  }

  const ids = Array.from({ length: options.limit }, (_, index) => index + 1);
  console.log(
    `Fetching ${ids.length} Pokémon (#0001-#${String(options.limit).padStart(4, '0')}) ` +
      `with concurrency ${options.concurrency}${options.force ? ' (force, ignoring cache)' : ''}...`,
  );

  const records = await mapWithConcurrency(ids, options.concurrency, async (id) => {
    const species = await fetchSpecies(id);
    const name = englishName(species, id);
    const sprite = await fetchSprite(id, species);

    return {
      id,
      name,
      generation: generationForId(id),
      sprite: `data:image/png;base64,${sprite.toString('base64')}`,
    };
  });

  records.sort((a, b) => a.id - b.id);

  const names = records.map(({ id, name, generation }) => ({ id, name, generation }));

  const writtenFiles = [];
  const namesJson = JSON.stringify(names);
  const namesPath = path.join(outputDir, 'names.json');
  await writeFile(namesPath, namesJson);
  writtenFiles.push(namesPath);

  const summary = [];

  for (const generation of GENERATIONS) {
    const chunk = records.filter((entry) => entry.generation === generation.gen);
    const expected = ids.filter((id) => generationForId(id) === generation.gen).length;

    if (chunk.length !== expected) {
      throw new Error(
        `Generation ${generation.gen} has ${chunk.length} entries, expected ${expected}.`,
      );
    }

    const filePath = path.join(outputDir, `gen${generation.gen}.json`);
    await writeFile(filePath, JSON.stringify(chunk));
    writtenFiles.push(filePath);
    summary.push({ gen: generation.gen, count: chunk.length });
  }

  let totalBytes = 0;
  for (const filePath of writtenFiles) {
    totalBytes += (await readFile(filePath)).byteLength;
  }

  console.log('');
  console.log(
    `Done: ${records.length} Pokémon written to ${path.relative(ROOT_DIR, outputDir)}/ in ` +
      `${((Date.now() - startedAt) / 1000).toFixed(1)}s`,
  );
  console.log(`  names.json: ${records.length} entries`);
  for (const { gen, count } of summary) {
    console.log(`  gen${gen}.json: ${count} entries`);
  }
  console.log(`  total output size: ${(totalBytes / 1024).toFixed(1)} KiB (${totalBytes} bytes)`);
}

main().catch((error) => {
  console.error(`\nFAILED: ${error?.message ?? error}`);
  if (error?.stack) {
    console.error(error.stack);
  }
  process.exitCode = 1;
});

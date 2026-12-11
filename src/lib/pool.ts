import { GENERATIONS } from '../data/generations';
import {
  MAX_DEX_ID,
  type PokemonName,
  type PokemonProgress,
} from '../types';
import { masteryStatus } from './stats';

export interface PoolSelection {
  generations?: number[];
  ranges?: Array<{ from: number; to: number }>;
}

function sortedCopy(names: PokemonName[]): PokemonName[] {
  return [...names].sort((a, b) => a.id - b.id);
}

/**
 * Builds the training pool as the union of generation ranges and custom
 * ranges, clipped to 1..1025, deduplicated and sorted by id. An empty
 * selection returns every provided name.
 */
export function buildPool(
  names: PokemonName[],
  selection: PoolSelection = {},
): PokemonName[] {
  const generations = selection.generations ?? [];
  const ranges = selection.ranges ?? [];

  if (generations.length === 0 && ranges.length === 0) {
    return sortedCopy(names);
  }

  const ids = new Set<number>();
  const generationById = new Map(GENERATIONS.map((entry) => [entry.gen, entry]));

  for (const generationId of generations) {
    const generation = generationById.get(generationId);
    if (!generation) continue;
    for (let id = generation.startId; id <= generation.endId; id += 1) {
      ids.add(id);
    }
  }

  for (const range of ranges) {
    if (
      !range ||
      !Number.isFinite(range.from) ||
      !Number.isFinite(range.to)
    ) {
      continue;
    }

    const from = Math.max(
      1,
      Math.ceil(Math.min(range.from, range.to)),
    );
    const to = Math.min(
      MAX_DEX_ID,
      Math.floor(Math.max(range.from, range.to)),
    );

    for (let id = from; id <= to; id += 1) {
      ids.add(id);
    }
  }

  return sortedCopy(names.filter((pokemon) => ids.has(pokemon.id)));
}

/**
 * A Pokémon is "weak" when it has been seen and shows at least one weakness:
 * an error rate of 20% or more, any slow attempt, or recurring confusions
 * (a confusion count of 2 or more). Unpracticed and mastered entries are never
 * weak.
 */
export function isWeak(progress: PokemonProgress | undefined): boolean {
  if (!progress || !(progress.seen > 0)) {
    return false;
  }
  if (masteryStatus(progress) === 'mastered') {
    return false;
  }

  const errorRate = progress.incorrect / progress.seen;
  if (errorRate >= 0.2) {
    return true;
  }
  if (progress.slow > 0) {
    return true;
  }
  return Object.values(progress.confusions ?? {}).some((count) => count >= 2);
}

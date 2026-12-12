import { POKEMON_NAMES } from '../data';
import type {
  Direction,
  GameMode,
  PokemonName,
  PokemonProgress,
  SpriteVisibility,
} from '../types';
import { formatDexId } from './display';
import { buildPool, isWeak } from './pool';

/** Everything needed to start one training session. */
export interface SessionConfig {
  mode: GameMode;
  generations: number[];
  spriteVisibility: SpriteVisibility;
}

/** Default setup: bidirectional mode over Generation 1. */
export const DEFAULT_SESSION_CONFIG: SessionConfig = {
  mode: 'bidirectional',
  generations: [1],
  spriteVisibility: 'feedback',
};

/** Keeps only valid generation numbers (1..9), unique and sorted. */
export function normalizeGenerations(gens: readonly number[]): number[] {
  const unique = new Set<number>();
  for (const generation of gens) {
    if (
      Number.isInteger(generation) &&
      generation >= 1 &&
      generation <= 9
    ) {
      unique.add(generation);
    }
  }
  return [...unique].sort((a, b) => a - b);
}

/**
 * Generations of a configured session. A session always needs a pool, so an
 * empty selection falls back to Generation 1.
 */
export function sessionGenerations(config: SessionConfig): number[] {
  const generations = normalizeGenerations(config.generations);
  return generations.length > 0 ? generations : [DEFAULT_SESSION_CONFIG.generations[0]];
}

/**
 * Builds the training pool for a session as the union of the selected
 * generations, sorted by id. Weak-mode filtering happens separately through
 * `weakPool`.
 */
export function sessionPool(config: SessionConfig): PokemonName[] {
  return buildPool(POKEMON_NAMES, {
    generations: sessionGenerations(config),
  });
}

/**
 * Human-readable label for a generation selection:
 * `Generación 1`, `Generaciones 1–3` or `Generaciones 1 + 3 + 9`.
 */
export function sessionScopeLabel(generations: readonly number[]): string {
  const gens = normalizeGenerations(generations);
  if (gens.length === 0) return '';
  if (gens.length === 1) return `Generación ${gens[0]}`;
  if (isContiguousSeries(gens)) {
    return `Generaciones ${gens[0]}–${gens[gens.length - 1]}`;
  }
  return `Generaciones ${gens.join(' + ')}`;
}

/**
 * Direction of the next prompt. Bidirectional/weak modes choose randomly;
 * sequential mode starts from the number so the user recalls the name series;
 * the single-direction modes are fixed.
 */
export function directionForMode(
  mode: GameMode,
  rng: () => number = Math.random,
): Direction {
  switch (mode) {
    case 'number-to-name':
    case 'sequential':
      return 'number-to-name';
    case 'name-to-number':
      return 'name-to-number';
    default:
      return rng() < 0.5 ? 'number-to-name' : 'name-to-number';
  }
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Whether every id is exactly one greater than the previous id. */
export function isContiguousSeries(ids: readonly number[]): boolean {
  for (let index = 1; index < ids.length; index += 1) {
    if (ids[index] !== ids[index - 1] + 1) {
      return false;
    }
  }
  return true;
}

/**
 * Formats a series of ids for the HUD: `#0147–#0149` when consecutive,
 * otherwise `#0147 · #0149`.
 */
export function formatSeriesLabel(ids: readonly number[]): string {
  if (ids.length === 0) return '';
  if (ids.length === 1) return formatDexId(ids[0]);
  if (isContiguousSeries(ids)) {
    return `${formatDexId(ids[0])}–${formatDexId(ids[ids.length - 1])}`;
  }
  return ids.map((id) => formatDexId(id)).join(' · ');
}

/**
 * Picks a truly consecutive series from the id-sorted, deduplicated pool.
 *
 * The pool is split into runs of consecutive ids. A run is selected at random
 * weighted by its length (longer runs are more likely), then a start inside the
 * run is chosen so the returned series is `start, start + 1, ...`, capped by
 * both `length` and the end of the run. With a single run only the start is
 * randomized, preserving the old rng contract.
 */
export function buildSequentialIds(
  pool: PokemonName[],
  length: number,
  rng: () => number = Math.random,
): number[] {
  const requested = Math.floor(Number.isFinite(length) ? length : 0);
  if (requested <= 0) {
    return [];
  }

  const byId = new Map<number, PokemonName>();
  for (const pokemon of pool) {
    byId.set(pokemon.id, pokemon);
  }

  const sorted = [...byId.values()].sort((a, b) => a.id - b.id);
  if (sorted.length === 0) {
    return [];
  }

  const runs: PokemonName[][] = [];
  let current: PokemonName[] = [];
  for (const pokemon of sorted) {
    const previous = current[current.length - 1];
    if (previous && pokemon.id !== previous.id + 1) {
      runs.push(current);
      current = [];
    }
    current.push(pokemon);
  }
  if (current.length > 0) {
    runs.push(current);
  }

  let run = runs[0];
  if (runs.length > 1) {
    const totalWeight = runs.reduce((total, entry) => total + entry.length, 0);
    let roll = clampUnit(rng()) * totalWeight;
    run = runs[runs.length - 1];
    for (const candidate of runs) {
      if (roll < candidate.length) {
        run = candidate;
        break;
      }
      roll -= candidate.length;
    }
  }

  const windowSize = Math.min(requested, run.length);
  const maxStart = run.length - windowSize;
  const start =
    maxStart > 0 ? Math.min(maxStart, Math.floor(clampUnit(rng()) * (maxStart + 1))) : 0;

  return run.slice(start, start + windowSize).map((pokemon) => pokemon.id);
}

/**
 * Keeps only Pokémon that have been seen but are not mastered yet. Used by the
 * weak-points mode; an untouched or fully-mastered pool becomes empty.
 */
export function weakPool(
  pool: PokemonName[],
  progress: Readonly<Record<number, PokemonProgress | undefined>>,
): PokemonName[] {
  return pool.filter((pokemon) => isWeak(progress[pokemon.id]));
}

import type { Outcome, PokemonName } from '../types';

export const DEFAULT_WEIGHT = 1;
export const MIN_WEIGHT = 0.2;
export const MAX_WEIGHT = 10;

function clampWeight(weight: number): number {
  if (!Number.isFinite(weight)) return DEFAULT_WEIGHT;
  return Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, weight));
}

/**
 * Computes the next spaced-repetition appearance weight.
 *
 * Fast correct answers decay (×0.7), fast typo-correct answers decay a little
 * less (×0.85), slow correct answers grow slightly (×1.15). Confusions grow
 * strongly (×1.6 for Δ≤5, otherwise ×2). Wrong answers grow most (×3, or ×2
 * for a Δ in 6..15). The result is clamped to [`MIN_WEIGHT`, `MAX_WEIGHT`].
 */
export function nextWeight(
  current: number,
  outcome: Outcome,
  reactionSlow: boolean,
  delta: number | null,
): number {
  const base = Number.isFinite(current) ? current : DEFAULT_WEIGHT;

  let factor: number;
  if (outcome === 'correct') {
    factor = reactionSlow ? 1.15 : 0.7;
  } else if (outcome === 'correct-typo') {
    factor = reactionSlow ? 1.15 : 0.85;
  } else if (outcome === 'confusion') {
    factor = delta !== null && delta <= 5 ? 1.6 : 2;
  } else {
    factor = delta !== null && delta >= 6 && delta <= 15 ? 2 : 3;
  }

  return clampWeight(base * factor);
}

/** Multiplies a weight by an arbitrary factor and clamps it. */
export function bumpWeight(current: number, factor: number): number {
  const base = Number.isFinite(current) ? current : DEFAULT_WEIGHT;
  const safeFactor = Number.isFinite(factor) && factor > 0 ? factor : 1;
  return clampWeight(base * safeFactor);
}

/**
 * Picks an item using weighted random selection. Non-positive or invalid
 * weights are treated as zero; when all weights are zero the pick is uniform.
 */
export function pickWeighted<T>(
  items: T[],
  weightOf: (item: T) => number,
  rng: () => number = Math.random,
): T | null {
  if (items.length === 0) return null;

  const weights = items.map((item) => {
    const weight = weightOf(item);
    return Number.isFinite(weight) && weight > 0 ? weight : 0;
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0);

  if (total <= 0) {
    const index = Math.min(
      items.length - 1,
      Math.max(0, Math.floor(rng() * items.length)),
    );
    return items[index] ?? null;
  }

  let threshold = rng() * total;
  for (let index = 0; index < items.length; index += 1) {
    threshold -= weights[index];
    if (threshold < 0) {
      return items[index];
    }
  }

  return items[items.length - 1] ?? null;
}

/**
 * Picks the next Pokémon from a pool using per-id weights. When the pool has
 * more than one entry, the immediately previous id is excluded if possible.
 */
export function chooseNext(
  pool: PokemonName[],
  weights: Record<number, number>,
  avoidId?: number,
  rng: () => number = Math.random,
): PokemonName | null {
  if (pool.length === 0) return null;

  let candidates = pool;
  if (avoidId !== undefined && pool.length > 1) {
    const filtered = pool.filter((pokemon) => pokemon.id !== avoidId);
    if (filtered.length > 0) {
      candidates = filtered;
    }
  }

  return pickWeighted(
    candidates,
    (pokemon) => weights[pokemon.id] ?? DEFAULT_WEIGHT,
    rng,
  );
}

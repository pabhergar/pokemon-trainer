import { describe, expect, it } from 'vitest';
import { POKEMON_NAMES } from '../data';
import type { PokemonProgress } from '../types';
import { buildPool, isWeak } from './pool';
import { createProgress } from './storage';

function ids(pool: { id: number }[]): number[] {
  return pool.map((pokemon) => pokemon.id);
}

function progress(
  overrides: Partial<PokemonProgress> = {},
): PokemonProgress {
  return { ...createProgress(), ...overrides };
}

describe('buildPool', () => {
  it('returns every provided name when no generations are selected', () => {
    const pool = buildPool(POKEMON_NAMES, {});
    expect(pool).toHaveLength(1025);
    expect(pool).toEqual(POKEMON_NAMES);
    expect(buildPool(POKEMON_NAMES, { generations: [] })).toHaveLength(1025);
    expect(buildPool(POKEMON_NAMES)).toHaveLength(1025);
  });

  it('unions the selected generations', () => {
    const pool = buildPool(POKEMON_NAMES, { generations: [1, 2] });
    expect(pool).toHaveLength(251);
    expect(pool[0].id).toBe(1);
    expect(pool[pool.length - 1].id).toBe(251);

    // Non-contiguous generations are still unioned (151 + 135 = 286).
    const disjoint = ids(buildPool(POKEMON_NAMES, { generations: [1, 3] }));
    expect(disjoint).toHaveLength(286);
    expect(disjoint).toContain(1);
    expect(disjoint).toContain(151);
    expect(disjoint).toContain(252);
    expect(disjoint).toContain(386);
  });

  it('deduplicates repeated generation ids', () => {
    const once = ids(buildPool(POKEMON_NAMES, { generations: [1] }));
    const repeated = ids(buildPool(POKEMON_NAMES, { generations: [1, 1, 1] }));

    expect(repeated).toHaveLength(151);
    expect(new Set(repeated).size).toBe(151);
    expect(repeated).toEqual(once);

    expect(
      ids(buildPool(POKEMON_NAMES, { generations: [1, 3, 1, 3] })),
    ).toEqual(ids(buildPool(POKEMON_NAMES, { generations: [1, 3] })));
  });

  it('ignores generations outside the supported 1..9 range', () => {
    expect(
      buildPool(POKEMON_NAMES, { generations: [0, 10, 99] }),
    ).toHaveLength(0);

    const mixed = ids(
      buildPool(POKEMON_NAMES, { generations: [0, 1, 10] }),
    );
    expect(mixed).toEqual(ids(buildPool(POKEMON_NAMES, { generations: [1] })));
  });

  it('returns results sorted by id even when the input is unsorted', () => {
    const unsorted = [...POKEMON_NAMES].reverse();
    const resultIds = ids(buildPool(unsorted, { generations: [2] }));

    expect(resultIds).toEqual([...resultIds].sort((a, b) => a - b));
    expect(resultIds).toHaveLength(100);
    expect(resultIds[0]).toBe(152);
    expect(resultIds[resultIds.length - 1]).toBe(251);
  });
});

describe('isWeak', () => {
  const mastered = progress({
    seen: 10,
    correct: 8,
    incorrect: 2,
    fastCorrectByDirection: {
      'number-to-name': 1,
      'name-to-number': 1,
    },
    lastReactionSlowByDirection: {
      'number-to-name': false,
      'name-to-number': false,
    },
    lastOutcomeByDirection: {
      'number-to-name': 'correct',
      'name-to-number': 'correct',
    },
  });

  it('never treats unpracticed entries as weak', () => {
    expect(isWeak(undefined)).toBe(false);
    expect(isWeak(progress())).toBe(false);
    expect(isWeak(progress({ seen: 0, incorrect: 1 }))).toBe(false);
  });

  it('never treats mastered entries as weak, even after past errors', () => {
    expect(isWeak(mastered)).toBe(false);
  });

  it('marks a single slow attempt as weak', () => {
    expect(isWeak(progress({ seen: 1, slow: 1 }))).toBe(true);
  });

  it('marks an error rate of at least 20% as weak', () => {
    expect(isWeak(progress({ seen: 5, incorrect: 1 }))).toBe(true);
    expect(isWeak(progress({ seen: 4, incorrect: 1 }))).toBe(true);
    expect(isWeak(progress({ seen: 10, incorrect: 1 }))).toBe(false);
  });

  it('marks only recurring confusions (count >= 2) as weak', () => {
    expect(isWeak(progress({ seen: 1, confusions: { 26: 2 } }))).toBe(true);
    expect(isWeak(progress({ seen: 1, confusions: { 26: 1 } }))).toBe(false);
    expect(isWeak(progress({ seen: 1, confusions: { 26: 0 } }))).toBe(false);
  });

  it('keeps a partially practiced but clean entry out of the weak pool', () => {
    const partial = progress({
      seen: 2,
      correct: 2,
      fastCorrectByDirection: {
        'number-to-name': 1,
        'name-to-number': 0,
      },
    });

    expect(isWeak(partial)).toBe(false);
  });
});

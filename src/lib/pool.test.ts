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
  it('returns every provided name when the selection is empty', () => {
    const pool = buildPool(POKEMON_NAMES, {});
    expect(pool).toHaveLength(1025);
    expect(pool).toEqual(POKEMON_NAMES);
    expect(buildPool(POKEMON_NAMES, { generations: [], ranges: [] })).toHaveLength(
      1025,
    );
    expect(buildPool(POKEMON_NAMES, { ranges: [] })).toHaveLength(1025);
  });

  it('unions generation ranges', () => {
    const pool = buildPool(POKEMON_NAMES, { generations: [1, 2] });
    expect(pool).toHaveLength(251);
    expect(pool[0].id).toBe(1);
    expect(pool[pool.length - 1].id).toBe(251);
  });

  it('supports custom ranges, including reversed bounds', () => {
    expect(ids(buildPool(POKEMON_NAMES, { ranges: [{ from: 1, to: 10 }] }))).toEqual(
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    );
    expect(ids(buildPool(POKEMON_NAMES, { ranges: [{ from: 10, to: 5 }] }))).toEqual(
      [5, 6, 7, 8, 9, 10],
    );
  });

  it('deduplicates overlapping ranges and generations', () => {
    const pool = buildPool(POKEMON_NAMES, {
      generations: [1],
      ranges: [
        { from: 1, to: 20 },
        { from: 10, to: 30 },
      ],
    });
    expect(pool).toHaveLength(151);
    expect(new Set(ids(pool)).size).toBe(151);

    const overlapping = buildPool(POKEMON_NAMES, {
      ranges: [
        { from: 1, to: 5 },
        { from: 3, to: 8 },
      ],
    });
    expect(ids(overlapping)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('clips custom ranges to 1..1025', () => {
    expect(ids(buildPool(POKEMON_NAMES, { ranges: [{ from: -50, to: 3 }] }))).toEqual(
      [1, 2, 3],
    );
    expect(
      ids(buildPool(POKEMON_NAMES, { ranges: [{ from: 1020, to: 2000 }] })),
    ).toEqual([1020, 1021, 1022, 1023, 1024, 1025]);
  });

  it('ignores unknown generations and invalid range entries', () => {
    expect(buildPool(POKEMON_NAMES, { generations: [99] })).toHaveLength(0);

    const mixed = buildPool(POKEMON_NAMES, {
      generations: [99],
      ranges: [
        { from: Number.NaN, to: 5 },
        { from: 1, to: 2 },
      ],
    });
    expect(ids(mixed)).toEqual([1, 2]);

    const onlyInvalid = buildPool(POKEMON_NAMES, {
      ranges: [{ from: Number.NaN, to: 5 }],
    });
    expect(onlyInvalid).toHaveLength(0);
  });

  it('returns results sorted by id', () => {
    const pool = buildPool(POKEMON_NAMES, {
      generations: [2],
      ranges: [{ from: 100, to: 120 }],
    });
    const resultIds = ids(pool);
    expect(resultIds).toEqual([...resultIds].sort((a, b) => a - b));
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

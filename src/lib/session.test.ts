import { describe, expect, it } from 'vitest';
import { POKEMON_NAMES } from '../data';
import type { GameMode, PokemonName, PokemonProgress } from '../types';
import { createProgress } from './storage';
import {
  buildSequentialIds,
  createSessionConfig,
  directionForMode,
  formatSeriesLabel,
  generationRange,
  isContiguousSeries,
  sessionPool,
  weakPool,
  type RangeSelection,
  type SessionConfig,
} from './session';

function mon(id: number): PokemonName {
  return { id, name: `Pokemon ${id}`, generation: 1 };
}

function range(
  from: number,
  to: number,
  key = `range-${from}-${to}`,
): RangeSelection {
  return { key, from, to, label: key, kind: 'custom' };
}

function config(
  ranges: RangeSelection[],
  mode: GameMode = 'bidirectional',
): SessionConfig {
  return { mode, ranges, spriteVisibility: 'feedback' };
}

function progress(
  overrides: Partial<PokemonProgress> = {},
): PokemonProgress {
  return { ...createProgress(), ...overrides };
}

const MASTERED_PROGRESS = progress({
  seen: 2,
  correct: 2,
  fastCorrectByDirection: { 'number-to-name': 1, 'name-to-number': 1 },
  lastOutcomeByDirection: {
    'number-to-name': 'correct',
    'name-to-number': 'correct',
  },
  lastReactionSlowByDirection: {
    'number-to-name': false,
    'name-to-number': false,
  },
});

describe('sessionPool', () => {
  it('unions selected ranges, deduplicates overlaps and sorts by id', () => {
    const pool = sessionPool(config([range(1, 5, 'a'), range(3, 8, 'b')]));

    expect(pool.map((pokemon) => pokemon.id)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);
    expect(new Set(pool.map((pokemon) => pokemon.id)).size).toBe(pool.length);
  });

  it('unions a generation range with a custom range', () => {
    const pool = sessionPool(
      config([
        {
          key: 'gen-1',
          from: 1,
          to: 151,
          label: 'Generación 1',
          kind: 'generation',
        },
        range(150, 160),
      ]),
    );

    expect(pool).toHaveLength(160);
    expect(pool[0].id).toBe(1);
    expect(pool[pool.length - 1].id).toBe(160);
  });

  it('normalizes reversed range bounds and clips to the national dex', () => {
    expect(
      sessionPool(config([range(10, 5)])).map((pokemon) => pokemon.id),
    ).toEqual([5, 6, 7, 8, 9, 10]);

    const clipped = sessionPool(config([range(1020, 2000)]));
    expect(clipped.map((pokemon) => pokemon.id)).toEqual([
      1020, 1021, 1022, 1023, 1024, 1025,
    ]);
  });

  it('returns the whole national dex when no ranges are selected', () => {
    const pool = sessionPool(config([]));

    expect(pool).toHaveLength(1025);
    expect(pool).toEqual(POKEMON_NAMES);
  });
});

describe('directionForMode', () => {
  it('returns fixed directions without consulting the rng', () => {
    const fail = () => {
      throw new Error('rng should not be called for fixed directions');
    };

    expect(directionForMode('number-to-name', fail)).toBe('number-to-name');
    expect(directionForMode('sequential', fail)).toBe('number-to-name');
    expect(directionForMode('name-to-number', fail)).toBe('name-to-number');
  });

  it('uses the injected rng deterministically for random modes', () => {
    expect(directionForMode('bidirectional', () => 0)).toBe('number-to-name');
    expect(directionForMode('bidirectional', () => 0.4999)).toBe(
      'number-to-name',
    );
    expect(directionForMode('bidirectional', () => 0.5)).toBe('name-to-number');
    expect(directionForMode('bidirectional', () => 0.999)).toBe(
      'name-to-number',
    );
    expect(directionForMode('weak', () => 0)).toBe('number-to-name');
    expect(directionForMode('weak', () => 0.75)).toBe('name-to-number');
  });
});

function rngSequence(values: readonly number[]): () => number {
  let index = 0;
  return () => {
    const value = values[index] ?? values[values.length - 1] ?? 0;
    index += 1;
    return value;
  };
}

describe('isContiguousSeries', () => {
  it('accepts empty, single-item and strictly consecutive id lists', () => {
    expect(isContiguousSeries([])).toBe(true);
    expect(isContiguousSeries([7])).toBe(true);
    expect(isContiguousSeries([1, 2, 3])).toBe(true);
  });

  it('rejects gaps, duplicates and reversed lists', () => {
    expect(isContiguousSeries([1, 2, 4])).toBe(false);
    expect(isContiguousSeries([1, 1, 2])).toBe(false);
    expect(isContiguousSeries([2, 1])).toBe(false);
    expect(isContiguousSeries([10, 11, 12, 14])).toBe(false);
  });
});

describe('formatSeriesLabel', () => {
  it('formats empty, single, contiguous and sparse id lists', () => {
    expect(formatSeriesLabel([])).toBe('');
    expect(formatSeriesLabel([7])).toBe('#0007');
    expect(formatSeriesLabel([147, 148, 149])).toBe('#0147–#0149');
    expect(formatSeriesLabel([147, 149])).toBe('#0147 · #0149');
    expect(formatSeriesLabel([1, 2, 3, 10, 11])).toBe(
      '#0001 · #0002 · #0003 · #0010 · #0011',
    );
  });
});

describe('buildSequentialIds', () => {
  const pool = [mon(3), mon(1), mon(5), mon(2), mon(4)];

  it('returns a contiguous id-sorted slice from an injected start', () => {
    expect(buildSequentialIds(pool, 3, () => 0)).toEqual([1, 2, 3]);
    expect(buildSequentialIds(pool, 3, () => 0.999)).toEqual([3, 4, 5]);
    expect(buildSequentialIds(pool, 2, () => 0.5)).toEqual([3, 4]);
  });

  it('clamps an injected rng value of one to the last valid start', () => {
    expect(buildSequentialIds(pool, 2, () => 1)).toEqual([4, 5]);
  });

  it('returns the whole sorted pool when the requested length is larger', () => {
    expect(buildSequentialIds(pool, 10, () => 0)).toEqual([1, 2, 3, 4, 5]);
    expect(buildSequentialIds([mon(5)], 5, () => 0)).toEqual([5]);
  });

  it('floors the requested length and returns an empty list for non-positive input', () => {
    expect(buildSequentialIds(pool, 2.9, () => 0)).toEqual([1, 2]);
    expect(buildSequentialIds(pool, 0)).toEqual([]);
    expect(buildSequentialIds(pool, -3)).toEqual([]);
    expect(buildSequentialIds(pool, Number.NaN)).toEqual([]);
    expect(buildSequentialIds(pool, Number.POSITIVE_INFINITY)).toEqual([]);
    expect(buildSequentialIds([], 3, () => 0)).toEqual([]);
  });

  it('never bridges gaps in a sparse pool', () => {
    const sparse = [mon(1), mon(2), mon(3), mon(10), mon(11)];

    expect(buildSequentialIds(sparse, 2, () => 0)).toEqual([1, 2]);
    expect(buildSequentialIds(sparse, 3, () => 0)).toEqual([1, 2, 3]);
    expect(buildSequentialIds(sparse, 5, () => 0)).toEqual([1, 2, 3]);

    // A weight roll of 0.7 * 5 = 3.5 skips the first run (length 3).
    expect(buildSequentialIds(sparse, 2, rngSequence([0.7, 0]))).toEqual([
      10, 11,
    ]);
    expect(buildSequentialIds(sparse, 3, rngSequence([0.7, 0]))).toEqual([
      10, 11,
    ]);
  });

  it('handles empty and single-item pools', () => {
    expect(buildSequentialIds([], 3, () => 0)).toEqual([]);
    expect(buildSequentialIds([mon(5)], 3, () => 0)).toEqual([5]);
    expect(buildSequentialIds([mon(5)], 1, () => 0.999)).toEqual([5]);
    expect(buildSequentialIds([mon(5)], 0, () => 0)).toEqual([]);
  });

  it('is deterministic for the same rng sequence', () => {
    const first = buildSequentialIds(pool, 2, rngSequence([0.999, 0.999]));
    const second = buildSequentialIds(pool, 2, rngSequence([0.999, 0.999]));

    expect(first).toEqual([4, 5]);
    expect(second).toEqual(first);
  });

  it('deduplicates and sorts the pool before selecting a run', () => {
    const duplicated = [mon(5), mon(3), mon(4), mon(4), mon(2), mon(1)];

    expect(buildSequentialIds(duplicated, 2, () => 0)).toEqual([1, 2]);
  });
});

describe('weakPool', () => {
  it('keeps only seen, imperfect, not-mastered Pokémon', () => {
    const untouched = mon(1);
    const cleanSeen = mon(2);
    const wrong = mon(3);
    const slow = mon(4);
    const confused = mon(5);
    const mastered = mon(6);
    const pool = [untouched, cleanSeen, wrong, slow, confused, mastered];

    const progressById: Record<number, PokemonProgress | undefined> = {
      2: progress({ seen: 1, correct: 1 }),
      3: progress({ seen: 5, incorrect: 1 }),
      4: progress({ seen: 1, slow: 1 }),
      5: progress({ seen: 1, confusions: { 26: 2 } }),
      6: MASTERED_PROGRESS,
    };

    expect(weakPool(pool, progressById).map((pokemon) => pokemon.id)).toEqual([
      3, 4, 5,
    ]);
  });

  it('only includes recurring confusions, not a single confusion', () => {
    const once = mon(5);
    const twice = mon(6);
    const progressById: Record<number, PokemonProgress | undefined> = {
      5: progress({ seen: 1, correct: 1, confusions: { 26: 1 } }),
      6: progress({ seen: 1, correct: 1, confusions: { 26: 2 } }),
    };

    expect(weakPool([once, twice], progressById).map((pokemon) => pokemon.id)).toEqual(
      [6],
    );
  });

  it('drops a partially practiced but clean Pokémon', () => {
    const partial = mon(4);
    const progressById: Record<number, PokemonProgress | undefined> = {
      4: progress({
        seen: 2,
        correct: 2,
        fastCorrectByDirection: {
          'number-to-name': 1,
          'name-to-number': 0,
        },
      }),
    };

    expect(weakPool([partial], progressById)).toEqual([]);
  });

  it('treats an explicit unseen progress entry as untouched', () => {
    const pool = [mon(1), mon(2)];
    const progressById: Record<number, PokemonProgress | undefined> = {
      1: progress({ seen: 0 }),
    };

    expect(weakPool(pool, progressById)).toEqual([]);
  });
});

describe('generation and default config helpers', () => {
  it('builds generation ranges from the bundled metadata', () => {
    expect(generationRange(1)).toEqual({
      key: 'gen-1',
      from: 1,
      to: 151,
      label: 'Generación 1',
      kind: 'generation',
    });
    expect(generationRange(9)).toEqual({
      key: 'gen-9',
      from: 906,
      to: 1025,
      label: 'Generación 9',
      kind: 'generation',
    });
    expect(generationRange(0)).toBeUndefined();
    expect(generationRange(10)).toBeUndefined();
  });

  it('defaults to bidirectional Generation 1 with feedback sprites', () => {
    const defaults = createSessionConfig();

    expect(defaults.mode).toBe('bidirectional');
    expect(defaults.spriteVisibility).toBe('feedback');
    expect(defaults.ranges).toEqual([generationRange(1)]);
    expect(sessionPool(defaults)).toHaveLength(151);
  });

  it('accepts a custom default sprite visibility', () => {
    expect(createSessionConfig('always')).toMatchObject({
      mode: 'bidirectional',
      spriteVisibility: 'always',
    });
    expect(createSessionConfig('silhouette').spriteVisibility).toBe(
      'silhouette',
    );
  });
});

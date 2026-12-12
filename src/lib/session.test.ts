import { describe, expect, it } from 'vitest';
import type { PokemonName, PokemonProgress } from '../types';
import { createProgress } from './storage';
import {
  DEFAULT_SESSION_CONFIG,
  buildSequentialIds,
  directionForMode,
  formatSeriesLabel,
  isContiguousSeries,
  normalizeGenerations,
  sessionGenerations,
  sessionPool,
  sessionScopeLabel,
  weakPool,
  type SessionConfig,
} from './session';

function mon(id: number): PokemonName {
  return { id, name: `Pokemon ${id}`, generation: 1 };
}

function config(
  generations: number[],
  overrides: Partial<Omit<SessionConfig, 'generations'>> = {},
): SessionConfig {
  return {
    mode: 'bidirectional',
    spriteVisibility: 'feedback',
    ...overrides,
    generations,
  };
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

describe('normalizeGenerations', () => {
  it('keeps only integers in 1..9, deduplicated and sorted', () => {
    expect(normalizeGenerations([3, 1, 3, 9, 1])).toEqual([1, 3, 9]);
    expect(normalizeGenerations([0, 10, -1, 2.5, Number.NaN])).toEqual([]);
    expect(normalizeGenerations([2, 2, 9, 0, 10, 1])).toEqual([1, 2, 9]);
  });

  it('returns an empty list for an empty or fully invalid selection', () => {
    expect(normalizeGenerations([])).toEqual([]);
    expect(normalizeGenerations([0, 10, Number.NaN, 1.5])).toEqual([]);
  });
});

describe('sessionGenerations', () => {
  it('normalizes a configured selection', () => {
    expect(sessionGenerations(config([3, 1, 3, 0, 10]))).toEqual([1, 3]);
  });

  it('falls back to Generation 1 when the selection has no valid gen', () => {
    expect(sessionGenerations(config([]))).toEqual([1]);
    expect(sessionGenerations(config([0, 10]))).toEqual([1]);
  });
});

describe('sessionPool', () => {
  it('builds the pool for a single generation', () => {
    const pool = sessionPool(config([2]));

    expect(pool).toHaveLength(100);
    expect(pool[0].id).toBe(152);
    expect(pool[pool.length - 1].id).toBe(251);
    expect(pool.every((pokemon) => pokemon.generation === 2)).toBe(true);
  });

  it('unions a set of generations, deduplicated and sorted by id', () => {
    const consecutive = sessionPool(config([2, 1, 2]));

    expect(consecutive).toHaveLength(251);
    expect(consecutive[0].id).toBe(1);
    expect(consecutive[consecutive.length - 1].id).toBe(251);
    expect(new Set(consecutive.map((pokemon) => pokemon.id)).size).toBe(
      consecutive.length,
    );

    const nonConsecutive = sessionPool(config([3, 1, 3]));
    expect(nonConsecutive).toHaveLength(151 + 135);
    expect(nonConsecutive[0].id).toBe(1);
    expect(nonConsecutive[nonConsecutive.length - 1].id).toBe(386);
  });

  it('builds the Generation 1 pool from the default config', () => {
    expect(sessionPool(DEFAULT_SESSION_CONFIG)).toHaveLength(151);
    expect(sessionPool(config([]))).toHaveLength(151);
  });
});

describe('sessionScopeLabel', () => {
  it('labels a single generation', () => {
    expect(sessionScopeLabel([1])).toBe('Generación 1');
    expect(sessionScopeLabel([1, 1])).toBe('Generación 1');
  });

  it('labels a consecutive selection with a range', () => {
    expect(sessionScopeLabel([1, 2, 3])).toBe('Generaciones 1–3');
    expect(sessionScopeLabel([3, 2, 1])).toBe('Generaciones 1–3');
  });

  it('labels a non-consecutive selection with plus signs', () => {
    expect(sessionScopeLabel([1, 3, 9])).toBe('Generaciones 1 + 3 + 9');
    expect(sessionScopeLabel([9, 1, 1])).toBe('Generaciones 1 + 9');
  });

  it('returns an empty label for an empty or invalid selection', () => {
    expect(sessionScopeLabel([])).toBe('');
    expect(sessionScopeLabel([0, 10])).toBe('');
  });
});

describe('DEFAULT_SESSION_CONFIG', () => {
  it('defaults to bidirectional Generation 1 with feedback sprites', () => {
    expect(DEFAULT_SESSION_CONFIG).toEqual({
      mode: 'bidirectional',
      generations: [1],
      spriteVisibility: 'feedback',
    });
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

    expect(
      weakPool([once, twice], progressById).map((pokemon) => pokemon.id),
    ).toEqual([6]);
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

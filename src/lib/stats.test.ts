import { describe, expect, it } from 'vitest';
import type { PokemonProgress } from '../types';
import { createProgress } from './storage';
import {
  computeGenerationBreakdown,
  computeStats,
  getTopConfusions,
  masteryStatus,
  type MasteryStatus,
} from './stats';

function progress(overrides: Partial<PokemonProgress> = {}): PokemonProgress {
  return { ...createProgress(), ...overrides };
}

function masteredProgress(): PokemonProgress {
  return progress({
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
}

describe('masteryStatus', () => {
  it('reports unpracticed for missing or unseen progress', () => {
    expect(masteryStatus(undefined)).toBe<MasteryStatus>('unpracticed');
    expect(masteryStatus(progress({ seen: 0 }))).toBe<MasteryStatus>(
      'unpracticed',
    );
  });

  it('reports weak for a seen Pokémon without a fast correct answer', () => {
    expect(
      masteryStatus(
        progress({
          seen: 1,
          incorrect: 1,
          lastOutcomeByDirection: {
            'number-to-name': 'wrong',
            'name-to-number': null,
          },
          lastReactionSlowByDirection: {
            'number-to-name': false,
            'name-to-number': null,
          },
        }),
      ),
    ).toBe<MasteryStatus>('weak');
  });

  it('reports partial when only one direction has a fast correct answer', () => {
    expect(
      masteryStatus(
        progress({
          seen: 1,
          correct: 1,
          fastCorrectByDirection: { 'number-to-name': 1, 'name-to-number': 0 },
        }),
      ),
    ).toBe<MasteryStatus>('partial');

    expect(
      masteryStatus(
        progress({
          seen: 1,
          correct: 1,
          lastOutcomeByDirection: {
            'number-to-name': 'correct',
            'name-to-number': null,
          },
          lastReactionSlowByDirection: {
            'number-to-name': false,
            'name-to-number': null,
          },
        }),
      ),
    ).toBe<MasteryStatus>('partial');
  });

  it('reports mastered only when both directions were fast and correct', () => {
    expect(
      masteryStatus(
        progress({
          seen: 2,
          correct: 2,
          fastCorrectByDirection: { 'number-to-name': 1, 'name-to-number': 1 },
          lastOutcomeByDirection: {
            'number-to-name': 'correct',
            'name-to-number': 'correct-typo',
          },
          lastReactionSlowByDirection: {
            'number-to-name': false,
            'name-to-number': false,
          },
        }),
      ),
    ).toBe<MasteryStatus>('mastered');
  });

  it('does not report mastered when either direction was slow', () => {
    expect(
      masteryStatus(
        progress({
          seen: 2,
          correct: 2,
          lastOutcomeByDirection: {
            'number-to-name': 'correct',
            'name-to-number': 'correct',
          },
          lastReactionSlowByDirection: {
            'number-to-name': false,
            'name-to-number': true,
          },
        }),
      ),
    ).not.toBe<MasteryStatus>('mastered');
  });
});

describe('getTopConfusions', () => {
  function buildProgress(): Record<number, PokemonProgress> {
    return {
      1: progress({ confusions: { 2: 2 } }),
      2: progress({ confusions: { 3: 1, 4: 3 } }),
      3: progress({ confusions: { 5: 2, 4: 1 } }),
      99: progress({ confusions: { 1: 9 } }),
    };
  }

  it('flattens, sorts by count then ids, and limits the result', () => {
    const progressById = buildProgress();

    expect(getTopConfusions(progressById, [1, 2, 3])).toEqual([
      { pokemonId: 2, confusedWithId: 4, count: 3 },
      { pokemonId: 1, confusedWithId: 2, count: 2 },
      { pokemonId: 3, confusedWithId: 5, count: 2 },
      { pokemonId: 2, confusedWithId: 3, count: 1 },
      { pokemonId: 3, confusedWithId: 4, count: 1 },
    ]);
    expect(getTopConfusions(progressById, [1, 2, 3], 2)).toEqual([
      { pokemonId: 2, confusedWithId: 4, count: 3 },
      { pokemonId: 1, confusedWithId: 2, count: 2 },
    ]);
    expect(getTopConfusions(progressById, [1, 2, 3], 0)).toEqual([]);
  });

  it('keeps only confusions whose source Pokémon is in the pool, even if the confused-with is outside', () => {
    const progressById = buildProgress();

    expect(getTopConfusions(progressById, [1])).toEqual([
      { pokemonId: 1, confusedWithId: 2, count: 2 },
    ]);
    expect(getTopConfusions(progressById, [99])).toEqual([
      { pokemonId: 99, confusedWithId: 1, count: 9 },
    ]);
    expect(getTopConfusions(progressById, [])).toEqual([]);
  });

  it('keeps the confused-with Pokémon even when it is outside the pool', () => {
    const progressById = {
      1: progress({ confusions: { 500: 4 } }),
    };

    expect(getTopConfusions(progressById, [1])).toEqual([
      { pokemonId: 1, confusedWithId: 500, count: 4 },
    ]);
  });
});

describe('computeStats', () => {
  function buildProgress(): Record<number, PokemonProgress> {
    return {
      1: progress({
        seen: 4,
        correct: 3,
        reactionCount: 2,
        reactionTotalMs: 3000,
        writingCount: 1,
        writingTotalMs: 500,
        confusions: { 2: 2 },
      }),
      2: progress({
        seen: 2,
        correct: 1,
        confusions: { 3: 1, 4: 3 },
      }),
      3: progress({
        ...masteredProgress(),
        seen: 3,
        correct: 3,
        reactionCount: 1,
        reactionTotalMs: 1500,
        writingCount: 2,
        writingTotalMs: 4000,
        confusions: { 5: 2, 4: 1 },
      }),
      4: progress({ seen: 0 }),
      99: progress({ seen: 5, correct: 5, confusions: { 1: 9 } }),
    };
  }

  it('counts practiced and mastered Pokémon relative to the pool', () => {
    const stats = computeStats(buildProgress(), [1, 2, 3, 4]);

    expect(stats.poolSize).toBe(4);
    expect(stats.practicedCount).toBe(3);
    expect(stats.masteredCount).toBe(1);
    expect(stats.masteredPercent).toBeCloseTo(25, 10);
    expect(stats.totalAttempts).toBe(9);
    expect((stats as unknown as Record<string, unknown>).score).toBeUndefined();
  });

  it('ignores progress outside the selected pool', () => {
    const stats = computeStats(buildProgress(), [1, 3]);

    expect(stats.poolSize).toBe(2);
    expect(stats.practicedCount).toBe(2);
    expect(stats.masteredCount).toBe(1);
    expect(stats.masteredPercent).toBeCloseTo(50, 10);
    expect(stats.totalAttempts).toBe(7);
    expect(stats.accuracy).toBeCloseTo(6 / 7, 10);
  });

  it('computes mastery percentage from the pool size, not the national dex', () => {
    const stats = computeStats(buildProgress(), [3]);

    expect(stats.poolSize).toBe(1);
    expect(stats.masteredCount).toBe(1);
    expect(stats.masteredPercent).toBe(100);
  });

  it('computes accuracy as a ratio and averages when samples exist', () => {
    const stats = computeStats(buildProgress(), [1, 2, 3]);

    expect(stats.accuracy).toBeCloseTo(7 / 9, 10);
    expect(stats.averageReactionMs).toBe(1500);
    expect(stats.averageWritingMs).toBe(1500);
  });

  it('returns null averages and zero ratios when there are no samples', () => {
    const stats = computeStats({}, [1, 2]);

    expect(stats.poolSize).toBe(2);
    expect(stats.totalAttempts).toBe(0);
    expect(stats.practicedCount).toBe(0);
    expect(stats.masteredCount).toBe(0);
    expect(stats.masteredPercent).toBe(0);
    expect(stats.accuracy).toBe(0);
    expect(stats.averageReactionMs).toBeNull();
    expect(stats.averageWritingMs).toBeNull();
    expect(stats.topConfusions).toEqual([]);
  });

  it('sorts and limits top confusions inside the pool', () => {
    const stats = computeStats(buildProgress(), [1, 2, 3], 2);

    expect(stats.topConfusions).toEqual([
      { pokemonId: 2, confusedWithId: 4, count: 3 },
      { pokemonId: 1, confusedWithId: 2, count: 2 },
    ]);
  });
});

describe('computeGenerationBreakdown', () => {
  it('computes one pool-scoped summary per selected generation', () => {
    const progressById: Record<number, PokemonProgress> = {
      1: masteredProgress(),
      152: progress({ seen: 2, incorrect: 2 }),
    };

    const breakdown = computeGenerationBreakdown(progressById, [2, 1, 1, 10, 0]);

    expect(breakdown.map((entry) => entry.generation)).toEqual([1, 2]);
    expect(breakdown.map((entry) => entry.label)).toEqual([
      'Generación 1',
      'Generación 2',
    ]);

    const [first, second] = breakdown;
    expect(first.stats.poolSize).toBe(151);
    expect(first.stats.practicedCount).toBe(1);
    expect(first.stats.masteredCount).toBe(1);
    expect(first.stats.masteredPercent).toBeCloseTo((1 / 151) * 100, 10);

    expect(second.stats.poolSize).toBe(100);
    expect(second.stats.practicedCount).toBe(1);
    expect(second.stats.masteredCount).toBe(0);
    expect(second.stats.masteredPercent).toBe(0);
  });

  it('returns an empty breakdown for no valid generations', () => {
    expect(computeGenerationBreakdown({}, [])).toEqual([]);
    expect(computeGenerationBreakdown({}, [0, 10])).toEqual([]);
  });
});

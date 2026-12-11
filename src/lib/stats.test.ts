import { describe, expect, it } from 'vitest';
import type { AppState, PokemonProgress } from '../types';
import { createInitialState, createProgress } from './storage';
import {
  computeStats,
  getTopConfusions,
  masteryStatus,
  type MasteryStatus,
} from './stats';

function progress(overrides: Partial<PokemonProgress> = {}): PokemonProgress {
  return { ...createProgress(), ...overrides };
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
  it('flattens, sorts by count then ids, and limits the result', () => {
    const state = createInitialState();
    state.progress[1] = progress({ confusions: { 2: 2 } });
    state.progress[2] = progress({ confusions: { 3: 1, 4: 3 } });
    state.progress[3] = progress({ confusions: { 5: 2, 4: 1 } });

    expect(getTopConfusions(state.progress)).toEqual([
      { pokemonId: 2, confusedWithId: 4, count: 3 },
      { pokemonId: 1, confusedWithId: 2, count: 2 },
      { pokemonId: 3, confusedWithId: 5, count: 2 },
      { pokemonId: 2, confusedWithId: 3, count: 1 },
      { pokemonId: 3, confusedWithId: 4, count: 1 },
    ]);
    expect(getTopConfusions(state.progress, 2)).toEqual([
      { pokemonId: 2, confusedWithId: 4, count: 3 },
      { pokemonId: 1, confusedWithId: 2, count: 2 },
    ]);
    expect(getTopConfusions(state.progress, 0)).toEqual([]);
  });
});

describe('computeStats', () => {
  function buildState(): AppState {
    const state = createInitialState();
    state.score = 250;
    state.progress[1] = progress({
      seen: 4,
      correct: 3,
      reactionCount: 2,
      reactionTotalMs: 3000,
      writingCount: 1,
      writingTotalMs: 500,
      confusions: { 2: 2 },
    });
    state.progress[2] = progress({
      seen: 2,
      correct: 1,
      confusions: { 3: 1, 4: 3 },
    });
    state.progress[3] = progress({
      seen: 3,
      correct: 3,
      reactionCount: 1,
      reactionTotalMs: 1500,
      writingCount: 2,
      writingTotalMs: 4000,
      fastCorrectByDirection: { 'number-to-name': 1, 'name-to-number': 1 },
      lastOutcomeByDirection: {
        'number-to-name': 'correct',
        'name-to-number': 'correct',
      },
      lastReactionSlowByDirection: {
        'number-to-name': false,
        'name-to-number': false,
      },
      confusions: { 5: 2, 4: 1 },
    });
    state.progress[4] = progress({ seen: 0 });
    return state;
  }

  it('counts practiced and mastered Pokémon and their percentages', () => {
    const stats = computeStats(buildState(), 10);
    expect(stats.practicedCount).toBe(3);
    expect(stats.masteredCount).toBe(1);
    expect(stats.masteredPercent).toBeCloseTo(10, 10);
    expect(stats.totalAttempts).toBe(9);
    expect(stats.score).toBe(250);
  });

  it('computes accuracy as a ratio and averages when samples exist', () => {
    const stats = computeStats(buildState(), 10);
    expect(stats.accuracy).toBeCloseTo(7 / 9, 10);
    expect(stats.averageReactionMs).toBe(1500);
    expect(stats.averageWritingMs).toBe(1500);
  });

  it('returns null averages and zero ratios when there are no samples', () => {
    const state = createInitialState();
    state.progress[1] = progress({ seen: 1, correct: 0 });
    const stats = computeStats(state, 1025);

    expect(stats.totalAttempts).toBe(1);
    expect(stats.practicedCount).toBe(1);
    expect(stats.masteredCount).toBe(0);
    expect(stats.masteredPercent).toBe(0);
    expect(stats.accuracy).toBe(0);
    expect(stats.averageReactionMs).toBeNull();
    expect(stats.averageWritingMs).toBeNull();
    expect(stats.topConfusions).toEqual([]);
  });

  it('sorts and limits top confusions', () => {
    const stats = computeStats(buildState(), 10, 2);
    expect(stats.topConfusions).toEqual([
      { pokemonId: 2, confusedWithId: 4, count: 3 },
      { pokemonId: 1, confusedWithId: 2, count: 2 },
    ]);
  });
});

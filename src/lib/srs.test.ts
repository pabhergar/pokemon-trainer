import { describe, expect, it } from 'vitest';
import type { PokemonName } from '../types';
import {
  DEFAULT_WEIGHT,
  MAX_WEIGHT,
  MIN_WEIGHT,
  bumpWeight,
  chooseNext,
  nextWeight,
  pickWeighted,
} from './srs';

function fixedRng(value: number): () => number {
  return () => value;
}

function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function mon(id: number): PokemonName {
  return { id, name: `Pokemon ${id}`, generation: 1 };
}

describe('nextWeight', () => {
  it('decreases the weight for a fast correct answer', () => {
    expect(nextWeight(1, 'correct', false, 0)).toBeCloseTo(0.7, 10);
  });

  it('increases the weight for a slow correct answer', () => {
    expect(nextWeight(1, 'correct', true, 0)).toBeCloseTo(1.15, 10);
  });

  it('increases typo-correct weights less than slow correct answers', () => {
    expect(nextWeight(1, 'correct-typo', false, 0)).toBeCloseTo(0.85, 10);
    expect(nextWeight(1, 'correct-typo', true, 0)).toBeCloseTo(1.15, 10);
  });

  it('uses a larger factor for far confusions than near confusions', () => {
    expect(nextWeight(1, 'confusion', false, 5)).toBeCloseTo(1.6, 10);
    expect(nextWeight(1, 'confusion', false, 6)).toBeCloseTo(2, 10);
  });

  it('raises far wrong answers by the maximum factor and clamps the weight', () => {
    expect(nextWeight(1, 'wrong', false, 50)).toBeCloseTo(3, 10);
    expect(nextWeight(MAX_WEIGHT, 'wrong', false, null)).toBe(MAX_WEIGHT);
    expect(nextWeight(1, 'wrong', false, 6)).toBeCloseTo(2, 10);
    expect(nextWeight(1, 'wrong', false, 15)).toBeCloseTo(2, 10);
    expect(nextWeight(1, 'wrong', false, 16)).toBeCloseTo(3, 10);
  });

  it('clamps results to the minimum and maximum weights', () => {
    expect(nextWeight(MIN_WEIGHT, 'correct', false, 0)).toBe(MIN_WEIGHT);
    expect(nextWeight(MAX_WEIGHT, 'confusion', false, 1)).toBe(MAX_WEIGHT);
  });

  it('falls back to the default weight for invalid input', () => {
    expect(nextWeight(Number.NaN, 'correct', false, 0)).toBeCloseTo(
      DEFAULT_WEIGHT * 0.7,
      10,
    );
  });
});

describe('bumpWeight', () => {
  it('multiplies and clamps the weight', () => {
    expect(bumpWeight(1, 1.6)).toBeCloseTo(1.6, 10);
    expect(bumpWeight(0.1, 1.6)).toBe(MIN_WEIGHT);
    expect(bumpWeight(MAX_WEIGHT, 10)).toBe(MAX_WEIGHT);
    expect(bumpWeight(2, 0)).toBe(2);
    expect(bumpWeight(2, Number.NaN)).toBe(2);
  });
});

describe('pickWeighted', () => {
  it('returns null for an empty list', () => {
    expect(pickWeighted([], () => 1)).toBeNull();
  });

  it('is deterministic for a given seeded rng', () => {
    const items = ['a', 'b', 'c'];
    const weights: Record<string, number> = { a: 1, b: 2, c: 3 };
    const weightOf = (item: string) => weights[item] ?? 0;

    const first = seededRng(42);
    const second = seededRng(42);

    const firstSequence = Array.from({ length: 10 }, () =>
      pickWeighted(items, weightOf, first),
    );
    const secondSequence = Array.from({ length: 10 }, () =>
      pickWeighted(items, weightOf, second),
    );

    expect(firstSequence).toEqual(secondSequence);
  });

  it('selects based on cumulative weights', () => {
    const items = ['a', 'b'];
    const weightOf = (item: string) => (item === 'a' ? 3 : 1);

    expect(pickWeighted(items, weightOf, fixedRng(0))).toBe('a');
    expect(pickWeighted(items, weightOf, fixedRng(0.9))).toBe('b');
  });

  it('falls back to a uniform pick when all weights are zero', () => {
    const items = ['a', 'b', 'c'];

    expect(pickWeighted(items, () => 0, fixedRng(0))).toBe('a');
    expect(pickWeighted(items, () => 0, fixedRng(0.5))).toBe('b');
    expect(pickWeighted(items, () => 0, fixedRng(0.999))).toBe('c');
  });

  it('treats negative and invalid weights as zero', () => {
    const items = ['a', 'b'];
    const fromRng = fixedRng(0);

    expect(pickWeighted(items, (item) => (item === 'a' ? -5 : 2), fromRng)).toBe(
      'b',
    );
    expect(
      pickWeighted(items, (item) => (item === 'a' ? Number.NaN : 2), fromRng),
    ).toBe('b');
  });
});

describe('chooseNext', () => {
  it('returns null for an empty pool', () => {
    expect(chooseNext([], {}, undefined, fixedRng(0))).toBeNull();
  });

  it('avoids the immediately previous id when the pool has more than one item', () => {
    const pool = [mon(1), mon(2), mon(3)];

    const first = chooseNext(pool, {}, 2, fixedRng(0));
    expect(first?.id).toBe(1);

    const last = chooseNext(pool, {}, 2, fixedRng(0.999));
    expect(last?.id).toBe(3);
  });

  it('returns the only pool item even when it is the one to avoid', () => {
    expect(chooseNext([mon(5)], {}, 5, fixedRng(0))?.id).toBe(5);
  });

  it('applies per-id weights and defaults missing weights', () => {
    const pool = [mon(1), mon(2)];

    expect(chooseNext(pool, { 1: 0, 2: 5 }, undefined, fixedRng(0.5))?.id).toBe(
      2,
    );
    expect(chooseNext(pool, {}, undefined, fixedRng(0.5))?.id).toBe(2);
  });
});

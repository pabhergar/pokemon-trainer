import { describe, expect, it } from 'vitest';
import { scoreForDelta } from './scoring';

describe('scoreForDelta', () => {
  it('awards 100 points for an exact match', () => {
    expect(scoreForDelta(0)).toBe(100);
  });

  it('awards 50 points for an adjacent answer', () => {
    expect(scoreForDelta(1)).toBe(50);
  });

  it('awards 25 points for a delta between 2 and 5', () => {
    expect(scoreForDelta(2)).toBe(25);
    expect(scoreForDelta(5)).toBe(25);
  });

  it('awards 10 points for a delta between 6 and 15', () => {
    expect(scoreForDelta(6)).toBe(10);
    expect(scoreForDelta(15)).toBe(10);
  });

  it('awards 0 points for far, null and non-finite deltas', () => {
    expect(scoreForDelta(16)).toBe(0);
    expect(scoreForDelta(100)).toBe(0);
    expect(scoreForDelta(-1)).toBe(0);
    expect(scoreForDelta(null)).toBe(0);
    expect(scoreForDelta(Number.NaN)).toBe(0);
    expect(scoreForDelta(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

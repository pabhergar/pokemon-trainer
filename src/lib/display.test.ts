import { describe, expect, it } from 'vitest';
import { contextNeighborIds, formatDexId, formatRange } from './display';

describe('formatDexId', () => {
  it('pads national-dex ids to four digits with a hash', () => {
    expect(formatDexId(1)).toBe('#0001');
    expect(formatDexId(25)).toBe('#0025');
    expect(formatDexId(59)).toBe('#0059');
    expect(formatDexId(1025)).toBe('#1025');
  });

  it('keeps four-digit padding stable for fractional and invalid input', () => {
    expect(formatDexId(25.9)).toBe('#0025');
    expect(formatDexId(Number.NaN)).toBe('#0000');
    expect(formatDexId(Number.POSITIVE_INFINITY)).toBe('#0000');
  });
});

describe('contextNeighborIds', () => {
  it('clips the first dex entry to the available neighbours', () => {
    expect(contextNeighborIds(1)).toEqual([1, 2]);
  });

  it('returns previous, current and next for middle entries', () => {
    expect(contextNeighborIds(2)).toEqual([1, 2, 3]);
    expect(contextNeighborIds(59)).toEqual([58, 59, 60]);
    expect(contextNeighborIds(1024)).toEqual([1023, 1024, 1025]);
  });

  it('clips the last dex entry to the available neighbours', () => {
    expect(contextNeighborIds(1025)).toEqual([1024, 1025]);
  });

  it('returns an empty list for non-integer ids', () => {
    expect(contextNeighborIds(25.5)).toEqual([]);
    expect(contextNeighborIds(Number.NaN)).toEqual([]);
  });
});

describe('formatRange', () => {
  it('formats an inclusive range with padded endpoints', () => {
    expect(formatRange(1, 25)).toBe('#0001–#0025');
    expect(formatRange(59, 1025)).toBe('#0059–#1025');
  });
});

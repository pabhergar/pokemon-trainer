import { describe, expect, it } from 'vitest';
import { damerauLevenshtein, levenshtein } from './levenshtein';

describe('levenshtein', () => {
  it('returns 0 for identical strings', () => {
    expect(levenshtein('Pikachu', 'Pikachu')).toBe(0);
    expect(levenshtein('', '')).toBe(0);
  });

  it('counts insertions, deletions and substitutions', () => {
    expect(levenshtein('pikachu', 'pikachuu')).toBe(1);
    expect(levenshtein('pikachuu', 'pikachu')).toBe(1);
    expect(levenshtein('pikachu', 'pikachO')).toBe(1);
    expect(levenshtein('kitten', 'sitting')).toBe(3);
  });

  it('does not treat an adjacent transposition as one edit', () => {
    expect(levenshtein('ab', 'ba')).toBe(2);
    expect(levenshtein('pikachu', 'pikahcu')).toBe(2);
  });

  it('operates on Unicode code points', () => {
    expect(levenshtein('Flabébé', 'Flabebe')).toBe(2);
    expect(levenshtein('Nidoran♀', 'Nidoran♂')).toBe(1);
    expect(levenshtein('a🐭b', 'ab')).toBe(1);
  });

  it('handles empty inputs as the full length of the other string', () => {
    expect(levenshtein('', 'Pikachu')).toBe(7);
    expect(levenshtein('Pikachu', '')).toBe(7);
  });
});

describe('damerauLevenshtein', () => {
  it('treats an adjacent transposition as one edit', () => {
    expect(damerauLevenshtein('ab', 'ba')).toBe(1);
    expect(damerauLevenshtein('pikachu', 'pikahcu')).toBe(1);
  });

  it('matches classic edit costs for insertions, deletions and substitutions', () => {
    expect(damerauLevenshtein('pikachu', 'pikachuu')).toBe(1);
    expect(damerauLevenshtein('pikachuu', 'pikachu')).toBe(1);
    expect(damerauLevenshtein('kitten', 'sitting')).toBe(3);
    expect(damerauLevenshtein('Pikachu', 'Pikachu')).toBe(0);
  });

  it('operates on Unicode code points and empty strings', () => {
    expect(damerauLevenshtein('Flabébé', 'Flabebe')).toBe(2);
    expect(damerauLevenshtein('Nidoran♀', 'Nidoran♂')).toBe(1);
    expect(damerauLevenshtein('', 'Pikachu')).toBe(7);
    expect(damerauLevenshtein('Pikachu', '')).toBe(7);
  });
});

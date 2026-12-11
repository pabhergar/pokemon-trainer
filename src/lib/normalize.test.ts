import { describe, expect, it } from 'vitest';
import { normalizeName, parseDexNumber } from './normalize';

describe('normalizeName', () => {
  it('strips diacritics', () => {
    expect(normalizeName('Flabébé')).toBe('flabebe');
    expect(normalizeName('FLABÉBÉ')).toBe('flabebe');
  });

  it('drops dots, colons, hyphens and apostrophes', () => {
    expect(normalizeName('Mr. Mime')).toBe('mrmime');
    expect(normalizeName("Farfetch'd")).toBe('farfetchd');
    expect(normalizeName('Farfetch’d')).toBe('farfetchd');
    expect(normalizeName('Type: Null')).toBe('typenull');
    expect(normalizeName('Ho-Oh')).toBe('hooh');
    expect(normalizeName('Porygon-Z')).toBe('porygonz');
  });

  it('maps gender symbols and accepts the documented spellings', () => {
    expect(normalizeName('Nidoran♀')).toBe('nidoranf');
    expect(normalizeName('nidoran-f')).toBe('nidoranf');
    expect(normalizeName('nidoran f')).toBe('nidoranf');
    expect(normalizeName('Nidoran♂')).toBe('nidoranm');
    expect(normalizeName('nidoran-m')).toBe('nidoranm');
    expect(normalizeName('nidoran m')).toBe('nidoranm');
  });

  it('trims surrounding whitespace and collapses internal spaces', () => {
    expect(normalizeName('  Pikachu  ')).toBe('pikachu');
    expect(normalizeName('  Mr.   Mime  ')).toBe('mrmime');
    expect(normalizeName('Ho   Oh')).toBe('hooh');
  });

  it('returns an empty string for empty or punctuation-only input', () => {
    expect(normalizeName('')).toBe('');
    expect(normalizeName('   ')).toBe('');
    expect(normalizeName('...')).toBe('');
    expect(normalizeName(' - ')).toBe('');
  });
});

describe('parseDexNumber', () => {
  it('accepts plain numbers, hashes, leading zeros and surrounding whitespace', () => {
    expect(parseDexNumber('25')).toBe(25);
    expect(parseDexNumber('#25')).toBe(25);
    expect(parseDexNumber('#0025')).toBe(25);
    expect(parseDexNumber('0025')).toBe(25);
    expect(parseDexNumber('  25  ')).toBe(25);
    expect(parseDexNumber('\t#25\n')).toBe(25);
    expect(parseDexNumber('# 25')).toBe(25);
  });

  it('rejects non-numeric, partially numeric, signed and empty input', () => {
    expect(parseDexNumber('abc')).toBeNull();
    expect(parseDexNumber('25abc')).toBeNull();
    expect(parseDexNumber('-25')).toBeNull();
    expect(parseDexNumber('')).toBeNull();
    expect(parseDexNumber('   ')).toBeNull();
    expect(parseDexNumber('#')).toBeNull();
    expect(parseDexNumber('#abc')).toBeNull();
    expect(parseDexNumber('2.5')).toBeNull();
  });
});

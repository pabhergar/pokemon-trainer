import { describe, expect, it } from 'vitest';
import { POKEMON_NAMES } from '../data';
import type { PokemonName } from '../types';
import {
  evaluateAnswer,
  evaluateNameAnswer,
  evaluateNumberAnswer,
} from './matching';

function pokemon(id: number): PokemonName {
  const entry = POKEMON_NAMES.find((candidate) => candidate.id === id);
  if (!entry) {
    throw new Error(`Missing Pokémon #${id} in dataset`);
  }
  return entry;
}

const pikachu = pokemon(25);
const raichu = pokemon(26);
const eevee = pokemon(133);
const mankey = pokemon(56);
const mew = pokemon(151);
const arcanine = pokemon(59);

describe('evaluateNameAnswer', () => {
  it('accepts an exact name regardless of case and punctuation', () => {
    expect(evaluateNameAnswer('Pikachu', pikachu, POKEMON_NAMES)).toEqual({
      outcome: 'correct',
      delta: 0,
      matchedId: 25,
      typoDistance: 0,
    });
    expect(
      evaluateNameAnswer('  pikachu  ', pikachu, POKEMON_NAMES).outcome,
    ).toBe('correct');
    expect(
      evaluateNameAnswer('Mr. Mime', pokemon(122), POKEMON_NAMES).outcome,
    ).toBe('correct');
    expect(
      evaluateNameAnswer('Flabebe', pokemon(669), POKEMON_NAMES).outcome,
    ).toBe('correct');
  });

  it('always treats the exact name of another Pokémon as a confusion (acceptance criterion 4)', () => {
    expect(evaluateNameAnswer('Pikachu', raichu, POKEMON_NAMES)).toEqual({
      outcome: 'confusion',
      delta: 1,
      matchedId: 25,
      typoDistance: null,
    });
    expect(evaluateNameAnswer('Raichu', pikachu, POKEMON_NAMES)).toEqual({
      outcome: 'confusion',
      delta: 1,
      matchedId: 26,
      typoDistance: null,
    });
    expect(
      evaluateNameAnswer('Arcanine', pokemon(58), POKEMON_NAMES),
    ).toMatchObject({ outcome: 'confusion', delta: 1, matchedId: 59 });
  });

  it('accepts one typo for 4-6 character names and two for names of 7+', () => {
    expect(evaluateNameAnswer('Eevae', eevee, POKEMON_NAMES)).toMatchObject({
      outcome: 'correct-typo',
      delta: 0,
      matchedId: 133,
      typoDistance: 1,
    });
    expect(evaluateNameAnswer('Mankee', mankey, POKEMON_NAMES)).toMatchObject({
      outcome: 'correct-typo',
      typoDistance: 1,
    });
    expect(
      evaluateNameAnswer('Pikachoo', pikachu, POKEMON_NAMES),
    ).toMatchObject({
      outcome: 'correct-typo',
      delta: 0,
      matchedId: 25,
      typoDistance: 2,
    });
  });

  it('rejects names of three characters or fewer even with a one-letter typo', () => {
    expect(evaluateNameAnswer('Meww', mew, POKEMON_NAMES)).toEqual({
      outcome: 'wrong',
      delta: null,
      matchedId: null,
      typoDistance: null,
    });
  });

  it('rejects a two-letter typo on a six-letter name', () => {
    expect(evaluateNameAnswer('Monkee', mankey, POKEMON_NAMES)).toEqual({
      outcome: 'wrong',
      delta: null,
      matchedId: null,
      typoDistance: null,
    });
  });

  it('does not accept another Pokémon name with one extra letter as a typo', () => {
    expect(evaluateNameAnswer('Raichux', pikachu, POKEMON_NAMES)).toEqual({
      outcome: 'confusion',
      delta: 1,
      matchedId: 26,
      typoDistance: null,
    });
  });

  it('prefers the nearest other Pokémon when it is closer than the expected one', () => {
    expect(evaluateNameAnswer('Riachu', pikachu, POKEMON_NAMES)).toEqual({
      outcome: 'confusion',
      delta: 1,
      matchedId: 26,
      typoDistance: null,
    });
  });

  it('returns wrong for empty or unrecognizable input', () => {
    expect(evaluateNameAnswer('', pikachu, POKEMON_NAMES)).toEqual({
      outcome: 'wrong',
      delta: null,
      matchedId: null,
      typoDistance: null,
    });
    expect(evaluateNameAnswer('   ', pikachu, POKEMON_NAMES).outcome).toBe(
      'wrong',
    );
    expect(evaluateNameAnswer('???', pikachu, POKEMON_NAMES).outcome).toBe(
      'wrong',
    );
    expect(evaluateNameAnswer('25', pikachu, POKEMON_NAMES).outcome).toBe(
      'wrong',
    );
  });
});

describe('evaluateNumberAnswer', () => {
  it('accepts the exact dex id, with leading zeros and hash', () => {
    expect(evaluateNumberAnswer('25', pikachu)).toEqual({
      outcome: 'correct',
      delta: 0,
      matchedId: 25,
      typoDistance: 0,
    });
    expect(evaluateNumberAnswer('#25', pikachu).outcome).toBe('correct');
    expect(evaluateNumberAnswer('#0025', pikachu).outcome).toBe('correct');
    expect(evaluateNumberAnswer(' 25 ', pikachu).outcome).toBe('correct');
  });

  it('treats a different valid dex id as a confusion with its delta', () => {
    expect(evaluateNumberAnswer('26', pikachu)).toEqual({
      outcome: 'confusion',
      delta: 1,
      matchedId: 26,
      typoDistance: null,
    });
    expect(evaluateNumberAnswer('30', pikachu)).toMatchObject({
      outcome: 'confusion',
      delta: 5,
      matchedId: 30,
    });
    expect(evaluateNumberAnswer('59', pikachu)).toMatchObject({
      outcome: 'confusion',
      delta: 34,
      matchedId: arcanine.id,
    });
  });

  it('rejects zero, out-of-range and invalid input as wrong', () => {
    for (const input of ['0', '1026', '9999', 'abc', '25abc', '-25', '']) {
      expect(evaluateNumberAnswer(input, pikachu)).toEqual({
        outcome: 'wrong',
        delta: null,
        matchedId: null,
        typoDistance: null,
      });
    }
  });
});

describe('evaluateAnswer', () => {
  it('dispatches on the prompt direction', () => {
    expect(
      evaluateAnswer('number-to-name', 'Pikachu', pikachu, POKEMON_NAMES),
    ).toMatchObject({ outcome: 'correct' });
    expect(
      evaluateAnswer('name-to-number', '25', pikachu, POKEMON_NAMES),
    ).toMatchObject({ outcome: 'correct' });
  });

  it('uses the direction to decide whether numeric or text input is meaningful', () => {
    expect(
      evaluateAnswer('number-to-name', '25', pikachu, POKEMON_NAMES).outcome,
    ).toBe('wrong');
    expect(
      evaluateAnswer('name-to-number', 'Pikachu', pikachu, POKEMON_NAMES)
        .outcome,
    ).toBe('wrong');
    expect(
      evaluateAnswer('number-to-name', 'Raichu', pikachu, POKEMON_NAMES),
    ).toMatchObject({ outcome: 'confusion', delta: 1, matchedId: 26 });
    expect(
      evaluateAnswer('name-to-number', '26', pikachu, POKEMON_NAMES),
    ).toMatchObject({ outcome: 'confusion', delta: 1, matchedId: 26 });
  });
});

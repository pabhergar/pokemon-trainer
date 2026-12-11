import {
  MAX_DEX_ID,
  type Direction,
  type MatchResult,
  type PokemonName,
} from '../types';
import { damerauLevenshtein } from './levenshtein';
import { normalizeName, parseDexNumber } from './normalize';

/** Highest fuzzy distance ever considered for "another Pokémon" matching. */
const MAX_FUZZY_DISTANCE = 2;

interface NormalizedPokemon {
  pokemon: PokemonName;
  normalized: string;
}

/**
 * Normalized-name cache keyed by the array instance. The name list is
 * immutable in practice (`POKEMON_NAMES`), so this avoids re-normalizing all
 * 1025 entries on every answer while staying a pure lookup for a given input.
 */
const normalizedCache = new WeakMap<readonly PokemonName[], NormalizedPokemon[]>();

function normalizeAll(allNames: readonly PokemonName[]): NormalizedPokemon[] {
  const cached = normalizedCache.get(allNames);
  if (cached) return cached;

  const computed = allNames.map((pokemon) => ({
    pokemon,
    normalized: normalizeName(pokemon.name),
  }));
  normalizedCache.set(allNames, computed);
  return computed;
}

function wrongResult(): MatchResult {
  return { outcome: 'wrong', delta: null, matchedId: null, typoDistance: null };
}

function confusionResult(matchedId: number, expectedId: number): MatchResult {
  return {
    outcome: 'confusion',
    delta: Math.abs(matchedId - expectedId),
    matchedId,
    typoDistance: null,
  };
}

/** Allowed typo distance based on the normalized expected-name length. */
function allowedDistance(normalizedLength: number): number {
  if (normalizedLength <= 3) return 0;
  if (normalizedLength <= 6) return 1;
  return 2;
}

function findExactOther(
  normalizedInput: string,
  expected: PokemonName,
  entries: NormalizedPokemon[],
): PokemonName | null {
  let best: PokemonName | null = null;
  for (const entry of entries) {
    if (entry.pokemon.id === expected.id) continue;
    if (entry.normalized !== normalizedInput) continue;
    if (
      best === null ||
      Math.abs(entry.pokemon.id - expected.id) < Math.abs(best.id - expected.id)
    ) {
      best = entry.pokemon;
    }
  }
  return best;
}

interface NearestOther {
  pokemon: PokemonName;
  distance: number;
}

function findNearestOther(
  normalizedInput: string,
  expectedId: number,
  entries: NormalizedPokemon[],
): NearestOther | null {
  let best: NearestOther | null = null;

  for (const entry of entries) {
    if (entry.pokemon.id === expectedId) continue;

    const lengthDifference = Math.abs(
      entry.normalized.length - normalizedInput.length,
    );
    if (lengthDifference > MAX_FUZZY_DISTANCE) continue;

    const distance = damerauLevenshtein(normalizedInput, entry.normalized);
    if (distance > MAX_FUZZY_DISTANCE) continue;

    if (
      best === null ||
      distance < best.distance ||
      (distance === best.distance &&
        Math.abs(entry.pokemon.id - expectedId) <
          Math.abs(best.pokemon.id - expectedId))
    ) {
      best = { pokemon: entry.pokemon, distance };
    }
  }

  return best;
}

/**
 * Evaluates a `number -> name` answer against the expected Pokémon.
 *
 * Priority order: exact expected match, exact match to a different Pokémon
 * (always a confusion, never a typo), nearest fuzzy different Pokémon, then
 * fuzzy tolerance for the expected name.
 */
export function evaluateNameAnswer(
  input: string,
  expected: PokemonName,
  allNames: PokemonName[],
): MatchResult {
  const normalizedInput = normalizeName(input);
  if (normalizedInput.length === 0) {
    return wrongResult();
  }

  const normalizedExpected = normalizeName(expected.name);
  if (normalizedInput === normalizedExpected) {
    return {
      outcome: 'correct',
      delta: 0,
      matchedId: expected.id,
      typoDistance: 0,
    };
  }

  const entries = normalizeAll(allNames);

  const exactOther = findExactOther(normalizedInput, expected, entries);
  if (exactOther !== null) {
    return confusionResult(exactOther.id, expected.id);
  }

  const expectedDistance = damerauLevenshtein(
    normalizedInput,
    normalizedExpected,
  );
  const nearestOther = findNearestOther(normalizedInput, expected.id, entries);

  if (
    nearestOther !== null &&
    nearestOther.distance < expectedDistance &&
    nearestOther.distance <= MAX_FUZZY_DISTANCE
  ) {
    return confusionResult(nearestOther.pokemon.id, expected.id);
  }

  const allowed = allowedDistance(normalizedExpected.length);
  if (expectedDistance <= allowed) {
    return {
      outcome: 'correct-typo',
      delta: 0,
      matchedId: expected.id,
      typoDistance: expectedDistance,
    };
  }

  return wrongResult();
}

/**
 * Evaluates a `name -> number` answer. Parsed numbers outside 1..1025 are
 * treated as unrecognizable input.
 */
export function evaluateNumberAnswer(
  input: string,
  expected: PokemonName,
): MatchResult {
  const parsed = parseDexNumber(input);
  if (parsed === null || parsed < 1 || parsed > MAX_DEX_ID) {
    return wrongResult();
  }

  if (parsed === expected.id) {
    return {
      outcome: 'correct',
      delta: 0,
      matchedId: expected.id,
      typoDistance: 0,
    };
  }

  return confusionResult(parsed, expected.id);
}

/** Dispatches evaluation based on the current prompt direction. */
export function evaluateAnswer(
  direction: Direction,
  input: string,
  expected: PokemonName,
  allNames: PokemonName[],
): MatchResult {
  return direction === 'number-to-name'
    ? evaluateNameAnswer(input, expected, allNames)
    : evaluateNumberAnswer(input, expected);
}

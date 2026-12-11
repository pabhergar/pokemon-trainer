import type { Pokemon, PokemonName } from '../types';
import namesData from './names.json';

/** All Pokémon names ordered by national-dex id. */
export const POKEMON_NAMES: PokemonName[] = namesData;

/** O(1) lookup of a Pokémon name/kind by national-dex id. */
export const nameIndex: ReadonlyMap<number, PokemonName> = new Map(
  POKEMON_NAMES.map((pokemon) => [pokemon.id, pokemon]),
);

/** Returns the name entry for a national-dex id, if it exists. */
export function getPokemonName(id: number): PokemonName | undefined {
  return nameIndex.get(id);
}

type GenerationModule = { default: Pokemon[] };

const generationLoaders: Readonly<Record<number, () => Promise<GenerationModule>>> = {
  1: () => import('./gen1.json'),
  2: () => import('./gen2.json'),
  3: () => import('./gen3.json'),
  4: () => import('./gen4.json'),
  5: () => import('./gen5.json'),
  6: () => import('./gen6.json'),
  7: () => import('./gen7.json'),
  8: () => import('./gen8.json'),
  9: () => import('./gen9.json'),
};

const generationCache = new Map<number, Pokemon[]>();

/**
 * Lazy-loads one generation chunk (sprite data included) and caches it.
 * Resolves to the same array instance on repeat calls.
 */
export async function loadGeneration(gen: number): Promise<Pokemon[]> {
  const cached = generationCache.get(gen);
  if (cached) {
    return cached;
  }

  const loader = generationLoaders[gen];
  if (!loader) {
    throw new Error(`Unknown generation: ${gen}. Expected 1-9.`);
  }

  const module = await loader();
  const pokemon = module.default;
  generationCache.set(gen, pokemon);
  return pokemon;
}

/** Loads several generations in parallel, preserving the requested order. */
export async function loadGenerations(gens: number[]): Promise<Pokemon[]> {
  const chunks = await Promise.all(gens.map((gen) => loadGeneration(gen)));
  return chunks.flat();
}

/** Loads every generation (#0001-#1025). */
export async function loadAllGenerations(): Promise<Pokemon[]> {
  return loadGenerations([1, 2, 3, 4, 5, 6, 7, 8, 9]);
}

/** Builds an id -> Pokémon map for a loaded chunk. */
export function indexById(pokemon: Pokemon[]): Map<number, Pokemon> {
  return new Map(pokemon.map((entry) => [entry.id, entry]));
}

import { beforeAll, describe, expect, it } from 'vitest';
import type { Pokemon, PokemonName } from '../types';
import { GENERATIONS, generationForId } from './generations';
import { POKEMON_NAMES, loadGeneration } from './index';

const EXPECTED_COUNTS = [151, 100, 135, 107, 156, 72, 88, 96, 120];
const PNG_PREFIX = 'data:image/png;base64,';

function nameById(id: number): PokemonName | undefined {
  return POKEMON_NAMES.find((pokemon) => pokemon.id === id);
}

describe('POKEMON_NAMES', () => {
  it('contains all 1025 national-dex entries sorted with unique ids', () => {
    expect(POKEMON_NAMES).toHaveLength(1025);

    const ids = POKEMON_NAMES.map((pokemon) => pokemon.id);
    expect(ids).toEqual(Array.from({ length: 1025 }, (_, index) => index + 1));
    expect(new Set(ids).size).toBe(1025);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
  });

  it('matches the official sample names', () => {
    expect(nameById(25)).toEqual({
      id: 25,
      name: 'Pikachu',
      generation: 1,
    });
    expect(nameById(59)?.name).toBe('Arcanine');
    expect(nameById(122)?.name).toBe('Mr. Mime');
    expect(nameById(29)?.name).toBe('Nidoran♀');
    expect(nameById(669)?.name).toBe('Flabébé');
    expect(nameById(772)?.name).toBe('Type: Null');
    expect(nameById(250)?.name).toBe('Ho-Oh');
  });

  it('has the official per-generation counts', () => {
    expect(GENERATIONS.map((generation) => generation.count)).toEqual(
      EXPECTED_COUNTS,
    );

    const grouped = new Array<number>(9).fill(0);
    for (const pokemon of POKEMON_NAMES) {
      grouped[pokemon.generation - 1] += 1;
    }
    expect(grouped).toEqual(EXPECTED_COUNTS);
  });
});

describe('generation chunks', () => {
  const chunks = new Map<number, Pokemon[]>();

  beforeAll(async () => {
    for (let gen = 1; gen <= 9; gen += 1) {
      chunks.set(gen, await loadGeneration(gen));
    }
  });

  it('loads each generation with the expected ids and embedded PNG sprites', () => {
    for (let gen = 1; gen <= 9; gen += 1) {
      const chunk = chunks.get(gen);
      expect(chunk).toBeDefined();
      if (!chunk) continue;

      expect(chunk).toHaveLength(EXPECTED_COUNTS[gen - 1]);
      expect(chunk[0].id).toBe(GENERATIONS[gen - 1].startId);
      expect(chunk[chunk.length - 1].id).toBe(GENERATIONS[gen - 1].endId);

      for (const pokemon of chunk) {
        expect(pokemon.generation).toBe(gen);
        expect(pokemon.generation).toBe(generationForId(pokemon.id)?.gen);
        expect(pokemon.sprite.startsWith(PNG_PREFIX)).toBe(true);
        expect(pokemon.sprite.length).toBeGreaterThan(PNG_PREFIX.length);
      }
    }
  });

  it('covers the full name list exactly', () => {
    const all = [...chunks.values()].flat();
    expect(all).toHaveLength(1025);
    expect(all.map((pokemon) => pokemon.id)).toEqual(
      POKEMON_NAMES.map((pokemon) => pokemon.id),
    );
    expect(all.map((pokemon) => pokemon.name)).toEqual(
      POKEMON_NAMES.map((pokemon) => pokemon.name),
    );
  });

  it('returns the cached array instance on repeat loads', async () => {
    for (let gen = 1; gen <= 9; gen += 1) {
      await expect(loadGeneration(gen)).resolves.toBe(chunks.get(gen));
    }
  });

  it('rejects an unknown generation', async () => {
    await expect(loadGeneration(10)).rejects.toThrow(
      'Unknown generation: 10. Expected 1-9.',
    );
  });
});

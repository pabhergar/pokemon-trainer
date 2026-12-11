export interface Generation {
  gen: number;
  label: string;
  startId: number;
  endId: number;
  count: number;
}

/**
 * Official national-dex generations (Pokémon #0001-#1025).
 * Labels are kept in Spanish; Pokémon display names stay in English.
 */
export const GENERATIONS: readonly Generation[] = [
  { gen: 1, label: 'Generación 1', startId: 1, endId: 151, count: 151 },
  { gen: 2, label: 'Generación 2', startId: 152, endId: 251, count: 100 },
  { gen: 3, label: 'Generación 3', startId: 252, endId: 386, count: 135 },
  { gen: 4, label: 'Generación 4', startId: 387, endId: 493, count: 107 },
  { gen: 5, label: 'Generación 5', startId: 494, endId: 649, count: 156 },
  { gen: 6, label: 'Generación 6', startId: 650, endId: 721, count: 72 },
  { gen: 7, label: 'Generación 7', startId: 722, endId: 809, count: 88 },
  { gen: 8, label: 'Generación 8', startId: 810, endId: 905, count: 96 },
  { gen: 9, label: 'Generación 9', startId: 906, endId: 1025, count: 120 },
];

const GENERATION_BY_ID: readonly Generation[] = (() => {
  const byId: Generation[] = new Array(1026);
  for (const generation of GENERATIONS) {
    for (let id = generation.startId; id <= generation.endId; id += 1) {
      byId[id] = generation;
    }
  }
  return byId;
})();

/**
 * Returns the generation metadata for a national-dex id, or `undefined`
 * when the id falls outside #0001-#1025.
 */
export function generationForId(id: number): Generation | undefined {
  if (!Number.isInteger(id) || id < 1 || id > 1025) {
    return undefined;
  }
  return GENERATION_BY_ID[id];
}

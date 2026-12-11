import { MAX_DEX_ID } from '../types';

/** Formats a national-dex id as a zero-padded terminal label: `25` -> `#0025`. */
export function formatDexId(id: number): string {
  const value = Number.isFinite(id) ? Math.trunc(id) : 0;
  return `#${String(value).padStart(4, '0')}`;
}

/**
 * Returns the ids immediately around `id` (previous, current, next), clipped to
 * the bundled national dex (#0001-#1025).
 */
export function contextNeighborIds(id: number): number[] {
  if (!Number.isInteger(id)) {
    return [];
  }
  return [id - 1, id, id + 1].filter(
    (neighborId) => neighborId >= 1 && neighborId <= MAX_DEX_ID,
  );
}

/** Formats an inclusive id range: `(1, 10)` -> `#0001–#0010`. */
export function formatRange(from: number, to: number): string {
  return `${formatDexId(from)}–${formatDexId(to)}`;
}

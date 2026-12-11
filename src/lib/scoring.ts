/**
 * Points awarded for a Pokédex distance between the answer and the target.
 * Mirrors the proximity scale in the specification.
 */
export function scoreForDelta(delta: number | null): number {
  if (delta === null || !Number.isFinite(delta)) return 0;
  if (delta === 0) return 100;
  if (delta === 1) return 50;
  if (delta >= 2 && delta <= 5) return 25;
  if (delta >= 6 && delta <= 15) return 10;
  return 0;
}

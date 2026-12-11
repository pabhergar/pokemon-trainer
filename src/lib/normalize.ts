/**
 * Normalizes a Pokémon name for comparison.
 *
 * Steps: lowercase, trim, decompose with NFD and strip combining diacritics,
 * map the gender symbols to `f`/`m`, then keep only Unicode letters and digits.
 * Spaces, apostrophes, dots, hyphens, colons and other punctuation are dropped.
 */
export function normalizeName(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/♀/g, 'f')
    .replace(/♂/g, 'm')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/**
 * Parses a national-dex number from user input.
 *
 * Accepts an optional leading `#`, surrounding whitespace, leading zeros and
 * ASCII digits only (`25`, `#25`, `#0025`). Returns `null` for anything else.
 * Range validation (1..1025) is intentionally left to the matching layer.
 */
export function parseDexNumber(input: string): number | null {
  let value = input.trim();
  if (value.startsWith('#')) {
    value = value.slice(1).trim();
  }
  if (!/^[0-9]+$/.test(value)) {
    return null;
  }
  return Number.parseInt(value, 10);
}

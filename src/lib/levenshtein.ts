/**
 * Classic Levenshtein edit distance over Unicode code points.
 * Uses an iterative two-row dynamic program with no dependencies.
 */
export function levenshtein(a: string, b: string): number {
  const source = [...a];
  const target = [...b];

  if (source.length === 0) return target.length;
  if (target.length === 0) return source.length;

  let previous = new Array<number>(target.length + 1);
  let current = new Array<number>(target.length + 1);

  for (let column = 0; column <= target.length; column += 1) {
    previous[column] = column;
  }

  for (let row = 1; row <= source.length; row += 1) {
    current[0] = row;
    for (let column = 1; column <= target.length; column += 1) {
      const substitutionCost = source[row - 1] === target[column - 1] ? 0 : 1;
      current[column] = Math.min(
        previous[column] + 1,
        current[column - 1] + 1,
        previous[column - 1] + substitutionCost,
      );
    }
    [previous, current] = [current, previous];
  }

  return previous[target.length];
}

/**
 * Optimal String Alignment distance (Damerau-Levenshtein variant) over
 * Unicode code points: insertions, deletions, substitutions and adjacent
 * transpositions all cost 1.
 */
export function damerauLevenshtein(a: string, b: string): number {
  const source = [...a];
  const target = [...b];

  if (source.length === 0) return target.length;
  if (target.length === 0) return source.length;

  const rows = source.length + 1;
  const columns = target.length + 1;
  const matrix: number[][] = Array.from({ length: rows }, () =>
    new Array<number>(columns).fill(0),
  );

  for (let row = 0; row < rows; row += 1) matrix[row][0] = row;
  for (let column = 0; column < columns; column += 1) matrix[0][column] = column;

  for (let row = 1; row < rows; row += 1) {
    for (let column = 1; column < columns; column += 1) {
      const substitutionCost = source[row - 1] === target[column - 1] ? 0 : 1;
      let value = Math.min(
        matrix[row - 1][column] + 1,
        matrix[row][column - 1] + 1,
        matrix[row - 1][column - 1] + substitutionCost,
      );

      const isTransposition =
        row > 1 &&
        column > 1 &&
        source[row - 1] === target[column - 2] &&
        source[row - 2] === target[column - 1];

      if (isTransposition) {
        value = Math.min(value, matrix[row - 2][column - 2] + 1);
      }

      matrix[row][column] = value;
    }
  }

  return matrix[source.length][target.length];
}

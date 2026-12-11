import type { AppState, Direction, Outcome, PokemonProgress } from '../types';

export type MasteryStatus = 'unpracticed' | 'weak' | 'partial' | 'mastered';

const DIRECTIONS: readonly Direction[] = ['number-to-name', 'name-to-number'];

function isCorrectOutcome(outcome: Outcome | null | undefined): boolean {
  return outcome === 'correct' || outcome === 'correct-typo';
}

function isFastCorrectInDirection(
  progress: PokemonProgress,
  direction: Direction,
): boolean {
  if ((progress.fastCorrectByDirection?.[direction] ?? 0) > 0) {
    return true;
  }
  return (
    progress.lastReactionSlowByDirection?.[direction] === false &&
    isCorrectOutcome(progress.lastOutcomeByDirection?.[direction])
  );
}

/**
 * Classifies one Pokémon's mastery.
 *
 * - `unpracticed`: never seen.
 * - `mastered`: last answer was correct/fast in both directions.
 * - `partial`: at least one fast-correct direction.
 * - `weak`: seen but neither fast-correct nor mastered.
 */
export function masteryStatus(
  progress: PokemonProgress | undefined,
): MasteryStatus {
  if (!progress || !(progress.seen > 0)) {
    return 'unpracticed';
  }

  const mastered = DIRECTIONS.every(
    (direction) =>
      progress.lastReactionSlowByDirection?.[direction] === false &&
      isCorrectOutcome(progress.lastOutcomeByDirection?.[direction]),
  );
  if (mastered) {
    return 'mastered';
  }

  const partial = DIRECTIONS.some((direction) =>
    isFastCorrectInDirection(progress, direction),
  );
  return partial ? 'partial' : 'weak';
}

export interface ConfusionEntry {
  pokemonId: number;
  confusedWithId: number;
  count: number;
}

export interface PokemonStats {
  totalAttempts: number;
  practicedCount: number;
  masteredCount: number;
  masteredPercent: number;
  accuracy: number;
  averageReactionMs: number | null;
  averageWritingMs: number | null;
  topConfusions: ConfusionEntry[];
  score: number;
}

/**
 * Flattens the per-Pokémon confusion counters into a sorted top list.
 * Sorted by count (desc), then ids for deterministic ties.
 */
export function getTopConfusions(
  progress: Record<number, PokemonProgress>,
  limit = 5,
): ConfusionEntry[] {
  const entries: ConfusionEntry[] = [];

  for (const [key, value] of Object.entries(progress)) {
    const pokemonId = Number(key);
    if (!Number.isInteger(pokemonId) || !value.confusions) continue;

    for (const [confusedKey, count] of Object.entries(value.confusions)) {
      const confusedWithId = Number(confusedKey);
      if (!Number.isInteger(confusedWithId) || !(count > 0)) continue;
      entries.push({ pokemonId, confusedWithId, count });
    }
  }

  entries.sort(
    (a, b) =>
      b.count - a.count ||
      a.pokemonId - b.pokemonId ||
      a.confusedWithId - b.confusedWithId,
  );

  return limit >= 0 ? entries.slice(0, limit) : entries;
}

/**
 * Computes aggregate session statistics from the stored progress and score.
 * `accuracy` is a 0..1 ratio; `masteredPercent` is 0..100. Averages are `null`
 * when no sample exists.
 */
export function computeStats(
  state: AppState,
  totalPokemon = 1025,
  confusionLimit = 5,
): PokemonStats {
  let totalAttempts = 0;
  let correctAttempts = 0;
  let practicedCount = 0;
  let masteredCount = 0;
  let reactionCount = 0;
  let reactionTotalMs = 0;
  let writingCount = 0;
  let writingTotalMs = 0;

  for (const progress of Object.values(state.progress)) {
    const seen = Number.isFinite(progress.seen) ? progress.seen : 0;
    totalAttempts += seen;
    correctAttempts += Number.isFinite(progress.correct)
      ? progress.correct
      : 0;

    if (seen > 0) practicedCount += 1;
    if (masteryStatus(progress) === 'mastered') masteredCount += 1;

    reactionCount += Number.isFinite(progress.reactionCount)
      ? progress.reactionCount
      : 0;
    reactionTotalMs += Number.isFinite(progress.reactionTotalMs)
      ? progress.reactionTotalMs
      : 0;
    writingCount += Number.isFinite(progress.writingCount)
      ? progress.writingCount
      : 0;
    writingTotalMs += Number.isFinite(progress.writingTotalMs)
      ? progress.writingTotalMs
      : 0;
  }

  const masteredPercent =
    totalPokemon > 0 ? (masteredCount / totalPokemon) * 100 : 0;
  const accuracy =
    totalAttempts > 0 ? correctAttempts / totalAttempts : 0;

  return {
    totalAttempts,
    practicedCount,
    masteredCount,
    masteredPercent,
    accuracy,
    averageReactionMs:
      reactionCount > 0 ? reactionTotalMs / reactionCount : null,
    averageWritingMs:
      writingCount > 0 ? writingTotalMs / writingCount : null,
    topConfusions: getTopConfusions(state.progress, confusionLimit),
    score: Number.isFinite(state.score) ? state.score : 0,
  };
}

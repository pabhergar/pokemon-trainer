import { GENERATIONS } from '../data/generations';
import type { Direction, Outcome, PokemonProgress } from '../types';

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
 * Classifies one Pokémon's mastery inside the current session.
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

export interface StatsSummary {
  poolSize: number;
  practicedCount: number;
  masteredCount: number;
  masteredPercent: number;
  accuracy: number;
  averageReactionMs: number | null;
  averageWritingMs: number | null;
  totalAttempts: number;
  topConfusions: ConfusionEntry[];
}

function uniquePoolIds(poolIds: readonly number[]): number[] {
  const unique = new Set<number>();
  for (const id of poolIds) {
    if (Number.isInteger(id) && id > 0) {
      unique.add(id);
    }
  }
  return [...unique];
}

/**
 * Flattens the per-Pokémon confusion counters into a sorted top list.
 *
 * Only entries whose source (the expected Pokémon that was being asked) belongs
 * to the session pool are kept. The confused-with Pokémon may live outside the
 * pool, so it is not filtered by membership.
 */
export function getTopConfusions(
  progress: Record<number, PokemonProgress>,
  poolIds: readonly number[],
  limit = 5,
): ConfusionEntry[] {
  const inPool = new Set(uniquePoolIds(poolIds));
  const entries: ConfusionEntry[] = [];

  for (const [key, value] of Object.entries(progress)) {
    const pokemonId = Number(key);
    if (!inPool.has(pokemonId) || !value.confusions) continue;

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
 * Computes aggregate session statistics for a pool of Pokémon ids.
 * `accuracy` is a 0..1 ratio; `masteredPercent` is 0..100. Averages are `null`
 * when no sample exists.
 */
export function computeStats(
  progress: Record<number, PokemonProgress>,
  poolIds: readonly number[],
  limit = 5,
): StatsSummary {
  const ids = uniquePoolIds(poolIds);
  let totalAttempts = 0;
  let correctAttempts = 0;
  let practicedCount = 0;
  let masteredCount = 0;
  let reactionCount = 0;
  let reactionTotalMs = 0;
  let writingCount = 0;
  let writingTotalMs = 0;

  for (const id of ids) {
    const entry = progress[id];
    if (!entry) continue;

    const seen = Number.isFinite(entry.seen) ? entry.seen : 0;
    totalAttempts += seen;
    correctAttempts += Number.isFinite(entry.correct) ? entry.correct : 0;

    if (seen > 0) practicedCount += 1;
    if (masteryStatus(entry) === 'mastered') masteredCount += 1;

    reactionCount += Number.isFinite(entry.reactionCount)
      ? entry.reactionCount
      : 0;
    reactionTotalMs += Number.isFinite(entry.reactionTotalMs)
      ? entry.reactionTotalMs
      : 0;
    writingCount += Number.isFinite(entry.writingCount)
      ? entry.writingCount
      : 0;
    writingTotalMs += Number.isFinite(entry.writingTotalMs)
      ? entry.writingTotalMs
      : 0;
  }

  return {
    poolSize: ids.length,
    practicedCount,
    masteredCount,
    masteredPercent:
      ids.length > 0 ? (masteredCount / ids.length) * 100 : 0,
    accuracy: totalAttempts > 0 ? correctAttempts / totalAttempts : 0,
    averageReactionMs:
      reactionCount > 0 ? reactionTotalMs / reactionCount : null,
    averageWritingMs:
      writingCount > 0 ? writingTotalMs / writingCount : null,
    totalAttempts,
    topConfusions: getTopConfusions(progress, ids, limit),
  };
}

export interface GenerationBreakdownEntry {
  generation: number;
  label: string;
  stats: StatsSummary;
}

/**
 * Computes one pool-scoped summary per selected generation. Generations are
 * normalized to valid ids, unique and sorted.
 */
export function computeGenerationBreakdown(
  progress: Record<number, PokemonProgress>,
  generations: readonly number[],
): GenerationBreakdownEntry[] {
  const unique = new Set<number>();
  for (const generation of generations) {
    if (
      Number.isInteger(generation) &&
      generation >= 1 &&
      generation <= 9
    ) {
      unique.add(generation);
    }
  }

  const selected = [...unique].sort((a, b) => a - b);
  const entries: GenerationBreakdownEntry[] = [];

  for (const generationId of selected) {
    const metadata = GENERATIONS.find((entry) => entry.gen === generationId);
    if (!metadata) continue;

    const ids: number[] = [];
    for (let id = metadata.startId; id <= metadata.endId; id += 1) {
      ids.push(id);
    }

    entries.push({
      generation: generationId,
      label: metadata.label,
      stats: computeStats(progress, ids),
    });
  }

  return entries;
}

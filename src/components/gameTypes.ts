import type { Attempt, Direction, PokemonName } from '../types';

/** One prompt shown to the user. */
export interface TrainingQuestion {
  token: number;
  target: PokemonName;
  direction: Direction;
  series?: SequentialSeriesState;
}

/** Live position inside a sequential-mode series. */
export interface SequentialSeriesState {
  ids: number[];
  /** Zero-based position of the current question inside `ids`. */
  index: number;
}

/** Immutable snapshot of one answer waiting for the next prompt. */
export interface FeedbackState {
  attempt: Attempt;
  target: PokemonName;
  direction: Direction;
  /** Writing limit used for this attempt, kept so the frozen bar cannot drift. */
  writingLimitMs: number;
  /** The user gave up with "No lo sé"; timing is not shown as a real sample. */
  skipped: boolean;
}

/** Per-session counters derived from the attempts submitted since starting. */
export interface SessionTotals {
  attempts: number;
  correct: number;
  reactionTotalMs: number;
  reactionCount: number;
  points: number;
}

/** Performance timestamps used by the dual timer. */
export interface TimingSnapshot {
  questionStartedAt: number | null;
  reactionEndAt: number | null;
  writingStartAt: number | null;
  writingEndAt: number | null;
}

export const EMPTY_TIMING: TimingSnapshot = {
  questionStartedAt: null,
  reactionEndAt: null,
  writingStartAt: null,
  writingEndAt: null,
};

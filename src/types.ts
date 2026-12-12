export interface PokemonName {
  id: number;
  name: string;
  generation: number;
}

export interface Pokemon extends PokemonName {
  /** Embedded sprite as a `data:image/png;base64,...` URI. */
  sprite: string;
}

/** Highest national-dex id covered by the bundled dataset. */
export const MAX_DEX_ID = 1025;

/** Direction of a training prompt. */
export type Direction = 'number-to-name' | 'name-to-number';

/** Training modes exposed by the UI. */
export type GameMode =
  | 'bidirectional'
  | 'number-to-name'
  | 'name-to-number'
  | 'sequential'
  | 'weak';

/** How the sprite is shown while the prompt is active. */
export type SpriteVisibility = 'feedback' | 'always' | 'silhouette';

/** Result of evaluating one answer. */
export type Outcome = 'correct' | 'correct-typo' | 'confusion' | 'wrong';

/** Input device bucket used for writing-speed calibration. */
export type DeviceType = 'desktop' | 'mobile';

/** Adaptive writing-speed calibration for one device bucket. */
export interface TypingCalibration {
  device: DeviceType;
  samples: number;
  cpsEma: number;
}

/** Normalized evaluation of a single answer. */
export interface MatchResult {
  outcome: Outcome;
  delta: number | null;
  matchedId: number | null;
  typoDistance: number | null;
}

/** User-configurable training settings. */
export interface Settings {
  reactionThresholdMs: number;
  writingBaseMs: number;
  spriteVisibility: SpriteVisibility;
  sequentialLength: number;
}

export const DEFAULT_SETTINGS: Settings = {
  reactionThresholdMs: 5000,
  writingBaseMs: 1500,
  spriteVisibility: 'feedback',
  sequentialLength: 5,
};

/** One recorded answer, including its timing and scoring metadata. */
export interface Attempt {
  id: string;
  pokemonId: number;
  direction: Direction;
  input: string;
  outcome: Outcome;
  delta: number | null;
  matchedId: number | null;
  typoDistance: number | null;
  reactionMs: number;
  writingMs: number;
  reactionSlow: boolean;
  writingSlow: boolean;
  points: number;
  device: DeviceType;
  timestamp: number;
}

/** Per-Pokémon learning progress and spaced-repetition weight. */
export interface PokemonProgress {
  seen: number;
  correct: number;
  incorrect: number;
  slow: number;
  reactionCount: number;
  reactionTotalMs: number;
  bestReactionMs: number | null;
  writingCount: number;
  writingTotalMs: number;
  lastSeenAt: number | null;
  weight: number;
  fastCorrectByDirection: Record<Direction, number>;
  lastReactionSlowByDirection: Record<Direction, boolean | null>;
  lastOutcomeByDirection: Record<Direction, Outcome | null>;
  confusions: Record<number, number>;
}

/**
 * Scope of the current/last training session. Mastery and history are always
 * scoped to one session and to the selected generations.
 */
export interface SessionScope {
  mode: GameMode;
  generations: number[];
  spriteVisibility: SpriteVisibility;
  startedAt: number;
  finishedAt: number | null;
}

/** Whole persisted application state. */
export interface AppState {
  version: 1;
  settings: Settings;
  /** Progress of the current/last session only (never global). */
  progress: Record<number, PokemonProgress>;
  /** Attempts of the current/last session only. */
  history: Attempt[];
  session: SessionScope | null;
  calibrations: Record<DeviceType, TypingCalibration>;
}

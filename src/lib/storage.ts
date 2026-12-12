import {
  DEFAULT_SETTINGS,
  MAX_DEX_ID,
  type AppState,
  type Attempt,
  type DeviceType,
  type Direction,
  type GameMode,
  type MatchResult,
  type Outcome,
  type PokemonName,
  type PokemonProgress,
  type SessionScope,
  type Settings,
  type TypingCalibration,
} from '../types';
import {
  normalizeGenerations,
  type SessionConfig,
} from './session';
import { scoreForDelta } from './scoring';
import {
  DEFAULT_CALIBRATIONS,
  nextCalibration,
  writingLimitMs,
} from './timing';
import { DEFAULT_WEIGHT, bumpWeight, nextWeight } from './srs';

export const STORAGE_KEY = 'pokedex-speed-trainer:v1';

const MAX_HISTORY = 2000;
const CONFUSION_BUMP_FACTOR = 1.6;
const INVALID_STATE_MESSAGE = 'El archivo de progreso no es válido.';

export type ReadableStorage = Pick<Storage, 'getItem'>;
export type WritableStorage = Pick<Storage, 'setItem'>;

const DIRECTIONS: readonly Direction[] = ['number-to-name', 'name-to-number'];
const OUTCOMES: readonly Outcome[] = [
  'correct',
  'correct-typo',
  'confusion',
  'wrong',
];
const DEVICES: readonly DeviceType[] = ['desktop', 'mobile'];
const MODES: readonly GameMode[] = [
  'bidirectional',
  'number-to-name',
  'name-to-number',
  'sequential',
  'weak',
];
const SPRITE_VISIBILITIES = ['feedback', 'always', 'silhouette'] as const;

type SpriteVisibility = (typeof SPRITE_VISIBILITIES)[number];

/** Creates a fresh zeroed progress record with the default SRS weight. */
export function createProgress(): PokemonProgress {
  return {
    seen: 0,
    correct: 0,
    incorrect: 0,
    slow: 0,
    reactionCount: 0,
    reactionTotalMs: 0,
    bestReactionMs: null,
    writingCount: 0,
    writingTotalMs: 0,
    lastSeenAt: null,
    weight: DEFAULT_WEIGHT,
    fastCorrectByDirection: { 'number-to-name': 0, 'name-to-number': 0 },
    lastReactionSlowByDirection: {
      'number-to-name': null,
      'name-to-number': null,
    },
    lastOutcomeByDirection: { 'number-to-name': null, 'name-to-number': null },
    confusions: {},
  };
}

/** Creates a fresh application state. */
export function createInitialState(
  settings: Settings = DEFAULT_SETTINGS,
): AppState {
  return {
    version: 1,
    settings: { ...settings },
    progress: {},
    history: [],
    session: null,
    calibrations: {
      desktop: { ...DEFAULT_CALIBRATIONS.desktop },
      mobile: { ...DEFAULT_CALIBRATIONS.mobile },
    },
  };
}

/**
 * Convenience reset that discards session progress and history while keeping
 * settings (and calibrations when resetting from an existing state).
 */
export function resetState(source?: Settings | AppState): AppState {
  if (source && 'version' in source && 'settings' in source) {
    return {
      ...createInitialState(source.settings),
      calibrations: {
        desktop: { ...source.calibrations.desktop },
        mobile: { ...source.calibrations.mobile },
      },
    };
  }
  return createInitialState(source);
}

/**
 * Starts a new session. Its progress and history are blank for the selected
 * generation set, so mastery never leaks between sessions.
 */
export function startSession(
  state: AppState,
  config: SessionConfig,
  now = Date.now(),
): AppState {
  const generations = normalizeGenerations(config.generations);
  const scopeGenerations = generations.length > 0 ? generations : [1];

  return {
    version: 1,
    settings: {
      ...state.settings,
      spriteVisibility: config.spriteVisibility,
    },
    progress: {},
    history: [],
    session: {
      mode: config.mode,
      generations: scopeGenerations,
      spriteVisibility: config.spriteVisibility,
      startedAt: now,
      finishedAt: null,
    },
    calibrations: {
      desktop: { ...state.calibrations.desktop },
      mobile: { ...state.calibrations.mobile },
    },
  };
}

/** Marks the current/last session as finished, preserving its start time. */
export function finishSession(state: AppState, now = Date.now()): AppState {
  if (!state.session) return state;
  if (state.session.finishedAt !== null) return state;

  return {
    ...state,
    session: { ...state.session, finishedAt: now },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function toNonNegativeInt(value: unknown, fallback = 0): number {
  return isFiniteNumber(value) && value >= 0 ? Math.floor(value) : fallback;
}

function toNonNegativeNumber(value: unknown, fallback = 0): number {
  return isNonNegativeNumber(value) ? value : fallback;
}

function toNullableNumber(value: unknown): number | null {
  return isNonNegativeNumber(value) ? value : null;
}

function toNullableInt(value: unknown): number | null {
  return isFiniteNumber(value) && Number.isInteger(value) ? value : null;
}

function toNullableBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

function clampSetting(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
  integer = false,
  step = 0,
): number {
  if (!isFiniteNumber(value)) return fallback;
  const numeric = integer ? Math.floor(value) : value;
  const clamped = Math.min(max, Math.max(min, numeric));
  if (step <= 0) return clamped;
  const quantized = Math.round(clamped / step) * step;
  return Math.min(max, Math.max(min, quantized));
}

function isDirection(value: unknown): value is Direction {
  return (
    typeof value === 'string' && DIRECTIONS.some((entry) => entry === value)
  );
}

function isOutcome(value: unknown): value is Outcome {
  return typeof value === 'string' && OUTCOMES.some((entry) => entry === value);
}

function isDevice(value: unknown): value is DeviceType {
  return value === 'desktop' || value === 'mobile';
}

function isSpriteVisibility(value: unknown): value is SpriteVisibility {
  return (
    typeof value === 'string' &&
    SPRITE_VISIBILITIES.some((entry) => entry === value)
  );
}

function isGameMode(value: unknown): value is GameMode {
  return typeof value === 'string' && MODES.some((entry) => entry === value);
}

function toNullableOutcome(value: unknown): Outcome | null {
  return isOutcome(value) ? value : null;
}

function readRecord(record: unknown, key: string): unknown {
  return isRecord(record) ? record[key] : undefined;
}

function sanitizeSettings(raw: unknown): Settings {
  if (!isRecord(raw)) {
    return { ...DEFAULT_SETTINGS };
  }

  return {
    reactionThresholdMs: clampSetting(
      raw.reactionThresholdMs,
      2000,
      10000,
      DEFAULT_SETTINGS.reactionThresholdMs,
      false,
      500,
    ),
    writingBaseMs: clampSetting(
      raw.writingBaseMs,
      500,
      3000,
      DEFAULT_SETTINGS.writingBaseMs,
      false,
      100,
    ),
    spriteVisibility: isSpriteVisibility(raw.spriteVisibility)
      ? raw.spriteVisibility
      : DEFAULT_SETTINGS.spriteVisibility,
    sequentialLength: clampSetting(
      raw.sequentialLength,
      3,
      10,
      DEFAULT_SETTINGS.sequentialLength,
      true,
    ),
  };
}

function sanitizeCalibration(
  raw: unknown,
  device: DeviceType,
): TypingCalibration {
  if (!isRecord(raw)) {
    return { ...DEFAULT_CALIBRATIONS[device] };
  }

  const cpsEma =
    isFiniteNumber(raw.cpsEma) && raw.cpsEma >= 0 && raw.cpsEma <= 100
      ? raw.cpsEma
      : 0;

  return {
    device,
    samples: toNonNegativeInt(raw.samples, 0),
    cpsEma,
  };
}

/** Sanitizes a persisted session scope, or returns `null` when invalid. */
function sanitizeSession(raw: unknown): SessionScope | null {
  if (!isRecord(raw)) return null;
  if (!isGameMode(raw.mode)) return null;
  if (!isSpriteVisibility(raw.spriteVisibility)) return null;
  if (!isNonNegativeNumber(raw.startedAt)) return null;
  if (!Array.isArray(raw.generations)) return null;

  const generations = normalizeGenerations(
    raw.generations.filter(
      (value): value is number => typeof value === 'number',
    ),
  );
  if (generations.length === 0) return null;

  if (
    raw.finishedAt !== undefined &&
    raw.finishedAt !== null &&
    !isNonNegativeNumber(raw.finishedAt)
  ) {
    return null;
  }

  return {
    mode: raw.mode,
    generations,
    spriteVisibility: raw.spriteVisibility,
    startedAt: Math.floor(raw.startedAt),
    finishedAt:
      raw.finishedAt === null || raw.finishedAt === undefined
        ? null
        : Math.floor(raw.finishedAt),
  };
}

/** Merges a possibly partial/corrupt progress record with safe defaults. */
function mergeProgress(raw: unknown): PokemonProgress {
  const base = createProgress();
  if (!isRecord(raw)) {
    return base;
  }

  const confusions: Record<number, number> = {};
  if (isRecord(raw.confusions)) {
    for (const [key, value] of Object.entries(raw.confusions)) {
      const id = Number(key);
      const count = toNonNegativeInt(value, 0);
      if (Number.isInteger(id) && id > 0 && count > 0) {
        confusions[id] = count;
      }
    }
  }

  const weight = isFiniteNumber(raw.weight) ? raw.weight : DEFAULT_WEIGHT;

  return {
    seen: toNonNegativeInt(raw.seen),
    correct: toNonNegativeInt(raw.correct),
    incorrect: toNonNegativeInt(raw.incorrect),
    slow: toNonNegativeInt(raw.slow),
    reactionCount: toNonNegativeInt(raw.reactionCount),
    reactionTotalMs: toNonNegativeNumber(raw.reactionTotalMs),
    bestReactionMs: toNullableNumber(raw.bestReactionMs),
    writingCount: toNonNegativeInt(raw.writingCount),
    writingTotalMs: toNonNegativeNumber(raw.writingTotalMs),
    lastSeenAt: toNullableNumber(raw.lastSeenAt),
    weight: bumpWeight(weight, 1),
    fastCorrectByDirection: {
      'number-to-name': toNonNegativeInt(
        readRecord(raw.fastCorrectByDirection, 'number-to-name'),
      ),
      'name-to-number': toNonNegativeInt(
        readRecord(raw.fastCorrectByDirection, 'name-to-number'),
      ),
    },
    lastReactionSlowByDirection: {
      'number-to-name': toNullableBoolean(
        readRecord(raw.lastReactionSlowByDirection, 'number-to-name'),
      ),
      'name-to-number': toNullableBoolean(
        readRecord(raw.lastReactionSlowByDirection, 'name-to-number'),
      ),
    },
    lastOutcomeByDirection: {
      'number-to-name': toNullableOutcome(
        readRecord(raw.lastOutcomeByDirection, 'number-to-name'),
      ),
      'name-to-number': toNullableOutcome(
        readRecord(raw.lastOutcomeByDirection, 'name-to-number'),
      ),
    },
    confusions,
  };
}

function sanitizeAttempt(raw: unknown): Attempt | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || raw.id.length === 0) return null;
  if (
    !isFiniteNumber(raw.pokemonId) ||
    !Number.isInteger(raw.pokemonId) ||
    raw.pokemonId < 1
  ) {
    return null;
  }
  if (!isDirection(raw.direction)) return null;
  if (typeof raw.input !== 'string') return null;
  if (!isOutcome(raw.outcome)) return null;
  if (!isNonNegativeNumber(raw.reactionMs) || !isNonNegativeNumber(raw.writingMs)) {
    return null;
  }
  if (!isNonNegativeNumber(raw.points)) return null;
  if (!isDevice(raw.device)) return null;
  if (!isNonNegativeNumber(raw.timestamp)) return null;

  return {
    id: raw.id,
    pokemonId: raw.pokemonId,
    direction: raw.direction,
    input: raw.input,
    outcome: raw.outcome,
    delta: toNullableInt(raw.delta),
    matchedId: toNullableInt(raw.matchedId),
    typoDistance: toNullableInt(raw.typoDistance),
    reactionMs: raw.reactionMs,
    writingMs: raw.writingMs,
    reactionSlow: raw.reactionSlow === true,
    writingSlow: raw.writingSlow === true,
    points: raw.points,
    device: raw.device,
    timestamp: raw.timestamp,
  };
}

function invalidState(): Error {
  return new Error(INVALID_STATE_MESSAGE);
}

function hydrateState(raw: unknown, strict: boolean): AppState {
  if (!isRecord(raw)) throw invalidState();
  if (raw.version !== 1) throw invalidState();

  if (strict) {
    if (raw.settings !== undefined && !isRecord(raw.settings)) {
      throw invalidState();
    }
    if (raw.progress !== undefined && !isRecord(raw.progress)) {
      throw invalidState();
    }
    if (raw.history !== undefined && !Array.isArray(raw.history)) {
      throw invalidState();
    }
    if (raw.calibrations !== undefined && !isRecord(raw.calibrations)) {
      throw invalidState();
    }
    if (
      raw.session !== undefined &&
      raw.session !== null &&
      sanitizeSession(raw.session) === null
    ) {
      throw invalidState();
    }

    const settings = raw.settings;
    if (isRecord(settings)) {
      for (const key of [
        'reactionThresholdMs',
        'writingBaseMs',
        'sequentialLength',
      ]) {
        if (settings[key] !== undefined && !isNonNegativeNumber(settings[key])) {
          throw invalidState();
        }
      }
    }
  }

  const session = sanitizeSession(raw.session);

  const progressRaw = isRecord(raw.progress) ? raw.progress : {};
  const progress: Record<number, PokemonProgress> = {};
  if (session !== null) {
    for (const [key, value] of Object.entries(progressRaw)) {
      const id = Number(key);
      if (Number.isInteger(id) && id >= 1 && id <= MAX_DEX_ID) {
        progress[id] = mergeProgress(value);
      }
    }
  }

  const history: Attempt[] = [];
  if (session !== null && Array.isArray(raw.history)) {
    for (const entry of raw.history) {
      const attempt = sanitizeAttempt(entry);
      if (attempt !== null) {
        history.push(attempt);
      }
    }
  }

  const calibrationsRaw = isRecord(raw.calibrations) ? raw.calibrations : {};

  return {
    version: 1,
    settings: sanitizeSettings(raw.settings),
    progress: session !== null ? progress : {},
    history: session !== null ? history.slice(-MAX_HISTORY) : [],
    session,
    calibrations: {
      desktop: sanitizeCalibration(calibrationsRaw.desktop, 'desktop'),
      mobile: sanitizeCalibration(calibrationsRaw.mobile, 'mobile'),
    },
  };
}

function resolveReadableStorage(
  storage?: ReadableStorage,
): ReadableStorage | null {
  if (storage) return storage;
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    return null;
  }
  return null;
}

function resolveWritableStorage(
  storage?: WritableStorage,
): WritableStorage | null {
  if (storage) return storage;
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    return null;
  }
  return null;
}

/** Reads and sanitizes persisted state, returning a fresh state when absent. */
export function loadState(storage?: ReadableStorage): AppState {
  const source = resolveReadableStorage(storage);
  if (!source) return createInitialState();

  let serialized: string | null;
  try {
    serialized = source.getItem(STORAGE_KEY);
  } catch {
    return createInitialState();
  }

  if (!serialized) return createInitialState();

  try {
    return hydrateState(JSON.parse(serialized), false);
  } catch {
    return createInitialState();
  }
}

/** Persists state as JSON. Returns `false` when storage is unavailable/errors. */
export function saveState(state: AppState, storage?: WritableStorage): boolean {
  const target = resolveWritableStorage(storage);
  if (!target) return false;

  try {
    target.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** Serializes state as pretty JSON suitable for a downloadable file. */
export function exportState(state: AppState): string {
  return JSON.stringify(state, null, 2);
}

/**
 * Parses and validates exported JSON. Throws a Spanish user-facing error when
 * the payload is not a valid version-1 state.
 */
export function importState(json: string): AppState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw invalidState();
  }
  return hydrateState(parsed, true);
}

function generateAttemptId(): string {
  const cryptoApi = (
    globalThis as { crypto?: { randomUUID?: () => string } }
  ).crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    try {
      return cryptoApi.randomUUID();
    } catch {
      // Fall through to the deterministic-ish fallback below.
    }
  }
  return `attempt-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

export interface CreateAttemptParams {
  expected: PokemonName;
  direction: Direction;
  input: string;
  match: MatchResult;
  reactionMs: number;
  writingMs: number;
  device: DeviceType;
  settings?: Settings;
  calibration?: TypingCalibration;
  timestamp?: number;
  id?: string;
}

/**
 * Builds an `Attempt`, deriving the slow flags and points from the settings,
 * calibration and matched result.
 */
export function createAttempt(params: CreateAttemptParams): Attempt {
  const settings = params.settings ?? DEFAULT_SETTINGS;
  const calibration =
    params.calibration ?? DEFAULT_CALIBRATIONS[params.device];

  const stimulusLength =
    params.direction === 'number-to-name'
      ? params.expected.name.length
      : String(params.expected.id).length;

  const writingLimit = writingLimitMs(
    stimulusLength,
    params.device,
    settings,
    calibration,
  );

  return {
    id: params.id ?? generateAttemptId(),
    pokemonId: params.expected.id,
    direction: params.direction,
    input: params.input,
    outcome: params.match.outcome,
    delta: params.match.delta,
    matchedId: params.match.matchedId,
    typoDistance: params.match.typoDistance,
    reactionMs: params.reactionMs,
    writingMs: params.writingMs,
    reactionSlow:
      params.reactionMs > 0 &&
      params.reactionMs > settings.reactionThresholdMs,
    writingSlow: params.writingMs > 0 && params.writingMs > writingLimit,
    points: scoreForDelta(params.match.delta),
    device: params.device,
    timestamp: params.timestamp ?? Date.now(),
  };
}

/**
 * Applies one attempt to the state without mutating the input.
 *
 * Updates target progress and capped history; records confusions and bumps the
 * confused Pokémon's weight; and updates the device calibration for valid
 * writing samples.
 */
export function recordAttempt(state: AppState, attempt: Attempt): AppState {
  const direction = attempt.direction;
  const target = mergeProgress(state.progress[attempt.pokemonId]);
  const isCorrect =
    attempt.outcome === 'correct' || attempt.outcome === 'correct-typo';
  const hasRealInput = attempt.input.trim().length > 0;
  const hasReactionSample =
    hasRealInput &&
    isNonNegativeNumber(attempt.reactionMs) &&
    attempt.reactionMs > 0;
  const hasWritingSample =
    hasRealInput &&
    isNonNegativeNumber(attempt.writingMs) &&
    attempt.writingMs > 0;

  let reactionCount = target.reactionCount;
  let reactionTotalMs = target.reactionTotalMs;
  let bestReactionMs = target.bestReactionMs;
  if (hasReactionSample) {
    reactionCount += 1;
    reactionTotalMs += attempt.reactionMs;
    bestReactionMs =
      bestReactionMs === null
        ? attempt.reactionMs
        : Math.min(bestReactionMs, attempt.reactionMs);
  }

  let writingCount = target.writingCount;
  let writingTotalMs = target.writingTotalMs;
  if (hasWritingSample) {
    writingCount += 1;
    writingTotalMs += attempt.writingMs;
  }

  const confusions = { ...target.confusions };
  let confusedProgress: PokemonProgress | null = null;
  let confusedWithId: number | null = null;

  if (
    attempt.delta !== null &&
    attempt.delta > 0 &&
    attempt.matchedId !== null &&
    attempt.matchedId !== attempt.pokemonId
  ) {
    confusedWithId = attempt.matchedId;
    confusions[confusedWithId] = (confusions[confusedWithId] ?? 0) + 1;

    const current = mergeProgress(state.progress[confusedWithId]);
    confusedProgress = {
      ...current,
      weight: bumpWeight(current.weight, CONFUSION_BUMP_FACTOR),
    };
  }

  const updatedTarget: PokemonProgress = {
    ...target,
    seen: target.seen + 1,
    correct: target.correct + (isCorrect ? 1 : 0),
    incorrect: target.incorrect + (isCorrect ? 0 : 1),
    slow:
      target.slow + (hasReactionSample && attempt.reactionSlow ? 1 : 0),
    reactionCount,
    reactionTotalMs,
    bestReactionMs,
    writingCount,
    writingTotalMs,
    lastSeenAt: attempt.timestamp,
    weight: nextWeight(
      target.weight,
      attempt.outcome,
      attempt.reactionSlow,
      attempt.delta,
    ),
    fastCorrectByDirection: {
      ...target.fastCorrectByDirection,
      [direction]:
        target.fastCorrectByDirection[direction] +
        (isCorrect && !attempt.reactionSlow ? 1 : 0),
    },
    lastReactionSlowByDirection: {
      ...target.lastReactionSlowByDirection,
      [direction]: hasReactionSample ? attempt.reactionSlow : null,
    },
    lastOutcomeByDirection: {
      ...target.lastOutcomeByDirection,
      [direction]: attempt.outcome,
    },
    confusions,
  };

  const progress: Record<number, PokemonProgress> = {
    ...state.progress,
    [attempt.pokemonId]: updatedTarget,
  };

  if (confusedProgress !== null && confusedWithId !== null) {
    progress[confusedWithId] = confusedProgress;
  }

  const calibrations: Record<DeviceType, TypingCalibration> = {
    desktop: sanitizeCalibration(state.calibrations?.desktop, 'desktop'),
    mobile: sanitizeCalibration(state.calibrations?.mobile, 'mobile'),
  };

  if (attempt.writingMs >= 100 && hasRealInput) {
    const current = calibrations[attempt.device];
    calibrations[attempt.device] = nextCalibration(
      current,
      attempt.writingMs,
      attempt.input.length,
    );
  }

  return {
    version: 1,
    settings: state.settings ?? DEFAULT_SETTINGS,
    progress,
    history: [...state.history, attempt].slice(-MAX_HISTORY),
    session: state.session,
    calibrations,
  };
}

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  type AppState,
  type Attempt,
  type MatchResult,
  type PokemonName,
} from '../types';
import { computeStats } from './stats';
import { DEFAULT_CALIBRATIONS } from './timing';
import type { SessionConfig } from './session';
import {
  STORAGE_KEY,
  createAttempt,
  createInitialState,
  createProgress,
  exportState,
  finishSession,
  importState,
  loadState,
  recordAttempt,
  resetState,
  saveState,
  startSession,
  type CreateAttemptParams,
} from './storage';

const pikachu: PokemonName = { id: 25, name: 'Pikachu', generation: 1 };
const invalidMessage = 'El archivo de progreso no es válido.';

const CONFIG: SessionConfig = {
  mode: 'number-to-name',
  generations: [1],
  spriteVisibility: 'feedback',
};

const VALID_SESSION = {
  mode: 'bidirectional',
  generations: [1],
  spriteVisibility: 'feedback',
  startedAt: 1,
  finishedAt: null,
};

class MemoryStorage {
  private data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

function makeAttempt(overrides: Partial<Attempt> = {}): Attempt {
  return {
    id: 'attempt-1',
    pokemonId: 25,
    direction: 'number-to-name',
    input: 'Pikachu',
    outcome: 'correct',
    delta: 0,
    matchedId: 25,
    typoDistance: 0,
    reactionMs: 1000,
    writingMs: 500,
    reactionSlow: false,
    writingSlow: false,
    points: 100,
    device: 'desktop',
    timestamp: 1,
    ...overrides,
  };
}

const correctMatch: MatchResult = {
  outcome: 'correct',
  delta: 0,
  matchedId: 25,
  typoDistance: 0,
};

const createParams: CreateAttemptParams = {
  expected: pikachu,
  direction: 'number-to-name',
  input: 'Pikachu',
  match: correctMatch,
  reactionMs: 5000,
  writingMs: 2760,
  device: 'desktop',
  settings: DEFAULT_SETTINGS,
  calibration: DEFAULT_CALIBRATIONS.desktop,
  id: 'fixed-id',
  timestamp: 42,
};

/** A state with an active session, mirroring what App hands to the screens. */
function activeState(settings = DEFAULT_SETTINGS): AppState {
  return startSession(createInitialState(settings), CONFIG, 1000);
}

describe('createInitialState', () => {
  it('creates the documented defaults with no active session', () => {
    const state = createInitialState();

    expect(state.version).toBe(1);
    expect(state.settings).toEqual(DEFAULT_SETTINGS);
    expect(state.settings).not.toBe(DEFAULT_SETTINGS);
    expect(state.progress).toEqual({});
    expect(state.history).toEqual([]);
    expect(state.session).toBeNull();
    expect(state.calibrations).toEqual({
      desktop: { device: 'desktop', samples: 0, cpsEma: 0 },
      mobile: { device: 'mobile', samples: 0, cpsEma: 0 },
    });
  });

  it('copies custom settings instead of aliasing them', () => {
    const settings = { ...DEFAULT_SETTINGS, reactionThresholdMs: 3000 };
    const state = createInitialState(settings);

    expect(state.settings).toEqual(settings);
    expect(state.settings).not.toBe(settings);
  });
});

describe('startSession', () => {
  it('resets progress and history and records the session scope', () => {
    const seeded = recordAttempt(activeState(), makeAttempt({ id: 'seeded' }));
    expect(Object.keys(seeded.progress)).toHaveLength(1);
    expect(seeded.history).toHaveLength(1);

    const next = startSession(
      seeded,
      {
        mode: 'weak',
        generations: [2, 1, 2],
        spriteVisibility: 'always',
      },
      5000,
    );

    expect(next.progress).toEqual({});
    expect(next.history).toEqual([]);
    expect(next.session).toEqual({
      mode: 'weak',
      generations: [1, 2],
      spriteVisibility: 'always',
      startedAt: 5000,
      finishedAt: null,
    });
  });

  it('persists sprite visibility while keeping the other settings', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      reactionThresholdMs: 3000,
      sequentialLength: 7,
    };
    const state = createInitialState(settings);

    const next = startSession(
      state,
      { ...CONFIG, spriteVisibility: 'silhouette' },
      10,
    );

    expect(next.settings.reactionThresholdMs).toBe(3000);
    expect(next.settings.sequentialLength).toBe(7);
    expect(next.settings.spriteVisibility).toBe('silhouette');
  });

  it('keeps calibrations between sessions', () => {
    const state = createInitialState();
    state.calibrations.desktop = {
      device: 'desktop',
      samples: 2,
      cpsEma: 5,
    };

    const next = startSession(state, CONFIG, 10);

    expect(next.calibrations.desktop).toEqual({
      device: 'desktop',
      samples: 2,
      cpsEma: 5,
    });
    expect(next.calibrations.mobile).toEqual(DEFAULT_CALIBRATIONS.mobile);
  });

  it('falls back to Generation 1 for an empty selection', () => {
    const next = startSession(createInitialState(), {
      ...CONFIG,
      generations: [],
    });

    expect(next.session?.generations).toEqual([1]);
  });
});

describe('finishSession', () => {
  it('marks the session as finished while preserving its start time', () => {
    const started = startSession(createInitialState(), CONFIG, 100);
    const finished = finishSession(started, 200);

    expect(finished.session).toEqual({
      mode: CONFIG.mode,
      generations: [1],
      spriteVisibility: CONFIG.spriteVisibility,
      startedAt: 100,
      finishedAt: 200,
    });
  });

  it('is a no-op without a session or when already finished', () => {
    const empty = createInitialState();
    expect(finishSession(empty, 1)).toBe(empty);

    const started = startSession(createInitialState(), CONFIG, 100);
    const finished = finishSession(started, 200);
    expect(finishSession(finished, 300)).toBe(finished);
  });
});

describe('resetState', () => {
  it('returns a fresh initial state, optionally with custom settings', () => {
    expect(resetState()).toEqual(createInitialState());

    const settings = { ...DEFAULT_SETTINGS, reactionThresholdMs: 2500 };
    expect(resetState(settings)).toEqual(createInitialState(settings));
    expect(resetState(settings).settings).toEqual(settings);
  });

  it('clears session progress but keeps settings and calibrations', () => {
    const state = recordAttempt(activeState(), makeAttempt({ id: 'reset' }));
    state.calibrations.mobile = { device: 'mobile', samples: 3, cpsEma: 4 };

    const reset = resetState(state);

    expect(reset.progress).toEqual({});
    expect(reset.history).toEqual([]);
    expect(reset.session).toBeNull();
    expect(reset.settings).toEqual(state.settings);
    expect(reset.calibrations).toEqual(state.calibrations);
  });
});

describe('saveState and loadState', () => {
  it('round-trips an active session through an in-memory storage', () => {
    const storage = new MemoryStorage();
    const attempt = createAttempt({ ...createParams, id: 'saved', timestamp: 77 });
    const state = recordAttempt(activeState(), attempt);

    expect(saveState(state, storage)).toBe(true);
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
    expect(loadState(storage)).toEqual(state);
  });

  it('returns false when storage.setItem throws', () => {
    const storage = {
      setItem(): void {
        throw new Error('QuotaExceededError');
      },
    };

    expect(saveState(createInitialState(), storage)).toBe(false);
  });

  it('returns the initial state when storage has no value', () => {
    expect(loadState(new MemoryStorage())).toEqual(createInitialState());
  });

  it('returns the initial state for corrupt JSON', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, '{ not valid json');
    expect(loadState(storage)).toEqual(createInitialState());
  });

  it('merges unknown and missing nested fields with safe defaults', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        settings: { reactionThresholdMs: 4000 },
        progress: {
          25: {
            seen: 7,
            correct: 3,
            unknownField: 'ignored',
            confusions: { 26: 2, bad: 3, 0: 5 },
          },
          9999: { seen: 1 },
          0: { seen: 1 },
        },
        session: VALID_SESSION,
        calibrations: { desktop: { samples: 2, cpsEma: 5 } },
        extraTopLevel: true,
      }),
    );

    const state = loadState(storage);
    const progress = state.progress[25];

    expect(state.settings.reactionThresholdMs).toBe(4000);
    expect(state.settings.writingBaseMs).toBe(DEFAULT_SETTINGS.writingBaseMs);
    expect(state.settings.spriteVisibility).toBe(
      DEFAULT_SETTINGS.spriteVisibility,
    );
    expect(state.session).toEqual(VALID_SESSION);
    expect(progress.seen).toBe(7);
    expect(progress.correct).toBe(3);
    expect(progress.incorrect).toBe(0);
    expect(progress.weight).toBe(1);
    expect(progress.confusions).toEqual({ 26: 2 });
    expect('unknownField' in progress).toBe(false);
    expect(state.progress[9999]).toBeUndefined();
    expect(state.progress[0]).toBeUndefined();
    expect(state.calibrations.desktop).toEqual({
      device: 'desktop',
      samples: 2,
      cpsEma: 5,
    });
    expect(state.calibrations.mobile).toEqual(DEFAULT_CALIBRATIONS.mobile);
  });

  it('normalizes a persisted session scope', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        session: {
          mode: 'weak',
          generations: [2, 2, 0, 10, 1],
          spriteVisibility: 'always',
          startedAt: 123.9,
          finishedAt: 456.9,
        },
      }),
    );

    expect(loadState(storage).session).toEqual({
      mode: 'weak',
      generations: [1, 2],
      spriteVisibility: 'always',
      startedAt: 123,
      finishedAt: 456,
    });
  });

  it('drops progress and history when there is no valid session', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        progress: { 25: { seen: 1 } },
        history: [makeAttempt()],
      }),
    );

    const state = loadState(storage);

    expect(state.session).toBeNull();
    expect(state.progress).toEqual({});
    expect(state.history).toEqual([]);
  });

  it('drops progress and history when the session is invalid', () => {
    const invalidSessions = [
      { ...VALID_SESSION, mode: 'unknown' },
      { ...VALID_SESSION, spriteVisibility: 'sometimes' },
      { ...VALID_SESSION, generations: [] },
      { ...VALID_SESSION, generations: [0, 10] },
      { ...VALID_SESSION, startedAt: 'yesterday' },
      { ...VALID_SESSION, finishedAt: 'later' },
    ];

    for (const session of invalidSessions) {
      const storage = new MemoryStorage();
      storage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          version: 1,
          session,
          progress: { 25: { seen: 1 } },
          history: [makeAttempt()],
        }),
      );

      const state = loadState(storage);
      expect(state.session).toBeNull();
      expect(state.progress).toEqual({});
      expect(state.history).toEqual([]);
    }
  });
});

describe('exportState and importState', () => {
  it('round-trips an exported session state', () => {
    const attempt = createAttempt({
      ...createParams,
      id: 'exported',
      timestamp: 123,
    });
    const state = recordAttempt(activeState(), attempt);
    const json = exportState(state);

    expect(json).toContain('\n');
    expect(importState(json)).toEqual(state);
  });

  it('accepts a minimal valid version-1 payload', () => {
    expect(importState(JSON.stringify({ version: 1 }))).toEqual(
      createInitialState(),
    );
  });

  it('rejects invalid JSON, versions and shapes with a Spanish error', () => {
    const payloads = [
      '{',
      JSON.stringify({ version: 2 }),
      JSON.stringify([]),
      JSON.stringify({ version: 1, progress: [] }),
      JSON.stringify({ version: 1, history: {} }),
      JSON.stringify({ version: 1, calibrations: [] }),
      JSON.stringify({ version: 1, settings: { reactionThresholdMs: 'slow' } }),
      JSON.stringify({ version: 1, session: { mode: 'unknown' } }),
      JSON.stringify({
        version: 1,
        session: { ...VALID_SESSION, generations: [] },
      }),
    ];

    for (const payload of payloads) {
      expect(() => importState(payload)).toThrow(invalidMessage);
    }
  });

  it('drops progress and history when an imported state has no session', () => {
    const imported = importState(
      JSON.stringify({
        version: 1,
        progress: { 25: { seen: 1 } },
        history: [makeAttempt()],
      }),
    );

    expect(imported.session).toBeNull();
    expect(imported.progress).toEqual({});
    expect(imported.history).toEqual([]);
  });

  it('sanitizes an imported session scope', () => {
    const imported = importState(
      JSON.stringify({
        version: 1,
        session: {
          mode: 'sequential',
          generations: [3, 1, 3, 0, 10],
          spriteVisibility: 'silhouette',
          startedAt: 10.5,
          finishedAt: null,
        },
      }),
    );

    expect(imported.session).toEqual({
      mode: 'sequential',
      generations: [1, 3],
      spriteVisibility: 'silhouette',
      startedAt: 10,
      finishedAt: null,
    });
  });

  it('clamps out-of-range numeric settings on import', () => {
    const low = importState(
      JSON.stringify({
        version: 1,
        settings: {
          reactionThresholdMs: 100,
          writingBaseMs: 100,
          sequentialLength: 1,
        },
      }),
    );
    expect(low.settings.reactionThresholdMs).toBe(2000);
    expect(low.settings.writingBaseMs).toBe(500);
    expect(low.settings.sequentialLength).toBe(3);

    const high = importState(
      JSON.stringify({
        version: 1,
        settings: {
          reactionThresholdMs: 99999,
          writingBaseMs: 99999,
          sequentialLength: 99,
        },
      }),
    );
    expect(high.settings.reactionThresholdMs).toBe(10000);
    expect(high.settings.writingBaseMs).toBe(3000);
    expect(high.settings.sequentialLength).toBe(10);

    const fractional = importState(
      JSON.stringify({ version: 1, settings: { sequentialLength: 7.9 } }),
    );
    expect(fractional.settings.sequentialLength).toBe(7);
  });

  it('quantizes imported numeric settings to their configured step', () => {
    const state = importState(
      JSON.stringify({
        version: 1,
        settings: {
          reactionThresholdMs: 2501,
          writingBaseMs: 1234,
          sequentialLength: 2.6,
        },
      }),
    );

    expect(state.settings.reactionThresholdMs).toBe(2500);
    expect(state.settings.writingBaseMs).toBe(1200);
    expect(state.settings.sequentialLength).toBe(3);

    // Quantization respects the upper bounds as well.
    const upper = importState(
      JSON.stringify({
        version: 1,
        settings: { reactionThresholdMs: 9980, writingBaseMs: 2980 },
      }),
    );
    expect(upper.settings.reactionThresholdMs).toBe(10000);
    expect(upper.settings.writingBaseMs).toBe(3000);
  });

  it('falls back to the default sequential length for a non-numeric value', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, settings: { sequentialLength: null } }),
    );

    expect(loadState(storage).settings.sequentialLength).toBe(
      DEFAULT_SETTINGS.sequentialLength,
    );
  });
});

describe('recordAttempt', () => {
  it('does not mutate its input state', () => {
    const state = activeState();
    const snapshot = structuredClone(state);
    const next = recordAttempt(state, makeAttempt({ id: 'pure' }));

    expect(state).toEqual(snapshot);
    expect(next).not.toBe(state);
    expect(next.progress).not.toBe(state.progress);
    expect(next.history).not.toBe(state.history);
    expect(next.session).toBe(state.session);
  });

  it('updates totals, history, best reaction, weight and calibration', () => {
    const attempt = createAttempt({
      ...createParams,
      input: 'Pikachu',
      reactionMs: 1000,
      writingMs: 500,
      id: 'first',
      timestamp: 111,
    });
    const next = recordAttempt(activeState(), attempt);
    const progress = next.progress[25];

    expect(progress).toMatchObject({
      seen: 1,
      correct: 1,
      incorrect: 0,
      slow: 0,
      reactionCount: 1,
      reactionTotalMs: 1000,
      bestReactionMs: 1000,
      writingCount: 1,
      writingTotalMs: 500,
      lastSeenAt: 111,
    });
    expect(progress.weight).toBeCloseTo(0.7, 10);
    expect(progress.fastCorrectByDirection['number-to-name']).toBe(1);
    expect(progress.lastReactionSlowByDirection['number-to-name']).toBe(false);
    expect(progress.lastOutcomeByDirection['number-to-name']).toBe('correct');
    expect(next.history).toEqual([attempt]);
    expect(next.calibrations.desktop.samples).toBe(1);
    expect(next.calibrations.desktop.cpsEma).toBeCloseTo(14, 10);
    expect(next.calibrations.mobile).toEqual(DEFAULT_CALIBRATIONS.mobile);
    expect((next as unknown as Record<string, unknown>).score).toBeUndefined();
  });

  it('keeps the best reaction time and records slow correct attempts', () => {
    let state = activeState();
    state = recordAttempt(
      state,
      makeAttempt({ id: 'a', reactionMs: 1000, timestamp: 1 }),
    );
    state = recordAttempt(
      state,
      makeAttempt({ id: 'b', reactionMs: 800, timestamp: 2 }),
    );

    expect(state.progress[25].reactionCount).toBe(2);
    expect(state.progress[25].reactionTotalMs).toBe(1800);
    expect(state.progress[25].bestReactionMs).toBe(800);

    state = recordAttempt(
      state,
      makeAttempt({
        id: 'c',
        reactionMs: 6000,
        reactionSlow: true,
        timestamp: 3,
      }),
    );

    const progress = state.progress[25];
    expect(progress.seen).toBe(3);
    expect(progress.correct).toBe(3);
    expect(progress.slow).toBe(1);
    expect(progress.reactionCount).toBe(3);
    expect(progress.reactionTotalMs).toBe(7800);
    expect(progress.bestReactionMs).toBe(800);
    expect(progress.fastCorrectByDirection['number-to-name']).toBe(2);
    expect(progress.lastReactionSlowByDirection['number-to-name']).toBe(true);
    expect(progress.weight).toBeCloseTo(0.49 * 1.15, 10);
  });

  it('records confusions and bumps the weights of both Pokémon', () => {
    const attempt = makeAttempt({
      id: 'confusion-1',
      outcome: 'confusion',
      delta: 1,
      matchedId: 26,
      typoDistance: null,
      points: 50,
      timestamp: 10,
    });

    const next = recordAttempt(activeState(), attempt);

    expect(next.progress[25].confusions).toEqual({ 26: 1 });
    expect(next.progress[25].weight).toBeCloseTo(1.6, 10);
    expect(next.progress[26].weight).toBeCloseTo(1.6, 10);
    expect(next.progress[26].seen).toBe(0);

    const again = recordAttempt(next, { ...attempt, id: 'confusion-2' });
    expect(again.progress[25].confusions).toEqual({ 26: 2 });
    expect(again.progress[25].weight).toBeCloseTo(2.56, 10);
    expect(again.progress[26].weight).toBeCloseTo(2.56, 10);
  });

  it('updates calibration only for valid writing samples', () => {
    const state = activeState();

    const tooShort = recordAttempt(
      state,
      makeAttempt({ id: 'short', writingMs: 99, input: 'Pikachu' }),
    );
    expect(tooShort.calibrations.desktop.samples).toBe(0);

    const emptyInput = recordAttempt(
      state,
      makeAttempt({ id: 'empty', writingMs: 500, input: '' }),
    );
    expect(emptyInput.calibrations.desktop.samples).toBe(0);

    const implausiblySlow = recordAttempt(
      state,
      makeAttempt({ id: 'slow', writingMs: 10_000, input: 'P' }),
    );
    expect(implausiblySlow.calibrations.desktop.samples).toBe(0);

    const valid = recordAttempt(
      state,
      makeAttempt({ id: 'valid', writingMs: 500, input: 'Pikachu' }),
    );
    expect(valid.calibrations.desktop.samples).toBe(1);
    expect(valid.calibrations.desktop.cpsEma).toBeCloseTo(14, 10);

    const mobile = recordAttempt(
      state,
      makeAttempt({
        id: 'mobile',
        device: 'mobile',
        writingMs: 1000,
        input: 'Pikachu',
      }),
    );
    expect(mobile.calibrations.mobile.samples).toBe(1);
    expect(mobile.calibrations.desktop.samples).toBe(0);
  });

  it('stores null last-slow for skipped attempts and the boolean for real ones', () => {
    const skipped = recordAttempt(
      activeState(),
      makeAttempt({
        id: 'skip',
        input: '',
        outcome: 'wrong',
        delta: null,
        matchedId: null,
        reactionMs: 0,
        writingMs: 0,
        reactionSlow: false,
      }),
    );
    expect(
      skipped.progress[25].lastReactionSlowByDirection['number-to-name'],
    ).toBeNull();

    const slow = recordAttempt(
      activeState(),
      makeAttempt({ id: 'slow', reactionSlow: true }),
    );
    expect(
      slow.progress[25].lastReactionSlowByDirection['number-to-name'],
    ).toBe(true);

    const fast = recordAttempt(
      activeState(),
      makeAttempt({ id: 'fast', reactionSlow: false }),
    );
    expect(
      fast.progress[25].lastReactionSlowByDirection['number-to-name'],
    ).toBe(false);
  });

  it('does not record timing or slow samples for empty or whitespace input', () => {
    const empty = recordAttempt(
      activeState(),
      makeAttempt({
        id: 'skip-empty',
        input: '',
        outcome: 'wrong',
        delta: null,
        matchedId: null,
        reactionMs: 1200,
        writingMs: 800,
        reactionSlow: true,
        writingSlow: true,
        points: 0,
        timestamp: 5,
      }),
    );
    const emptyProgress = empty.progress[25];

    expect(emptyProgress.seen).toBe(1);
    expect(emptyProgress.incorrect).toBe(1);
    expect(emptyProgress.lastSeenAt).toBe(5);
    expect(emptyProgress.reactionCount).toBe(0);
    expect(emptyProgress.reactionTotalMs).toBe(0);
    expect(emptyProgress.bestReactionMs).toBeNull();
    expect(emptyProgress.writingCount).toBe(0);
    expect(emptyProgress.writingTotalMs).toBe(0);
    expect(emptyProgress.slow).toBe(0);
    expect(emptyProgress.weight).toBeCloseTo(3, 10);
    expect(empty.calibrations.desktop.samples).toBe(0);
    expect(computeStats(empty.progress, [25]).averageReactionMs).toBeNull();
    expect(computeStats(empty.progress, [25]).averageWritingMs).toBeNull();

    const whitespace = recordAttempt(
      activeState(),
      makeAttempt({
        id: 'skip-whitespace',
        input: '   ',
        outcome: 'wrong',
        delta: null,
        matchedId: null,
        reactionMs: 1200,
        writingMs: 900,
        reactionSlow: true,
        writingSlow: true,
        points: 0,
        timestamp: 6,
      }),
    );
    const whitespaceProgress = whitespace.progress[25];

    expect(whitespaceProgress.seen).toBe(1);
    expect(whitespaceProgress.incorrect).toBe(1);
    expect(whitespaceProgress.lastSeenAt).toBe(6);
    expect(whitespaceProgress.reactionCount).toBe(0);
    expect(whitespaceProgress.reactionTotalMs).toBe(0);
    expect(whitespaceProgress.writingCount).toBe(0);
    expect(whitespaceProgress.writingTotalMs).toBe(0);
    expect(whitespaceProgress.slow).toBe(0);
  });

  it('still records timing samples for real input', () => {
    const next = recordAttempt(
      activeState(),
      makeAttempt({
        id: 'real',
        input: 'Pikachu',
        reactionMs: 1200,
        writingMs: 800,
        reactionSlow: true,
        timestamp: 7,
      }),
    );
    const progress = next.progress[25];

    expect(progress.seen).toBe(1);
    expect(progress.reactionCount).toBe(1);
    expect(progress.reactionTotalMs).toBe(1200);
    expect(progress.bestReactionMs).toBe(1200);
    expect(progress.writingCount).toBe(1);
    expect(progress.writingTotalMs).toBe(800);
    expect(progress.slow).toBe(1);
    expect(computeStats(next.progress, [25]).averageReactionMs).toBe(1200);
    expect(computeStats(next.progress, [25]).averageWritingMs).toBe(800);
  });

  it('caps history at 2000 entries', () => {
    let state = activeState();
    for (let index = 0; index < 2001; index += 1) {
      state = recordAttempt(
        state,
        makeAttempt({ id: `attempt-${index}`, timestamp: index }),
      );
    }

    expect(state.history).toHaveLength(2000);
    expect(state.history[0].id).toBe('attempt-1');
    expect(state.history[state.history.length - 1].id).toBe('attempt-2000');
    expect(state.progress[25].seen).toBe(2001);
  });
});

describe('createAttempt', () => {
  it('computes slow flags and points from the writing limit', () => {
    const attempt = createAttempt(createParams);

    expect(attempt.id).toBe('fixed-id');
    expect(attempt.timestamp).toBe(42);
    expect(attempt.pokemonId).toBe(25);
    expect(attempt.reactionSlow).toBe(false);
    expect(attempt.writingSlow).toBe(false);
    expect(attempt.points).toBe(100);

    const slow = createAttempt({
      ...createParams,
      id: 'slow',
      reactionMs: 5001,
      writingMs: 2761,
    });
    expect(slow.reactionSlow).toBe(true);
    expect(slow.writingSlow).toBe(true);
  });

  it('uses the mobile writing limit', () => {
    const fast = createAttempt({
      ...createParams,
      id: 'mobile-fast',
      device: 'mobile',
      writingMs: 4650,
    });
    expect(fast.writingSlow).toBe(false);

    const slow = createAttempt({
      ...createParams,
      id: 'mobile-slow',
      device: 'mobile',
      writingMs: 4651,
    });
    expect(slow.writingSlow).toBe(true);
  });

  it('uses the dex-number length in name-to-number mode', () => {
    expect(
      createAttempt({
        ...createParams,
        id: 'number-fast',
        direction: 'name-to-number',
        writingMs: 2000,
      }).writingSlow,
    ).toBe(false);
    expect(
      createAttempt({
        ...createParams,
        id: 'number-slow',
        direction: 'name-to-number',
        writingMs: 2001,
      }).writingSlow,
    ).toBe(true);
  });

  it('derives points from the matched delta', () => {
    const confusion = createAttempt({
      ...createParams,
      id: 'confusion',
      match: {
        outcome: 'confusion',
        delta: 1,
        matchedId: 26,
        typoDistance: null,
      },
    });
    expect(confusion.points).toBe(50);
    expect(confusion.delta).toBe(1);
    expect(confusion.matchedId).toBe(26);
  });

  it('generates an id when none is supplied', () => {
    const attempt = createAttempt({ ...createParams, id: undefined });

    expect(typeof attempt.id).toBe('string');
    expect(attempt.id.length).toBeGreaterThan(0);
  });
});

describe('createProgress', () => {
  it('starts zeroed with the default SRS weight', () => {
    expect(createProgress()).toEqual({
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
      weight: 1,
      fastCorrectByDirection: { 'number-to-name': 0, 'name-to-number': 0 },
      lastReactionSlowByDirection: {
        'number-to-name': null,
        'name-to-number': null,
      },
      lastOutcomeByDirection: {
        'number-to-name': null,
        'name-to-number': null,
      },
      confusions: {},
    });
  });
});

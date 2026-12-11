import type { DeviceType, Settings, TypingCalibration } from '../types';

export type { DeviceType, TypingCalibration };

/** Seconds-per-character fallbacks used before calibration has samples. */
const DESKTOP_SECONDS_PER_CHAR = 0.12;
const MOBILE_SECONDS_PER_CHAR = 0.3;

/** Multiplier applied to the per-character writing allowance. */
const WRITING_MARGIN_MULTIPLIER = 1.5;

/** Bounds for the extra writing time added on top of the base margin. */
const MIN_EXTRA_MS = 500;
const MAX_EXTRA_MS = 30_000;

/** Calibration update parameters. */
const MIN_SAMPLE_MS = 100;
const MIN_CPS = 0.2;
const MAX_CPS = 25;
const EMA_ALPHA = 0.2;

export const DEFAULT_CALIBRATIONS: Record<DeviceType, TypingCalibration> = {
  desktop: { device: 'desktop', samples: 0, cpsEma: 0 },
  mobile: { device: 'mobile', samples: 0, cpsEma: 0 },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes the adaptive writing-time limit for one prompt.
 *
 * `secondsPerChar` is `1 / cpsEma` when the calibration has samples, otherwise
 * the device fallback (0.12 desktop / 0.30 mobile). The raw limit is
 * `writingBaseMs + nameLength * secondsPerChar * 1000 * 1.5` (the ×1000 turns
 * seconds into milliseconds), clamped to
 * `[writingBaseMs + 500, writingBaseMs + 30000]`. Deterministic for a given
 * input.
 */
export function writingLimitMs(
  nameLength: number,
  device: DeviceType,
  settings: Settings,
  calibration: TypingCalibration,
): number {
  const safeLength =
    Number.isFinite(nameLength) && nameLength > 0 ? nameLength : 0;

  const calibrated =
    calibration.samples > 0 &&
    Number.isFinite(calibration.cpsEma) &&
    calibration.cpsEma > 0;

  const secondsPerChar = calibrated
    ? 1 / calibration.cpsEma
    : device === 'mobile'
      ? MOBILE_SECONDS_PER_CHAR
      : DESKTOP_SECONDS_PER_CHAR;

  const raw =
    settings.writingBaseMs +
    safeLength * secondsPerChar * 1000 * WRITING_MARGIN_MULTIPLIER;

  return Math.round(
    clamp(
      raw,
      settings.writingBaseMs + MIN_EXTRA_MS,
      settings.writingBaseMs + MAX_EXTRA_MS,
    ),
  );
}

/**
 * Produces the next typing calibration from one writing sample.
 *
 * Samples below 100 ms, non-positive character counts and implausible speeds
 * (<0.2 or >25 cps) are ignored. Valid samples update a 0.2-alpha EMA and
 * increment the sample count.
 */
export function nextCalibration(
  calibration: TypingCalibration,
  writingMs: number,
  charCount: number,
): TypingCalibration {
  if (!Number.isFinite(writingMs) || writingMs < MIN_SAMPLE_MS) {
    return calibration;
  }
  if (!Number.isFinite(charCount) || charCount <= 0) {
    return calibration;
  }

  const cps = charCount / (writingMs / 1000);
  if (!Number.isFinite(cps) || cps < MIN_CPS || cps > MAX_CPS) {
    return calibration;
  }

  const hasPrior =
    calibration.samples > 0 &&
    Number.isFinite(calibration.cpsEma) &&
    calibration.cpsEma > 0;

  const cpsEma = hasPrior
    ? calibration.cpsEma + EMA_ALPHA * (cps - calibration.cpsEma)
    : cps;

  return {
    device: calibration.device,
    samples: calibration.samples + 1,
    cpsEma,
  };
}

/** Whether a reaction time exceeds the configured threshold. */
export function isReactionSlow(
  reactionMs: number,
  settings: Settings,
): boolean {
  return reactionMs > settings.reactionThresholdMs;
}

/** Whether a typing event should stop the reaction clock. */
export function shouldCaptureReaction(
  value: string,
  alreadyCaptured: boolean,
): boolean {
  if (alreadyCaptured) return false;
  return /[\p{L}\p{N}]/u.test(value);
}

/** Elapsed reaction time from the stimulus to the first typed character. */
export function reactionOfFirstInput(
  questionStartedAt: number | null,
  firstInputAt: number | null,
): number {
  if (questionStartedAt === null || firstInputAt === null) return 0;
  return Math.max(0, firstInputAt - questionStartedAt);
}

/** Elapsed writing time from the first typed character to submit. */
export function writingOfSubmit(
  writingStartAt: number | null,
  submittedAt: number,
): number {
  if (writingStartAt === null) return 0;
  return Math.max(0, submittedAt - writingStartAt);
}

/** Formats a duration in milliseconds as e.g. `0.84 s` or `12.3 s`. */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) {
    return '0.00 s';
  }
  const rounded = Number((ms / 1000).toFixed(2));
  return `${rounded < 10 ? rounded.toFixed(2) : rounded.toFixed(1)} s`;
}

/**
 * Best-effort device detection for calibration buckets. Safe to call in Node
 * tests (returns `desktop` when `window`/`matchMedia` are unavailable).
 */
export function detectDeviceType(): DeviceType {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return 'desktop';
  }
  try {
    return window.matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop';
  } catch {
    return 'desktop';
  }
}

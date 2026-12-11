import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type Settings, type TypingCalibration } from '../types';
import {
  DEFAULT_CALIBRATIONS,
  detectDeviceType,
  formatDuration,
  isReactionSlow,
  nextCalibration,
  reactionOfFirstInput,
  shouldCaptureReaction,
  writingLimitMs,
  writingOfSubmit,
} from './timing';

const settings: Settings = DEFAULT_SETTINGS;

function calibration(overrides: Partial<TypingCalibration> = {}): TypingCalibration {
  return { ...DEFAULT_CALIBRATIONS.desktop, ...overrides };
}

describe('writingLimitMs', () => {
  it('grows with the name length', () => {
    const short = writingLimitMs(5, 'desktop', settings, calibration());
    const medium = writingLimitMs(10, 'desktop', settings, calibration());
    const long = writingLimitMs(20, 'desktop', settings, calibration());

    expect(short).toBe(2400);
    expect(medium).toBe(3300);
    expect(long).toBe(5100);
    expect(short).toBeLessThan(medium);
    expect(medium).toBeLessThan(long);
  });

  it('allows more writing time on mobile than on desktop for the same length', () => {
    const desktop = writingLimitMs(10, 'desktop', settings, calibration());
    const mobile = writingLimitMs(10, 'mobile', settings, calibration());

    expect(desktop).toBe(3300);
    expect(mobile).toBe(6000);
    expect(mobile).toBeGreaterThan(desktop);
  });

  it('uses a calibration once it has samples', () => {
    const calibrated = calibration({ samples: 3, cpsEma: 5 });

    expect(writingLimitMs(10, 'desktop', settings, calibrated)).toBe(4500);
    expect(
      writingLimitMs(10, 'desktop', settings, calibration({ samples: 0, cpsEma: 5 })),
    ).toBe(3300);
  });

  it('clamps the extra allowance to at least 500 ms', () => {
    expect(writingLimitMs(0, 'desktop', settings, calibration())).toBe(2000);
    expect(writingLimitMs(1, 'mobile', settings, calibration())).toBe(2000);
  });

  it('clamps the extra allowance to at most 30000 ms', () => {
    expect(writingLimitMs(1000, 'desktop', settings, calibration())).toBe(31500);
    expect(writingLimitMs(1000, 'mobile', settings, calibration())).toBe(31500);
  });
});

describe('nextCalibration', () => {
  it('ignores samples shorter than 100 ms', () => {
    const current = calibration({ samples: 2, cpsEma: 4 });
    expect(nextCalibration(current, 99, 10)).toEqual(current);
  });

  it('ignores non-positive character counts and non-finite samples', () => {
    const current = calibration({ samples: 2, cpsEma: 4 });
    expect(nextCalibration(current, 1000, 0)).toEqual(current);
    expect(nextCalibration(current, 1000, -1)).toEqual(current);
    expect(nextCalibration(current, Number.NaN, 10)).toEqual(current);
    expect(nextCalibration(current, 1000, Number.POSITIVE_INFINITY)).toEqual(
      current,
    );
  });

  it('ignores implausibly slow and fast typing speeds', () => {
    const current = calibration({ samples: 2, cpsEma: 4 });
    expect(nextCalibration(current, 10_000, 1)).toEqual(current);
    expect(nextCalibration(current, 100, 1000)).toEqual(current);
  });

  it('seeds the EMA with the first valid sample and then moves toward later samples', () => {
    const empty = calibration();
    const first = nextCalibration(empty, 2000, 10);
    expect(first.samples).toBe(1);
    expect(first.cpsEma).toBeCloseTo(5, 10);

    const second = nextCalibration(first, 1000, 10);
    expect(second.samples).toBe(2);
    expect(second.cpsEma).toBeCloseTo(6, 10);

    expect(second.cpsEma).toBeGreaterThan(first.cpsEma);
    expect(second.cpsEma).toBeLessThan(10);
  });

  it('converges toward the measured cps with repeated samples', () => {
    let current = calibration({ samples: 1, cpsEma: 5 });
    for (let index = 0; index < 50; index += 1) {
      current = nextCalibration(current, 1000, 10);
    }

    expect(current.samples).toBe(51);
    expect(current.cpsEma).toBeCloseTo(10, 2);
  });

  it('preserves the device bucket', () => {
    const mobile = calibration({ device: 'mobile' });
    expect(nextCalibration(mobile, 1000, 5).device).toBe('mobile');
  });
});

describe('isReactionSlow', () => {
  it('treats exactly 5000 ms as fast and anything above as slow', () => {
    expect(isReactionSlow(4999, settings)).toBe(false);
    expect(isReactionSlow(5000, settings)).toBe(false);
    expect(isReactionSlow(5001, settings)).toBe(true);
  });

  it('uses the configured reaction threshold', () => {
    const custom: Settings = { ...settings, reactionThresholdMs: 1000 };
    expect(isReactionSlow(1000, custom)).toBe(false);
    expect(isReactionSlow(1001, custom)).toBe(true);
  });
});

describe('shouldCaptureReaction', () => {
  it('does not capture empty or whitespace-only input', () => {
    expect(shouldCaptureReaction('', false)).toBe(false);
    expect(shouldCaptureReaction(' ', false)).toBe(false);
    expect(shouldCaptureReaction('   ', false)).toBe(false);
    expect(shouldCaptureReaction('\n\t', false)).toBe(false);
  });

  it('captures the first letter or digit, including accented letters', () => {
    expect(shouldCaptureReaction('P', false)).toBe(true);
    expect(shouldCaptureReaction('p', false)).toBe(true);
    expect(shouldCaptureReaction('2', false)).toBe(true);
    expect(shouldCaptureReaction('ñ', false)).toBe(true);
    expect(shouldCaptureReaction('É', false)).toBe(true);
    expect(shouldCaptureReaction('25', false)).toBe(true);
    expect(shouldCaptureReaction(' Pikachu', false)).toBe(true);
  });

  it('does not capture punctuation or symbols on their own', () => {
    expect(shouldCaptureReaction('#', false)).toBe(false);
    expect(shouldCaptureReaction('-', false)).toBe(false);
  });

  it('stays frozen once a reaction has already been captured', () => {
    expect(shouldCaptureReaction('P', true)).toBe(false);
    expect(shouldCaptureReaction('25', true)).toBe(false);
    expect(shouldCaptureReaction('', true)).toBe(false);
    expect(shouldCaptureReaction(' ', true)).toBe(false);
  });
});

describe('reactionOfFirstInput', () => {
  it('returns zero when either timestamp is missing', () => {
    expect(reactionOfFirstInput(null, null)).toBe(0);
    expect(reactionOfFirstInput(null, 1500)).toBe(0);
    expect(reactionOfFirstInput(1000, null)).toBe(0);
  });

  it('returns the elapsed time between the stimulus and the first input', () => {
    expect(reactionOfFirstInput(1000, 2500)).toBe(1500);
    expect(reactionOfFirstInput(1000, 1000)).toBe(0);
  });

  it('never returns a negative reaction time', () => {
    expect(reactionOfFirstInput(2500, 1000)).toBe(0);
  });
});

describe('writingOfSubmit', () => {
  it('returns zero when writing never started', () => {
    expect(writingOfSubmit(null, 4000)).toBe(0);
  });

  it('returns the elapsed time between the first character and submit', () => {
    expect(writingOfSubmit(2500, 4000)).toBe(1500);
    expect(writingOfSubmit(4000, 4000)).toBe(0);
  });

  it('never returns a negative writing time', () => {
    expect(writingOfSubmit(4000, 2500)).toBe(0);
  });
});

describe('formatDuration', () => {
  it('formats milliseconds in seconds with adaptive precision', () => {
    expect(formatDuration(0)).toBe('0.00 s');
    expect(formatDuration(840)).toBe('0.84 s');
    expect(formatDuration(9999)).toBe('10.0 s');
    expect(formatDuration(10000)).toBe('10.0 s');
    expect(formatDuration(12345)).toBe('12.3 s');
  });

  it('falls back to zero for invalid or negative durations', () => {
    expect(formatDuration(-1)).toBe('0.00 s');
    expect(formatDuration(Number.NaN)).toBe('0.00 s');
    expect(formatDuration(Number.POSITIVE_INFINITY)).toBe('0.00 s');
  });
});

describe('detectDeviceType', () => {
  it('returns desktop in a Node environment without matchMedia', () => {
    expect(detectDeviceType()).toBe('desktop');
  });
});

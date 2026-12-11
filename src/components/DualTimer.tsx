import { useEffect, useState } from 'react';
import { formatDuration } from '../lib/timing';
import type { TimingSnapshot } from './gameTypes';

export interface DualTimerProps {
  timing: TimingSnapshot;
  reactionThresholdMs: number;
  writingLimitMs: number;
  /** Frozen once the answer has been submitted and feedback is shown. */
  frozen?: boolean;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }

    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(query.matches);

    const onChange = (event: MediaQueryListEvent) => {
      setReduced(event.matches);
    };

    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

function reactionTone(ratio: number): 'ok' | 'warn' | 'danger' {
  if (ratio >= 0.86) return 'danger';
  if (ratio >= 0.6) return 'warn';
  return 'ok';
}

function writingTone(ratio: number): 'ok' | 'warn' | 'danger' {
  if (ratio > 1) return 'danger';
  if (ratio >= 0.75) return 'warn';
  return 'ok';
}

function clampRatio(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * Two-phase answer clock: the reaction bar freezes on the first typed
 * character and the writing bar measures the submit window. It keeps ticking
 * with requestAnimationFrame until both phases are frozen.
 */
export default function DualTimer({
  timing,
  reactionThresholdMs,
  writingLimitMs,
  frozen = false,
}: DualTimerProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [now, setNow] = useState(() => performance.now());

  const reactionFrozen = frozen || timing.reactionEndAt !== null;
  const writingStarted = timing.writingStartAt !== null;
  const writingFrozen =
    frozen || !writingStarted || timing.writingEndAt !== null;
  const ticking = !reactionFrozen || !writingFrozen;

  useEffect(() => {
    if (!ticking || timing.questionStartedAt === null) return;

    let frame = 0;
    let lastUpdate = 0;

    const tick = (time: number) => {
      if (!reducedMotion || time - lastUpdate >= 200) {
        lastUpdate = time;
        setNow(performance.now());
      }
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ticking, reducedMotion, timing.questionStartedAt]);

  const safeReactionLimit = Math.max(1, reactionThresholdMs);
  const safeWritingLimit = Math.max(1, writingLimitMs);

  const reactionMs =
    timing.questionStartedAt === null
      ? 0
      : Math.max(
          0,
          (timing.reactionEndAt ?? (frozen ? timing.questionStartedAt : now)) -
            timing.questionStartedAt,
        );

  const writingMs =
    timing.writingStartAt === null
      ? 0
      : Math.max(
          0,
          (timing.writingEndAt ?? (frozen ? timing.writingStartAt : now)) -
            timing.writingStartAt,
        );

  const reactionRatio = reactionMs / safeReactionLimit;
  const writingRatio = writingMs / safeWritingLimit;
  const reactionBarRatio = clampRatio(reactionRatio);
  const writingBarRatio = clampRatio(writingRatio);
  const reactionSlow = reactionMs > safeReactionLimit;
  const writingSlow = writingMs > safeWritingLimit;

  if (timing.questionStartedAt === null) {
    return null;
  }

  return (
    <section className="dual-timer" aria-label="Cronómetro de respuesta">
      <div className="timer-row">
        <div className="timer-row__head">
          <span className="timer-row__label">Reacción</span>
          <span className="timer-row__value">
            {formatDuration(reactionMs)}
            {reactionSlow && (
              <span className="timer-row__flag" role="status">
                Lento
              </span>
            )}
          </span>
        </div>
        <div
          className="timer-bar"
          role="progressbar"
          aria-label="Tiempo de reacción"
          aria-valuemin={0}
          aria-valuemax={Math.round(safeReactionLimit)}
          aria-valuenow={Math.round(Math.min(reactionMs, safeReactionLimit))}
        >
          <span
            className={`timer-bar__fill timer-bar__fill--${reactionTone(reactionRatio)}`}
            style={{ width: `${reactionBarRatio * 100}%` }}
          />
        </div>
      </div>

      {writingStarted && (
        <div className="timer-row timer-row--writing">
          <div className="timer-row__head">
            <span className="timer-row__label">Escritura</span>
            <span className="timer-row__value">
              {formatDuration(writingMs)}
              {writingSlow && (
                <span className="timer-row__flag" role="status">
                  Fuera de margen
                </span>
              )}
            </span>
          </div>
          <div
            className="timer-bar"
            role="progressbar"
            aria-label="Tiempo de escritura"
            aria-valuemin={0}
            aria-valuemax={Math.round(safeWritingLimit)}
            aria-valuenow={Math.round(Math.min(writingMs, safeWritingLimit))}
          >
            <span
              className={`timer-bar__fill timer-bar__fill--${writingTone(writingRatio)}`}
              style={{ width: `${writingBarRatio * 100}%` }}
            />
          </div>
        </div>
      )}
    </section>
  );
}

// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import DualTimer from './DualTimer';

afterEach(cleanup);

describe('DualTimer', () => {
  it('flags an over-limit writing phase with danger styling', () => {
    render(
      <DualTimer
        timing={{
          questionStartedAt: 0,
          reactionEndAt: 50,
          writingStartAt: 100,
          writingEndAt: 2100,
        }}
        reactionThresholdMs={5000}
        writingLimitMs={1000}
        frozen
      />,
    );

    expect(screen.getByText('Fuera de margen')).toBeTruthy();
    expect(screen.queryByText('Lento')).toBeNull();

    const writingBar = screen.getByRole('progressbar', {
      name: 'Tiempo de escritura',
    });
    const writingFill = writingBar.querySelector('.timer-bar__fill');

    expect(writingFill?.className).toContain('timer-bar__fill--danger');
    expect(writingBar.getAttribute('aria-valuenow')).toBe('1000');
  });

  it('keeps the reaction flag off while the reaction is under the threshold', () => {
    render(
      <DualTimer
        timing={{
          questionStartedAt: 0,
          reactionEndAt: 1200,
          writingStartAt: 1300,
          writingEndAt: 1800,
        }}
        reactionThresholdMs={5000}
        writingLimitMs={5000}
        frozen
      />,
    );

    expect(screen.queryByText('Lento')).toBeNull();
    expect(screen.queryByText('Fuera de margen')).toBeNull();

    const reactionBar = screen.getByRole('progressbar', {
      name: 'Tiempo de reacción',
    });
    const reactionFill = reactionBar.querySelector('.timer-bar__fill');

    expect(reactionFill?.className).toContain('timer-bar__fill--ok');
    expect(reactionBar.getAttribute('aria-valuenow')).toBe('1200');
  });
});

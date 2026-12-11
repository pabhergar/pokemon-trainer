// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMemo, useState } from 'react';
import type { SessionConfig } from '../lib/session';
import { sessionPool } from '../lib/session';
import SetupScreen from './SetupScreen';

const INITIAL_CONFIG: SessionConfig = {
  mode: 'number-to-name',
  ranges: [
    {
      key: 'custom-1-10',
      from: 1,
      to: 10,
      label: '#0001–#0010',
      kind: 'custom',
    },
  ],
  spriteVisibility: 'feedback',
};

interface SetupHarnessProps {
  onStart: () => void;
}

/** Controlled SetupScreen, mirroring how App owns the session config. */
function SetupHarness({ onStart }: SetupHarnessProps) {
  const [config, setConfig] = useState<SessionConfig>(INITIAL_CONFIG);
  const rangePool = useMemo(() => sessionPool(config), [config]);

  return (
    <SetupScreen
      config={config}
      rangePool={rangePool}
      pool={rangePool}
      onConfigChange={setConfig}
      onStart={onStart}
    />
  );
}

afterEach(cleanup);

/**
 * jsdom does not implement the browser's default keyboard activation, so we
 * emulate it: an un-cancelled Enter on a submit button clicks the button.
 * The return value reports whether the app prevented the default action.
 */
function pressEnter(element: HTMLElement): boolean {
  const notPrevented = fireEvent.keyDown(element, {
    key: 'Enter',
    code: 'Enter',
  });

  if (
    notPrevented &&
    element instanceof HTMLButtonElement &&
    element.type === 'submit'
  ) {
    fireEvent.click(element);
  }

  return notPrevented;
}

function fillCustomRange(from: string, to: string) {
  fireEvent.change(screen.getByLabelText('Desde'), {
    target: { value: from },
  });
  fireEvent.change(screen.getByLabelText('Hasta'), {
    target: { value: to },
  });
}

describe('SetupScreen custom range Enter handling', () => {
  it('adds a range from Enter in Desde without starting the session', () => {
    const onStart = vi.fn();
    render(<SetupHarness onStart={onStart} />);

    fillCustomRange('25', '26');
    const notPrevented = pressEnter(screen.getByLabelText('Desde'));

    expect(notPrevented).toBe(false);
    expect(onStart).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: 'Quitar #0025–#0026' }),
    ).toBeTruthy();
  });

  it('adds a range from Enter in Hasta without starting the session', () => {
    const onStart = vi.fn();
    render(<SetupHarness onStart={onStart} />);

    fillCustomRange('58', '59');
    const notPrevented = pressEnter(screen.getByLabelText('Hasta'));

    expect(notPrevented).toBe(false);
    expect(onStart).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: 'Quitar #0058–#0059' }),
    ).toBeTruthy();
  });

  it('shows an error and does not start for invalid ranges', () => {
    const onStart = vi.fn();
    render(<SetupHarness onStart={onStart} />);

    const cases = [
      {
        from: '',
        to: '25',
        message: 'Introduce un número entero en ambos campos.',
      },
      {
        from: '59',
        to: '25',
        message: 'El ID «Desde» no puede ser mayor que «Hasta».',
      },
      {
        from: '1',
        to: '2000',
        message: 'Los IDs deben estar entre 1 y 1025.',
      },
    ];

    for (const entry of cases) {
      fillCustomRange(entry.from, entry.to);
      pressEnter(screen.getByLabelText('Desde'));

      expect(screen.getByRole('alert').textContent).toContain(entry.message);
      expect(onStart).not.toHaveBeenCalled();
    }
  });
});

describe('SetupScreen start button', () => {
  it('starts the session when Enter activates the submit button', () => {
    const onStart = vi.fn();
    render(<SetupHarness onStart={onStart} />);

    const startButton = screen.getByRole('button', {
      name: 'Empezar entrenamiento',
    });
    expect(startButton.getAttribute('type')).toBe('submit');

    const notPrevented = pressEnter(startButton);

    expect(notPrevented).toBe(true);
    expect(onStart).toHaveBeenCalledTimes(1);
  });
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionConfig } from '../lib/session';
import SetupScreen from './SetupScreen';

const INITIAL_CONFIG: SessionConfig = {
  mode: 'number-to-name',
  generations: [1],
  spriteVisibility: 'silhouette',
};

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
    element.type === 'submit' &&
    !element.disabled
  ) {
    fireEvent.click(element);
  }

  return notPrevented;
}

function renderSetup(overrides: Partial<SessionConfig> = {}) {
  const onStart = vi.fn();
  const config: SessionConfig = { ...INITIAL_CONFIG, ...overrides };

  render(<SetupScreen initialConfig={config} onStart={onStart} />);

  return { onStart };
}

function generationButton(generation: number): HTMLButtonElement {
  return screen.getByRole('button', {
    name: new RegExp(`Generación ${generation}\\b`),
  }) as HTMLButtonElement;
}

describe('SetupScreen generations', () => {
  it('multi-selects Gen 1 + Gen 2 and starts with the selected scope', () => {
    const { onStart } = renderSetup();

    fireEvent.click(generationButton(2));

    expect(generationButton(1).getAttribute('aria-pressed')).toBe('true');
    expect(generationButton(2).getAttribute('aria-pressed')).toBe('true');
    expect(
      screen.getByText(/251 Pokémon únicos/),
    ).toBeTruthy();
    expect(screen.getByText('Generaciones 1–2')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'Empezar entrenamiento' }),
    );

    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onStart).toHaveBeenCalledWith({
      mode: 'number-to-name',
      generations: [1, 2],
      spriteVisibility: 'silhouette',
    });
  });

  it('selects every generation with "Todas" and clears with "Limpiar"', () => {
    const { onStart } = renderSetup();

    fireEvent.click(screen.getByRole('button', { name: 'Todas' }));

    expect(screen.getByText('Generaciones 1–9')).toBeTruthy();
    expect(screen.getByText(/1025 Pokémon únicos/)).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'Empezar entrenamiento' }),
    );
    expect(onStart).toHaveBeenCalledWith({
      mode: 'number-to-name',
      generations: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      spriteVisibility: 'silhouette',
    });

    onStart.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }));

    expect(screen.getByText('Ninguna generación seleccionada.')).toBeTruthy();
    expect(generationButton(1).getAttribute('aria-pressed')).toBe('false');

    const startButton = screen.getByRole('button', {
      name: 'Empezar entrenamiento',
    }) as HTMLButtonElement;
    expect(startButton.disabled).toBe(true);

    pressEnter(startButton);
    expect(onStart).not.toHaveBeenCalled();
  });

  it('emits the selected mode and sprite visibility', () => {
    const { onStart } = renderSetup({
      mode: 'number-to-name',
      spriteVisibility: 'feedback',
    });

    fireEvent.click(screen.getByRole('radio', { name: /Puntos débiles/ }));
    fireEvent.click(screen.getByRole('radio', { name: /Siempre visible/ }));
    fireEvent.click(generationButton(3));

    expect(
      screen.getByText(
        /El repaso de puntos débiles usa solo los intentos de esta sesión/,
      ),
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'Empezar entrenamiento' }),
    );

    expect(onStart).toHaveBeenCalledWith({
      mode: 'weak',
      generations: [1, 3],
      spriteVisibility: 'always',
    });
  });
});

describe('SetupScreen session scope note', () => {
  it('explains that mastery is scoped to the session and selected generations', () => {
    renderSetup();

    expect(
      screen.getByText(
        /El dominio se mide solo en esta sesión y se reinicia al empezar otra/,
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(/se calcula para las generaciones elegidas/),
    ).toBeTruthy();
  });
});

describe('SetupScreen start button', () => {
  it('starts the session when Enter activates the submit button', () => {
    const { onStart } = renderSetup();

    const startButton = screen.getByRole('button', {
      name: 'Empezar entrenamiento',
    });
    expect(startButton.getAttribute('type')).toBe('submit');

    const notPrevented = pressEnter(startButton);

    expect(notPrevented).toBe(true);
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onStart).toHaveBeenCalledWith({
      mode: 'number-to-name',
      generations: [1],
      spriteVisibility: 'silhouette',
    });
  });
});

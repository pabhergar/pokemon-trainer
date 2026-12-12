// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppState, PokemonProgress } from '../types';
import {
  createInitialState,
  createProgress,
  startSession,
} from '../lib/storage';
import StatsScreen from './StatsScreen';

function progress(overrides: Partial<PokemonProgress> = {}): PokemonProgress {
  return { ...createProgress(), ...overrides };
}

function masteredProgress(): PokemonProgress {
  return progress({
    seen: 2,
    correct: 2,
    fastCorrectByDirection: { 'number-to-name': 1, 'name-to-number': 1 },
    lastOutcomeByDirection: {
      'number-to-name': 'correct',
      'name-to-number': 'correct',
    },
    lastReactionSlowByDirection: {
      'number-to-name': false,
      'name-to-number': false,
    },
  });
}

function sessionState(
  generations: number[],
  entries: Record<number, PokemonProgress> = {},
): AppState {
  const state = startSession(
    createInitialState(),
    { mode: 'bidirectional', generations, spriteVisibility: 'feedback' },
    Date.UTC(2026, 0, 1, 12),
  );
  state.progress = entries;
  return state;
}

/**
 * Asserts that no score card/label/value is rendered. Anchored/exact patterns
 * keep the legitimate "Puntos débiles" mode label from causing a false pass.
 */
function expectNoScoreUi(scope: HTMLElement = document.body) {
  expect(within(scope).queryByTestId('score')).toBeNull();
  expect(scope.querySelector('[class*="score"]')).toBeNull();
  expect(within(scope).queryByText(/^puntuaci[oó]n/i)).toBeNull();
  expect(within(scope).queryByText(/^puntos$/i)).toBeNull();
  expect(
    within(scope).queryByRole('heading', { name: /^puntuaci[oó]n/i }),
  ).toBeNull();

  const metricLabels = Array.from(scope.querySelectorAll('dt')).map(
    (label) => label.textContent?.trim(),
  );
  expect(metricLabels).not.toContain('Puntuación');
  expect(metricLabels).not.toContain('Puntos');
}

afterEach(cleanup);

describe('StatsScreen without a session', () => {
  it('shows the empty state and links back to setup', () => {
    const onExit = vi.fn();
    render(<StatsScreen state={createInitialState()} onExit={onExit} />);

    expect(
      screen.getByText(
        'Inicia una sesión para ver el dominio de tus generaciones.',
      ),
    ).toBeTruthy();
    expectNoScoreUi();

    fireEvent.click(screen.getByRole('button', { name: 'Ir a configurar' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});

describe('StatsScreen with a session', () => {
  it('renders overall pool-scoped metrics and one card per generation', () => {
    const state = sessionState([1, 2], {
      25: masteredProgress(),
      26: progress({
        seen: 1,
        incorrect: 1,
        lastOutcomeByDirection: {
          'number-to-name': 'wrong',
          'name-to-number': null,
        },
      }),
    });

    render(<StatsScreen state={state} onExit={() => {}} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Generaciones 1–2' }),
    ).toBeTruthy();

    for (const label of [
      'Pokémon de la selección',
      'Practicados',
      'Dominio',
      'Acierto',
      'Reacción media',
      'Escritura media',
    ]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }

    expectNoScoreUi();

    const generationHeadings = screen.getAllByRole('heading', { level: 3 });
    expect(generationHeadings.map((heading) => heading.textContent)).toEqual([
      'Generación 1',
      'Generación 2',
    ]);

    // 251 selected Pokémon, 151 + 100 in the per-generation cards.
    expect(screen.getAllByText('251').length).toBeGreaterThan(0);
    expect(screen.getAllByText('151').length).toBeGreaterThan(0);
    expect(screen.getAllByText('100').length).toBeGreaterThan(0);

    // Mastery is relative to the selected pool (251), not the national dex.
    expect(screen.getByText('0.4%')).toBeTruthy();
    expect(screen.getByText('0.7%')).toBeTruthy();
    expect(screen.getAllByText('0.0%').length).toBeGreaterThan(0);
    expect(screen.queryByText('0.1%')).toBeNull();
  });

  it('does not render the heatmap, the 1025 grid, per-Pokémon detail or a score', () => {
    const { container } = render(
      <StatsScreen
        state={sessionState([1], { 25: masteredProgress() })}
        onExit={() => {}}
      />,
    );

    expect(container.querySelector('[id*="heatmap"]')).toBeNull();
    expect(screen.queryByText('1025')).toBeNull();
    expect(screen.queryByRole('heading', { name: /#0025/ })).toBeNull();
    expect(screen.queryByText('Pikachu')).toBeNull();
    expectNoScoreUi(container);
  });

  it('shows the top confusions scoped to the selected pool', () => {
    const state = sessionState([1], {
      25: progress({
        seen: 1,
        confusions: { 26: 3 },
      }),
      152: progress({
        seen: 1,
        confusions: { 1: 9 },
      }),
    });

    render(<StatsScreen state={state} onExit={() => {}} />);

    expect(screen.getByText('#0025')).toBeTruthy();
    expect(screen.getByText('Pikachu')).toBeTruthy();
    expect(screen.getByText('#0026')).toBeTruthy();
    expect(screen.getByText('Raichu')).toBeTruthy();
    expect(screen.getByLabelText('3 confusiones')).toBeTruthy();
    expect(screen.getByText('×3')).toBeTruthy();
    // A confusion whose target generation is outside the session is ignored.
    expect(screen.queryByText('×9')).toBeNull();
  });

  it('shows an empty confusions message when there are none', () => {
    render(
      <StatsScreen state={sessionState([1], {})} onExit={() => {}} />,
    );

    expect(
      screen.getByText(
        /Todavía no hay confusiones registradas en esta sesión/,
      ),
    ).toBeTruthy();
  });
});

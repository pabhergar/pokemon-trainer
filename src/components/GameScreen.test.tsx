// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect, useState } from 'react';
import type { AppState } from '../types';
import type { SessionConfig } from '../lib/session';
import { createInitialState } from '../lib/storage';
import GameScreen from './GameScreen';

vi.mock('../data', () => {
  const names = [
    { id: 25, name: 'Pikachu', generation: 1 },
    { id: 26, name: 'Raichu', generation: 1 },
    { id: 58, name: 'Growlithe', generation: 1 },
    { id: 59, name: 'Arcanine', generation: 1 },
  ];
  const byId = new Map(names.map((pokemon) => [pokemon.id, pokemon]));

  return {
    POKEMON_NAMES: names,
    nameIndex: byId,
    getPokemonName: (id: number) => byId.get(id),
    loadGeneration: vi.fn(),
    loadGenerations: vi.fn(),
    loadAllGenerations: vi.fn(),
    indexById: (pokemon: typeof names) =>
      new Map(pokemon.map((entry) => [entry.id, entry])),
  };
});

vi.mock('./useSpriteMap', () => {
  const sprite = 'data:image/png;base64,AAAA';
  const sprites = new Map([
    [25, { id: 25, name: 'Pikachu', generation: 1, sprite }],
    [26, { id: 26, name: 'Raichu', generation: 1, sprite }],
    [58, { id: 58, name: 'Growlithe', generation: 1, sprite }],
    [59, { id: 59, name: 'Arcanine', generation: 1, sprite }],
  ]);

  return {
    useSpriteMap: () => ({
      sprites,
      resolved: new Set([1]),
      failed: new Set<number>(),
      requestGenerations: vi.fn(),
    }),
  };
});

const CONFIG: SessionConfig = {
  mode: 'name-to-number',
  ranges: [
    {
      key: 'custom-25-26',
      from: 25,
      to: 26,
      label: '#0025–#0026',
      kind: 'custom',
    },
    {
      key: 'custom-58-59',
      from: 58,
      to: 59,
      label: '#0058–#0059',
      kind: 'custom',
    },
  ],
  spriteVisibility: 'feedback',
};

interface HarnessProps {
  config: SessionConfig;
  onState?: (state: AppState) => void;
}

/** Holds the real AppState and re-renders exactly like App does. */
function Harness({ config, onState }: HarnessProps) {
  const [state, setState] = useState<AppState>(() => createInitialState());

  useEffect(() => {
    onState?.(state);
  }, [onState, state]);

  return (
    <GameScreen
      state={state}
      onStateChange={setState}
      device="desktop"
      config={config}
      onExit={() => {}}
    />
  );
}

function renderGame() {
  let latest = createInitialState();
  const onState = (state: AppState) => {
    latest = state;
  };

  render(<Harness config={CONFIG} onState={onState} />);

  return { getState: () => latest };
}

async function waitForQuestion() {
  await screen.findByLabelText('Escribe el número');
}

async function advanceClock(ms = 10) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

function answer(value: string) {
  const input = screen.getByLabelText('Escribe el número') as HTMLInputElement;
  fireEvent.change(input, { target: { value } });
}

function submit() {
  const input = screen.getByLabelText('Escribe el número') as HTMLInputElement;
  fireEvent.submit(input.closest('form') as HTMLFormElement);
}

beforeEach(() => {
  // chooseNext with Math.random() === 0 picks the first available pool entry.
  vi.spyOn(Math, 'random').mockReturnValue(0);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('GameScreen answer field', () => {
  it('uses a numeric keyboard with mobile rewriting aids disabled', async () => {
    renderGame();
    const input = (await screen.findByLabelText(
      'Escribe el número',
    )) as HTMLInputElement;

    expect(input.getAttribute('type')).toBe('text');
    expect(input.getAttribute('inputmode')).toBe('numeric');
    expect(input.getAttribute('pattern')).toBe('[0-9#]*');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('autocorrect')).toBe('off');
    expect(input.getAttribute('autocapitalize')).toBe('off');
    expect(input.getAttribute('spellcheck')).toBe('false');
    expect(input.getAttribute('enterkeyhint')).toBe('send');
  });

  it('announces the current stimulus in a polite live region', async () => {
    const { container } = render((<Harness config={CONFIG} />));

    await waitForQuestion();

    const live = container.querySelector(
      '.visually-hidden[aria-live="polite"]',
    );
    expect(live).not.toBeNull();
    expect(live?.textContent).toBe('Nueva pregunta: Pikachu');
  });
});

describe('GameScreen submit flow', () => {
  it('records one correct attempt with positive reaction time', async () => {
    const { getState } = renderGame();

    await waitForQuestion();
    await advanceClock();
    answer('25');
    submit();

    const feedbackTitle = await screen.findByRole('heading', {
      name: 'Correcto',
    });
    await waitFor(() => expect(getState().history).toHaveLength(1));

    const state = getState();
    const attempt = state.history[0];
    expect(attempt).toMatchObject({
      pokemonId: 25,
      direction: 'name-to-number',
      input: '25',
      outcome: 'correct',
      delta: 0,
      matchedId: 25,
    });
    expect(attempt.reactionMs).toBeGreaterThan(0);
    expect(attempt.writingMs).toBeGreaterThanOrEqual(0);
    expect(attempt.points).toBeGreaterThan(0);
    expect(state.score).toBe(attempt.points);

    const feedback = feedbackTitle.closest('section') as HTMLElement;
    expect(within(feedback).getByText('Puntos')).toBeTruthy();
    expect(within(feedback).getByText('Reacción')).toBeTruthy();
    expect(within(feedback).getByText('Escritura')).toBeTruthy();
    expect(within(feedback).getByText(String(attempt.points))).toBeTruthy();
  });

  it('reports a confusion with delta and comparison text for a nearby number', async () => {
    const { getState } = renderGame();

    await waitForQuestion();
    await advanceClock();
    answer('26');
    submit();

    await screen.findByRole('heading', { name: 'Confusión' });
    await waitFor(() => expect(getState().history).toHaveLength(1));

    const attempt = getState().history[0];
    expect(attempt.outcome).toBe('confusion');
    expect(attempt.delta).toBe(1);
    expect(attempt.matchedId).toBe(26);
    expect(screen.getByLabelText('Distancia en la Pokédex: 1')).toBeTruthy();
    expect(screen.getByText('Δ = 1')).toBeTruthy();
    expect(screen.getByText('Tu respuesta')).toBeTruthy();
    expect(screen.getByText('Correcto')).toBeTruthy();
  });

  it('records a skip with empty input and no timing samples', async () => {
    const { getState } = renderGame();

    await waitForQuestion();
    await advanceClock();
    fireEvent.click(screen.getByRole('button', { name: 'No lo sé' }));

    await screen.findByRole('heading', { name: 'No lo sé' });
    await waitFor(() => expect(getState().history).toHaveLength(1));

    const state = getState();
    const attempt = state.history[0];
    expect(attempt.input).toBe('');
    expect(attempt.reactionMs).toBe(0);
    expect(attempt.writingMs).toBe(0);
    expect(state.progress[25].seen).toBe(1);
    expect(state.progress[25].reactionCount).toBe(0);
    expect(state.progress[25].writingCount).toBe(0);
    expect(state.progress[25].slow).toBe(0);
  });

  it('freezes reaction at the first character and writing at the first character', async () => {
    let clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);

    const { getState } = renderGame();
    await waitForQuestion();

    // First character at +1000 ms, the rest at +2500 ms, submit at +4000 ms.
    clock = 1000;
    answer('2');
    clock = 2500;
    answer('25');
    clock = 4000;

    const form = screen
      .getByLabelText('Escribe el número')
      .closest('form') as HTMLFormElement;
    fireEvent.submit(form);
    // A second submit in the same tick must not record another attempt.
    fireEvent.submit(form);

    await screen.findByRole('heading', { name: 'Correcto' });
    await waitFor(() => expect(getState().history).toHaveLength(1));

    const attempt = getState().history[0];
    // Reaction ends at the first character (+1000), not at submit (+4000).
    expect(attempt.reactionMs).toBe(1000);
    // Writing starts at the first character, so it lasts 4000 - 1000 ms.
    expect(attempt.writingMs).toBe(3000);

    // The frozen feedback shows both times.
    expect(screen.getAllByText('1.00 s').length).toBeGreaterThan(0);
    expect(screen.getAllByText('3.00 s').length).toBeGreaterThan(0);

    await advanceClock();
    expect(getState().history).toHaveLength(1);
  });

  it('focuses Siguiente and advances without duplicating the attempt', async () => {
    const { getState } = renderGame();

    await waitForQuestion();
    await advanceClock();
    answer('25');
    submit();

    const nextButton = await screen.findByRole('button', {
      name: 'Siguiente',
    });
    await waitFor(() =>
      expect(document.activeElement).toBe(nextButton),
    );
    await waitFor(() => expect(getState().history).toHaveLength(1));

    fireEvent.click(nextButton);

    await screen.findByRole('heading', { name: 'Raichu' });
    expect(screen.queryByRole('heading', { name: 'Correcto' })).toBeNull();
    expect(getState().history).toHaveLength(1);

    await advanceClock();
    answer('26');
    submit();

    await screen.findByRole('heading', { name: 'Correcto' });
    await waitFor(() => expect(getState().history).toHaveLength(2));
  });
});

// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

vi.mock('./data', () => {
  const names = [
    { id: 25, name: 'Pikachu', generation: 1 },
    { id: 26, name: 'Raichu', generation: 1 },
    { id: 152, name: 'Chikorita', generation: 2 },
    { id: 153, name: 'Bayleef', generation: 2 },
  ];
  const byId = new Map(names.map((pokemon) => [pokemon.id, pokemon]));

  return {
    POKEMON_NAMES: names,
    nameIndex: byId,
    getPokemonName: (id: number) => byId.get(id),
    loadGeneration: vi.fn(),
    loadGenerations: vi.fn(),
  };
});

vi.mock('./components/useSpriteMap', () => {
  const sprite = 'data:image/png;base64,AAAA';
  const sprites = new Map([
    [25, { id: 25, name: 'Pikachu', generation: 1, sprite }],
    [26, { id: 26, name: 'Raichu', generation: 1, sprite }],
    [152, { id: 152, name: 'Chikorita', generation: 2, sprite }],
    [153, { id: 153, name: 'Bayleef', generation: 2, sprite }],
  ]);
  const requestGenerations = vi.fn();

  return {
    useSpriteMap: () => ({
      sprites,
      resolved: new Set([1, 2]),
      failed: new Set<number>(),
      requestGenerations,
    }),
  };
});

const SESSION_NOTE =
  'El dominio es solo de esta sesión y se reinicia al empezar otra.';

function generationButton(generation: number): HTMLButtonElement {
  return screen.getByRole('button', {
    name: new RegExp(`Generación ${generation}\\b`),
  }) as HTMLButtonElement;
}

async function startSessionWithGenerationsOneAndTwo() {
  fireEvent.click(generationButton(2));

  expect(generationButton(1).getAttribute('aria-pressed')).toBe('true');
  expect(generationButton(2).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText('Generaciones 1–2')).toBeTruthy();

  fireEvent.click(
    screen.getByRole('button', { name: 'Empezar entrenamiento' }),
  );
  await screen.findByRole('heading', { level: 1, name: 'Bidireccional' });
}

function openStats() {
  fireEvent.click(screen.getByRole('button', { name: 'Estadísticas' }));
}

async function expectSessionScopedStats() {
  await screen.findByRole('heading', {
    level: 1,
    name: 'Generaciones 1–2',
  });
  expect(screen.getByText(SESSION_NOTE)).toBeTruthy();

  const poolCard = screen
    .getByText('Pokémon de la selección')
    .closest('div') as HTMLElement;
  // The mocked data has four names spread over generations 1 and 2.
  expect(within(poolCard).getByText('4')).toBeTruthy();
}

beforeEach(() => {
  localStorage.clear();
  // Deterministic weighted pick: the first pool entry.
  vi.spyOn(Math, 'random').mockReturnValue(0);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('App session integration', () => {
  it('keeps the session scope and generations stable across Stats, Settings and setup', async () => {
    render(<App />);

    await startSessionWithGenerationsOneAndTwo();

    openStats();
    await expectSessionScopedStats();

    fireEvent.click(screen.getByRole('button', { name: 'Ajustes' }));
    await screen.findByRole('heading', { level: 1, name: 'Ajustes' });

    openStats();
    await expectSessionScopedStats();

    // Leaving Stats goes back to setup with the previous session scope.
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    await screen.findByRole('heading', {
      level: 1,
      name: 'Entrena tu Pokédex',
    });
    expect(generationButton(1).getAttribute('aria-pressed')).toBe('true');
    expect(generationButton(2).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByText(/Generaciones 1–2/).length).toBeGreaterThan(0);

    // Re-opening Stats still reflects the same session.
    openStats();
    await expectSessionScopedStats();
  });

  it('starts a fresh session that resets the previous session scope', async () => {
    render(<App />);

    await startSessionWithGenerationsOneAndTwo();
    openStats();
    await expectSessionScopedStats();

    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    await screen.findByRole('heading', {
      level: 1,
      name: 'Entrena tu Pokédex',
    });

    // Deselect Gen 2 so the next session only covers Gen 1.
    fireEvent.click(generationButton(2));
    fireEvent.click(
      screen.getByRole('button', { name: 'Empezar entrenamiento' }),
    );
    await screen.findByRole('heading', { level: 1, name: 'Bidireccional' });

    openStats();
    await screen.findByRole('heading', {
      level: 1,
      name: 'Generación 1',
    });
    expect(screen.getByText(SESSION_NOTE)).toBeTruthy();

    const poolCard = screen
      .getByText('Pokémon de la selección')
      .closest('div') as HTMLElement;
    // Only the two Gen 1 mock names remain in scope.
    expect(within(poolCard).getByText('2')).toBeTruthy();

    // Wait for any pending state/persistence effects before teardown.
    await waitFor(() =>
      expect(screen.queryByText('Generaciones 1–2')).toBeNull(),
    );
  });
});

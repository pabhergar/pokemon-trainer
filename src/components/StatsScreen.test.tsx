// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Attempt } from '../types';
import { createInitialState, recordAttempt } from '../lib/storage';
import StatsScreen from './StatsScreen';

vi.mock('../data', () => ({
  POKEMON_NAMES: [],
  getPokemonName: (id: number) =>
    id === 25 ? { id: 25, name: 'Pikachu', generation: 1 } : undefined,
  indexById: (pokemon: Array<{ id: number }>) =>
    new Map(pokemon.map((entry) => [entry.id, entry])),
  loadAllGenerations: vi.fn().mockResolvedValue([]),
}));

const skippedAttempt: Attempt = {
  id: 'skipped-25',
  pokemonId: 25,
  direction: 'number-to-name',
  input: '',
  outcome: 'wrong',
  delta: null,
  matchedId: null,
  typoDistance: null,
  reactionMs: 0,
  writingMs: 0,
  reactionSlow: false,
  writingSlow: false,
  points: 0,
  device: 'desktop',
  timestamp: 1,
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('StatsScreen detail', () => {
  it('shows "Sin datos" for the last reaction of a skipped Pokémon', async () => {
    const state = recordAttempt(createInitialState(), skippedAttempt);

    render(<StatsScreen state={state} onExit={() => {}} />);

    await waitFor(() =>
      expect(screen.queryByText(/Cargando los/)).toBeNull(),
    );

    const cell = document.getElementById('heatmap-cell-25');
    expect(cell).not.toBeNull();
    fireEvent.click(cell as HTMLElement);

    await screen.findByRole('heading', { name: /#0025 · Pikachu/ });

    // The skipped direction has a real outcome but no reaction sample.
    const directionRow = screen
      .getByText('Número → Pokémon')
      .closest('div') as HTMLElement;
    expect(within(directionRow).getByText('Fallo')).toBeTruthy();
    expect(within(directionRow).getByText('Sin datos')).toBeTruthy();
  });
});

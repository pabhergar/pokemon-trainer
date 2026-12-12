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
import type { AppState, Pokemon, PokemonProgress } from '../types';
import {
  createInitialState,
  createProgress,
  startSession,
} from '../lib/storage';
import { formatDexId } from '../lib/display';
import type { SpriteMapStore } from './useSpriteMap';
import StatsScreen from './StatsScreen';

const useSpriteMapMock = vi.hoisted(() => vi.fn());

vi.mock('./useSpriteMap', () => ({
  useSpriteMap: useSpriteMapMock,
}));

function pokemon(id: number, generation: number, name = `Pokémon ${id}`): Pokemon {
  return {
    id,
    name,
    generation,
    sprite: `data:image/png;base64,sprite-${id}`,
  };
}

function spriteStore(overrides: Partial<SpriteMapStore> = {}): SpriteMapStore {
  return {
    sprites: new Map(),
    resolved: new Set(),
    failed: new Set(),
    requestGenerations: vi.fn(),
    ...overrides,
  };
}

function readySpriteStore(): SpriteMapStore {
  return spriteStore({
    sprites: new Map([[25, pokemon(25, 1, 'Pikachu')]]),
    resolved: new Set([1, 2]),
  });
}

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

function heatmap(): HTMLElement {
  return screen.getByRole('region', { name: 'Mapa de calor de la sesión' });
}

function confusions(): HTMLElement {
  return screen.getByRole('region', { name: 'Confusiones más frecuentes' });
}

function cell(id: number, scope: HTMLElement = heatmap()): HTMLElement {
  return within(scope).getByRole('button', {
    name: new RegExp(`^${formatDexId(id)} `),
  });
}

function cellIds(scope: HTMLElement): number[] {
  return Array.from(scope.querySelectorAll<HTMLElement>('.heatmap__cell')).map(
    (entry) => Number(entry.id.replace('heatmap-cell-', '')),
  );
}

/** Maps each `dt` label in a scope to the text of its sibling `dd`. */
function definitionFacts(scope: HTMLElement): Record<string, string> {
  const facts: Record<string, string> = {};
  for (const term of Array.from(scope.querySelectorAll('dt'))) {
    const value = term.parentElement?.querySelector('dd');
    if (value) {
      facts[term.textContent?.trim() ?? ''] = value.textContent?.trim() ?? '';
    }
  }
  return facts;
}

/** Returns the direction row that owns the given visible direction label. */
function directionRow(detail: HTMLElement, label: string): HTMLElement {
  const term = within(detail).getByText(label);
  const row = term.parentElement;
  if (!row) throw new Error(`Direction row not found for "${label}"`);
  return row;
}

/** Reads the badge value rendered right after a visible "Resultado:"/"Velocidad:" label. */
function labelledValue(row: HTMLElement, label: string): string {
  const term = within(row).getByText(label);
  return term.nextElementSibling?.textContent?.trim() ?? '';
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

beforeEach(() => {
  useSpriteMapMock.mockReset();
  useSpriteMapMock.mockReturnValue(readySpriteStore());
});

afterEach(cleanup);

describe('StatsScreen without a session', () => {
  it('shows the empty state, no heatmap and links back to setup', () => {
    const onExit = vi.fn();
    render(<StatsScreen state={createInitialState()} onExit={onExit} />);

    expect(
      screen.getByText(
        'Inicia una sesión para ver el dominio de tus generaciones.',
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole('region', { name: 'Mapa de calor de la sesión' }),
    ).toBeNull();
    expect(document.querySelector('[id*="heatmap"]')).toBeNull();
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

    const breakdown = screen.getByRole('region', {
      name: 'Dominio por generación',
    });
    const generationHeadings = within(breakdown).getAllByRole('heading', {
      level: 3,
    });
    expect(generationHeadings.map((heading) => heading.textContent)).toEqual([
      'Generación 1',
      'Generación 2',
    ]);

    // 251 selected Pokémon overall, 151 + 100 in the per-generation cards.
    expect(screen.getAllByText('251').length).toBeGreaterThan(0);
    expect(within(breakdown).getAllByText('151').length).toBeGreaterThan(0);
    expect(within(breakdown).getAllByText('100').length).toBeGreaterThan(0);

    // Mastery is relative to the selected pool (251), not the national dex.
    expect(screen.getByText('0.4%')).toBeTruthy();
    expect(screen.getByText('0.7%')).toBeTruthy();
    expect(screen.getAllByText('0.0%').length).toBeGreaterThan(0);
    expect(screen.queryByText('0.1%')).toBeNull();
  });

  it('renders the session heatmap with only the Gen 1+2 pool ids', () => {
    const state = sessionState([1, 2], { 25: masteredProgress() });
    render(<StatsScreen state={state} onExit={() => {}} />);

    const map = heatmap();
    expect(
      within(map).getByRole('heading', { name: 'Mapa de calor de la sesión' }),
    ).toBeTruthy();

    // Exactly #0001-#0251 (Gen 1 + Gen 2), in pool order.
    expect(cellIds(map)).toEqual(
      Array.from({ length: 251 }, (_, index) => index + 1),
    );
    expect(map.querySelector('#heatmap-cell-252')).toBeNull();
    expect(map.querySelector('#heatmap-cell-386')).toBeNull();
    expect(within(map).getByText('251 Pokémon en la vista')).toBeTruthy();

    // The heatmap is the session map, not a global 1025 dex claim.
    expect(screen.queryByText('1025')).toBeNull();
    expectNoScoreUi();
  });

  it('filters the heatmap by generation and restores all with "Todas"', () => {
    render(<StatsScreen state={sessionState([1, 2])} onExit={() => {}} />);

    expect(cellIds(heatmap())).toHaveLength(251);
    expect(
      within(heatmap())
        .getByRole('button', { name: /^Todas/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');

    fireEvent.click(
      within(heatmap()).getByRole('button', { name: /^Gen 2/ }),
    );

    expect(
      within(heatmap())
        .getByRole('button', { name: /^Gen 2/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(cellIds(heatmap())).toEqual(
      Array.from({ length: 100 }, (_, index) => index + 152),
    );
    expect(heatmap().querySelector('#heatmap-cell-151')).toBeNull();
    expect(within(heatmap()).getByText('100 Pokémon en la vista')).toBeTruthy();

    fireEvent.click(
      within(heatmap()).getByRole('button', { name: /^Todas/ }),
    );

    expect(cellIds(heatmap())).toHaveLength(251);
    expect(heatmap().querySelector('#heatmap-cell-1')).not.toBeNull();
    expect(heatmap().querySelector('#heatmap-cell-251')).not.toBeNull();
    expect(within(heatmap()).getByText('251 Pokémon en la vista')).toBeTruthy();

    fireEvent.click(
      within(heatmap()).getByRole('button', { name: /^Gen 1/ }),
    );

    expect(cellIds(heatmap())).toEqual(
      Array.from({ length: 151 }, (_, index) => index + 1),
    );
    expect(heatmap().querySelector('#heatmap-cell-152')).toBeNull();
    expect(within(heatmap()).getByText('151 Pokémon en la vista')).toBeTruthy();
  });

  it('shows the four mastery statuses in the legend', () => {
    render(<StatsScreen state={sessionState([1, 2])} onExit={() => {}} />);

    const legend = within(heatmap()).getByRole('list', {
      name: 'Leyenda del mapa de calor',
    });
    for (const label of [
      'Sin practicar',
      'Débil o lento',
      'Parcial',
      'Dominado',
    ]) {
      expect(within(legend).getByText(label)).toBeTruthy();
    }
  });

  it('reflects session mastery in cell labels/classes and ignores out-of-pool progress', () => {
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
      27: progress({
        seen: 1,
        correct: 1,
        fastCorrectByDirection: { 'number-to-name': 1, 'name-to-number': 0 },
      }),
      // Gen 3 is not part of the session; its progress must not leak in.
      252: masteredProgress(),
    });

    render(<StatsScreen state={state} onExit={() => {}} />);

    const map = heatmap();
    expect(cell(25, map).className).toContain('heatmap__cell--mastered');
    expect(cell(26, map).className).toContain('heatmap__cell--weak');
    expect(cell(27, map).className).toContain('heatmap__cell--partial');
    expect(cell(28, map).className).toContain('heatmap__cell--unpracticed');

    expect(cell(25, map).getAttribute('aria-label')).toContain(
      '#0025 Pikachu',
    );
    expect(cell(25, map).getAttribute('aria-label')).toContain('Dominado');
    expect(cell(26, map).getAttribute('aria-label')).toContain('Débil o lento');
    expect(cell(27, map).getAttribute('aria-label')).toContain('Parcial');
    expect(cell(28, map).getAttribute('aria-label')).toContain('Sin practicar');
    expect(cell(1, map).className).toContain('heatmap__cell--unpracticed');

    // Every rendered cell exposes number + name + status.
    for (const button of Array.from(
      map.querySelectorAll<HTMLElement>('.heatmap__cell'),
    )) {
      expect(button.getAttribute('aria-label')).toMatch(/^#\d{4} .+: .+/);
    }

    expect(map.querySelector('#heatmap-cell-252')).toBeNull();
  });

  it('renders aria-hidden status glyphs while keeping the status in the cell label', () => {
    const state = sessionState([1], {
      25: masteredProgress(),
      26: progress({
        seen: 1,
        incorrect: 1,
        lastOutcomeByDirection: {
          'number-to-name': 'wrong',
          'name-to-number': null,
        },
      }),
      27: progress({
        seen: 1,
        correct: 1,
        fastCorrectByDirection: { 'number-to-name': 1, 'name-to-number': 0 },
      }),
    });

    render(<StatsScreen state={state} onExit={() => {}} />);

    const expectations: Array<[id: number, glyph: string, status: string]> = [
      [25, '✓', 'Dominado'],
      [26, '!', 'Débil o lento'],
      [27, '~', 'Parcial'],
      [28, '·', 'Sin practicar'],
    ];

    for (const [id, glyphText, status] of expectations) {
      const button = cell(id);
      const glyph = button.querySelector<HTMLElement>(
        '.heatmap__status-glyph',
      );
      expect(glyph?.textContent).toBe(glyphText);
      expect(glyph?.getAttribute('aria-hidden')).toBe('true');
      expect(button.getAttribute('aria-label')).toContain(status);
      expect(button.getAttribute('aria-label')).not.toContain(glyphText);
    }
  });

  it('exposes aria-expanded on cells and no aria-live on the detail panel', () => {
    render(<StatsScreen state={sessionState([1, 2])} onExit={() => {}} />);

    const map = heatmap();
    const target = cell(25, map);

    // Cells are disclosure controls: aria-expanded, never aria-pressed.
    expect(target.getAttribute('aria-expanded')).toBe('false');
    expect(target.hasAttribute('aria-pressed')).toBe(false);
    expect(map.querySelector('.heatmap__cell[aria-pressed]')).toBeNull();
    for (const button of Array.from(
      map.querySelectorAll<HTMLElement>('.heatmap__cell'),
    )) {
      expect(button.hasAttribute('aria-expanded')).toBe(true);
    }

    // Filter chips keep using aria-pressed for the active generation.
    expect(
      within(map)
        .getByRole('button', { name: /^Todas/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');

    fireEvent.click(target);

    const detail = screen.getByRole('region', { name: '#0025 · Pikachu' });
    expect(detail.getAttribute('aria-live')).toBeNull();
    expect(cell(25, map).getAttribute('aria-expanded')).toBe('true');
    expect(cell(26, map).getAttribute('aria-expanded')).toBe('false');
    expect(map.querySelector('.heatmap__cell[aria-pressed]')).toBeNull();

    fireEvent.keyDown(detail, { key: 'Escape' });
    expect(cell(25, map).getAttribute('aria-expanded')).toBe('false');
  });

  it('groups the last outcome per direction with labelled result and speed values', () => {
    const state = sessionState([1], {
      25: progress({
        seen: 2,
        lastOutcomeByDirection: {
          'number-to-name': 'correct',
          'name-to-number': 'confusion',
        },
        lastReactionSlowByDirection: {
          'number-to-name': false,
          'name-to-number': null,
        },
      }),
    });

    render(<StatsScreen state={state} onExit={() => {}} />);
    fireEvent.click(cell(25));

    const detail = screen.getByRole('region', { name: '#0025 · Pikachu' });
    expect(
      within(detail).getByText('Último resultado por sentido'),
    ).toBeTruthy();

    const numberToName = directionRow(detail, 'Número → Pokémon');
    expect(labelledValue(numberToName, 'Resultado:')).toBe('Acierto');
    expect(labelledValue(numberToName, 'Velocidad:')).toBe('Rápido');

    const nameToNumber = directionRow(detail, 'Pokémon → Número');
    expect(labelledValue(nameToNumber, 'Resultado:')).toBe(
      'Fallo por confusión',
    );
    expect(labelledValue(nameToNumber, 'Velocidad:')).toBe('Sin datos');
  });

  it('shows "Sin datos" for a missing outcome while keeping the recorded speed', () => {
    const state = sessionState([1], {
      25: progress({
        seen: 1,
        lastOutcomeByDirection: {
          'number-to-name': null,
          'name-to-number': null,
        },
        lastReactionSlowByDirection: {
          'number-to-name': true,
          'name-to-number': false,
        },
      }),
    });

    render(<StatsScreen state={state} onExit={() => {}} />);
    fireEvent.click(cell(25));

    const detail = screen.getByRole('region', { name: '#0025 · Pikachu' });

    const numberToName = directionRow(detail, 'Número → Pokémon');
    expect(labelledValue(numberToName, 'Resultado:')).toBe('Sin datos');
    expect(labelledValue(numberToName, 'Velocidad:')).toBe('Lento');

    const nameToNumber = directionRow(detail, 'Pokémon → Número');
    expect(labelledValue(nameToNumber, 'Resultado:')).toBe('Sin datos');
    expect(labelledValue(nameToNumber, 'Velocidad:')).toBe('Rápido');

    // The combined empty message is reserved for rows with neither value.
    expect(
      within(detail).queryByText('Sin datos en esta dirección'),
    ).toBeNull();
  });

  it('renders one empty-direction message when both outcome and speed are missing', () => {
    const state = sessionState([1], {
      25: progress({
        seen: 1,
        lastOutcomeByDirection: {
          'number-to-name': 'correct',
          'name-to-number': null,
        },
        lastReactionSlowByDirection: {
          'number-to-name': false,
          'name-to-number': null,
        },
      }),
    });

    render(<StatsScreen state={state} onExit={() => {}} />);
    fireEvent.click(cell(25));

    const detail = screen.getByRole('region', { name: '#0025 · Pikachu' });
    expect(
      within(detail).getAllByText('Sin datos en esta dirección'),
    ).toHaveLength(1);
    expect(within(detail).queryByText('Sin datos')).toBeNull();

    const numberToName = directionRow(detail, 'Número → Pokémon');
    expect(labelledValue(numberToName, 'Resultado:')).toBe('Acierto');
    expect(labelledValue(numberToName, 'Velocidad:')).toBe('Rápido');

    const nameToNumber = directionRow(detail, 'Pokémon → Número');
    expect(
      within(nameToNumber).getByText('Sin datos en esta dirección'),
    ).toBeTruthy();
  });

  it('closes the detail but keeps focus on a cell that survives the filter change', async () => {
    render(<StatsScreen state={sessionState([1, 2])} onExit={() => {}} />);

    fireEvent.click(cell(25));
    const detail = screen.getByRole('region', { name: '#0025 · Pikachu' });
    await waitFor(() => expect(document.activeElement).toBe(detail));

    // #0025 belongs to Gen 1, so the cell stays visible after filtering.
    fireEvent.click(
      within(heatmap()).getByRole('button', { name: /^Gen 1/ }),
    );

    await waitFor(() =>
      expect(
        screen.queryByRole('region', { name: '#0025 · Pikachu' }),
      ).toBeNull(),
    );

    expect(cell(25)).not.toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        document.getElementById('heatmap-cell-25'),
      ),
    );
    expect(document.activeElement?.id).toBe('heatmap-cell-25');
  });

  it('closes the detail when the filter changes and focuses a valid fallback', async () => {
    render(<StatsScreen state={sessionState([1, 2])} onExit={() => {}} />);

    fireEvent.click(cell(25));
    const detail = screen.getByRole('region', { name: '#0025 · Pikachu' });
    await waitFor(() => expect(document.activeElement).toBe(detail));

    fireEvent.click(
      within(heatmap()).getByRole('button', { name: /^Gen 2/ }),
    );

    await waitFor(() =>
      expect(
        screen.queryByRole('region', { name: '#0025 · Pikachu' }),
      ).toBeNull(),
    );

    await waitFor(() => {
      const active = document.activeElement;
      expect(active).not.toBe(document.body);
      expect(
        active?.id === 'heatmap-filter' || active?.id === 'heatmap-title',
      ).toBe(true);
    });
  });

  it('opens the detail panel from a cell and closes it with Escape, restoring focus', async () => {
    const state = sessionState([1], {
      25: progress({
        seen: 4,
        correct: 3,
        incorrect: 1,
        reactionCount: 2,
        reactionTotalMs: 2400,
        bestReactionMs: 1000,
        writingCount: 2,
        writingTotalMs: 3000,
        weight: 2.5,
        fastCorrectByDirection: { 'number-to-name': 1, 'name-to-number': 0 },
        lastOutcomeByDirection: {
          'number-to-name': 'correct',
          'name-to-number': 'confusion',
        },
        lastReactionSlowByDirection: {
          'number-to-name': false,
          'name-to-number': null,
        },
        confusions: { 26: 2 },
      }),
    });

    render(<StatsScreen state={state} onExit={() => {}} />);

    const target = cell(25);
    expect(target.getAttribute('aria-label')).toContain('Parcial');
    expect(target.getAttribute('aria-label')).toContain('reacción media 1.20 s');
    expect(target.getAttribute('aria-label')).toContain('escritura media 1.50 s');

    fireEvent.click(target);

    const detail = screen.getByRole('region', { name: '#0025 · Pikachu' });
    expect(
      within(detail).getByRole('heading', { name: '#0025 · Pikachu' }),
    ).toBeTruthy();
    expect(within(detail).getByText('Estado: Parcial')).toBeTruthy();

    const facts = definitionFacts(detail);
    expect(facts.Visto).toBe('4');
    expect(facts.Correcto).toBe('3');
    expect(facts.Incorrecto).toBe('1');
    expect(facts.Peso).toBe('2.50');
    expect(facts['Reacción media']).toBe('1.20 s');
    expect(facts['Mejor reacción']).toBe('1.00 s');
    expect(facts['Escritura media']).toBe('1.50 s');
    expect(within(detail).getByLabelText('2 confusiones')).toBeTruthy();
    expect(within(detail).getByText('Raichu')).toBeTruthy();

    fireEvent.keyDown(detail, { key: 'Escape' });

    await waitFor(() =>
      expect(
        screen.queryByRole('region', { name: '#0025 · Pikachu' }),
      ).toBeNull(),
    );
    await waitFor(() => expect(document.activeElement).toBe(cell(25)));
  });

  it('returns focus to the originating cell when the detail closes with the button', async () => {
    render(
      <StatsScreen
        state={sessionState([1], { 25: masteredProgress() })}
        onExit={() => {}}
      />,
    );

    fireEvent.click(cell(25));
    const detail = screen.getByRole('region', { name: '#0025 · Pikachu' });
    fireEvent.click(
      within(detail).getByRole('button', { name: 'Cerrar detalle' }),
    );

    await waitFor(() =>
      expect(
        screen.queryByRole('region', { name: '#0025 · Pikachu' }),
      ).toBeNull(),
    );
    await waitFor(() => expect(document.activeElement).toBe(cell(25)));
  });

  it('notes that the session map resets with a new session', () => {
    render(<StatsScreen state={sessionState([1, 2])} onExit={() => {}} />);

    expect(
      within(heatmap()).getByText(
        'Mapa de la sesión actual; se reinicia al empezar otra.',
      ),
    ).toBeTruthy();
  });

  it('shows loading placeholders while the sprites are pending', () => {
    useSpriteMapMock.mockReturnValue(spriteStore());
    render(<StatsScreen state={sessionState([1])} onExit={() => {}} />);

    const map = heatmap();
    expect(
      within(map).getByText('Cargando los sprites de la selección…'),
    ).toBeTruthy();
    expect(map.querySelectorAll('.heatmap__sprite--placeholder')).toHaveLength(
      151,
    );
    expect(map.querySelectorAll('img.heatmap__sprite')).toHaveLength(0);
  });

  it('shows the failed notice and placeholders when sprites fail to load', () => {
    useSpriteMapMock.mockReturnValue(
      spriteStore({ failed: new Set([1]) }),
    );
    render(<StatsScreen state={sessionState([1])} onExit={() => {}} />);

    const map = heatmap();
    expect(
      within(map).getByText(
        /Algunos sprites no se pudieron cargar; se muestran las celdas con su número\./,
      ),
    ).toBeTruthy();
    expect(map.querySelectorAll('.heatmap__sprite--placeholder')).toHaveLength(
      151,
    );
    expect(map.querySelectorAll('img.heatmap__sprite')).toHaveLength(0);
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

    const section = confusions();
    expect(within(section).getByText('#0025')).toBeTruthy();
    expect(within(section).getByText('Pikachu')).toBeTruthy();
    expect(within(section).getByText('#0026')).toBeTruthy();
    expect(within(section).getByText('Raichu')).toBeTruthy();
    expect(within(section).getByLabelText('3 confusiones')).toBeTruthy();
    expect(within(section).getByText('×3')).toBeTruthy();
    // A confusion whose source generation is outside the session is ignored.
    expect(within(section).queryByText('×9')).toBeNull();
    expect(within(section).queryByText('#0152')).toBeNull();
  });

  it('shows an empty confusions message when there are none', () => {
    render(<StatsScreen state={sessionState([1])} onExit={() => {}} />);

    expect(
      within(confusions()).getByText(
        /Todavía no hay confusiones registradas en esta sesión/,
      ),
    ).toBeTruthy();
  });
});

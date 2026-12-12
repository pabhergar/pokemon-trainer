import { GENERATIONS } from '../data/generations';
import { formatRange } from '../lib/display';
import {
  normalizeGenerations,
  sessionScopeLabel,
} from '../lib/session';

export interface GenerationSelectorProps {
  value: number[];
  onChange: (gens: number[]) => void;
}

const ALL_GENERATIONS = GENERATIONS.map((generation) => generation.gen);

export default function GenerationSelector({
  value,
  onChange,
}: GenerationSelectorProps) {
  const selected = normalizeGenerations(value);
  const selectedSet = new Set(selected);
  const selectedCount = GENERATIONS.filter((generation) =>
    selectedSet.has(generation.gen),
  ).reduce((total, generation) => total + generation.count, 0);
  const scopeLabel = sessionScopeLabel(selected);

  function toggleGeneration(generation: number) {
    if (selectedSet.has(generation)) {
      onChange(selected.filter((entry) => entry !== generation));
      return;
    }
    onChange(normalizeGenerations([...selected, generation]));
  }

  return (
    <section
      className="panel generation-selector"
      aria-labelledby="generation-selector-title"
    >
      <div className="panel__header">
        <div>
          <h2 id="generation-selector-title" className="panel__title">
            Generaciones
          </h2>
          <p className="panel__hint">
            Elige una generación o combina varias. El dominio se calcula sobre
            esta selección.
          </p>
        </div>
        <div className="generation-selector__actions">
          <button
            type="button"
            className="button button--ghost"
            onClick={() => onChange(ALL_GENERATIONS)}
            disabled={selected.length === ALL_GENERATIONS.length}
          >
            Todas
          </button>
          <button
            type="button"
            className="button button--ghost"
            onClick={() => onChange([])}
            disabled={selected.length === 0}
          >
            Limpiar
          </button>
        </div>
      </div>

      <div className="chip-grid chip-grid--generations">
        {GENERATIONS.map((generation) => {
          const active = selectedSet.has(generation.gen);
          return (
            <button
              key={generation.gen}
              type="button"
              className="chip"
              aria-pressed={active}
              onClick={() => toggleGeneration(generation.gen)}
            >
              <span className="chip__title">{generation.label}</span>
              <span className="chip__meta">
                {formatRange(generation.startId, generation.endId)} ·{' '}
                {generation.count}
              </span>
            </button>
          );
        })}
      </div>

      <p
        className="generation-selector__summary"
        aria-live="polite"
        role="status"
      >
        {selected.length === 0
          ? 'Ninguna generación seleccionada.'
          : `${scopeLabel} · ${selectedCount} Pokémon únicos`}
      </p>
    </section>
  );
}

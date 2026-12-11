import { useState, type KeyboardEvent } from 'react';
import { GENERATIONS } from '../data/generations';
import { MAX_DEX_ID } from '../types';
import { formatRange } from '../lib/display';
import { generationRange, type RangeSelection } from '../lib/session';

const BLOCK_SIZES = [10, 20, 25, 50] as const;
type BlockSize = (typeof BLOCK_SIZES)[number];

export interface RangeSelectorProps {
  ranges: RangeSelection[];
  onChange: (ranges: RangeSelection[]) => void;
}

interface BlockGroup {
  generation: (typeof GENERATIONS)[number];
  blocks: RangeSelection[];
}

function buildBlockGroups(
  generationIds: Set<number>,
  blockSize: number,
): BlockGroup[] {
  const generations =
    generationIds.size > 0
      ? GENERATIONS.filter((generation) => generationIds.has(generation.gen))
      : [...GENERATIONS];

  return generations.map((generation) => {
    const blocks: RangeSelection[] = [];
    for (
      let from = generation.startId;
      from <= generation.endId;
      from += blockSize
    ) {
      const to = Math.min(generation.endId, from + blockSize - 1);
      blocks.push({
        key: `block-${generation.gen}-${from}-${to}`,
        from,
        to,
        label: formatRange(from, to),
        kind: 'block',
      });
    }
    return { generation, blocks };
  });
}

function selectedGenerationIds(ranges: RangeSelection[]): Set<number> {
  const ids = new Set<number>();
  for (const range of ranges) {
    if (range.kind !== 'generation') continue;
    const match = /^gen-(\d+)$/.exec(range.key);
    if (match) {
      ids.add(Number(match[1]));
    }
  }
  return ids;
}

function parseBound(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isInteger(value) ? value : null;
}

export default function RangeSelector({
  ranges,
  onChange,
}: RangeSelectorProps) {
  const [blockSize, setBlockSize] = useState<BlockSize>(10);
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [error, setError] = useState<string | null>(null);

  const generationIds = selectedGenerationIds(ranges);
  const blockGroups = buildBlockGroups(generationIds, blockSize);

  function toggleRange(candidate: RangeSelection) {
    if (ranges.some((range) => range.key === candidate.key)) {
      onChange(ranges.filter((range) => range.key !== candidate.key));
      return;
    }
    onChange([...ranges, candidate]);
  }

  function toggleGeneration(generation: number) {
    const candidate = generationRange(generation);
    if (candidate) {
      toggleRange(candidate);
    }
  }

  function removeRange(key: string) {
    onChange(ranges.filter((range) => range.key !== key));
  }

  function handleAddCustom() {
    const from = parseBound(customFrom);
    const to = parseBound(customTo);

    if (from === null || to === null) {
      setError('Introduce un número entero en ambos campos.');
      return;
    }
    if (from < 1 || from > MAX_DEX_ID || to < 1 || to > MAX_DEX_ID) {
      setError(`Los IDs deben estar entre 1 y ${MAX_DEX_ID}.`);
      return;
    }
    if (from > to) {
      setError('El ID «Desde» no puede ser mayor que «Hasta».');
      return;
    }
    if (ranges.some((range) => range.from === from && range.to === to)) {
      setError('Ese rango ya está seleccionado.');
      return;
    }

    setError(null);
    onChange([
      ...ranges,
      {
        key: `custom-${from}-${to}`,
        from,
        to,
        label: formatRange(from, to),
        kind: 'custom',
      },
    ]);
    setCustomFrom('');
    setCustomTo('');
  }

  function handleCustomKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    handleAddCustom();
  }

  return (
    <section className="panel range-selector" aria-labelledby="range-title">
      <div className="panel__header">
        <div>
          <h2 id="range-title" className="panel__title">
            Rangos de entrenamiento
          </h2>
          <p className="panel__hint">
            Combina generaciones, bloques fijos y rangos personalizados.
          </p>
        </div>
        <button
          type="button"
          className="button button--ghost"
          onClick={() => onChange([])}
          disabled={ranges.length === 0}
        >
          Limpiar
        </button>
      </div>

      <div className="range-section">
        <h3 className="range-section__title">Generaciones</h3>
        <div className="chip-grid chip-grid--generations">
          {GENERATIONS.map((generation) => {
            const selected = generationIds.has(generation.gen);
            return (
              <button
                key={generation.gen}
                type="button"
                className="chip"
                aria-pressed={selected}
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
      </div>

      <div className="range-section">
        <div className="range-section__header">
          <h3 className="range-section__title">Bloques fijos</h3>
          <div className="segmented" role="group" aria-label="Tamaño del bloque">
            {BLOCK_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                className="segmented__option"
                aria-pressed={blockSize === size}
                onClick={() => setBlockSize(size)}
              >
                {size}
              </button>
            ))}
          </div>
        </div>
        <p className="range-section__note">
          Se generan a partir de las generaciones seleccionadas, o de todas si
          no hay ninguna.
        </p>
        <div className="block-scroll" role="group" aria-label="Bloques de IDs">
          {blockGroups.map(({ generation, blocks }) => (
            <div key={generation.gen} className="block-group">
              <p className="block-group__title">{generation.label}</p>
              <div className="chip-grid chip-grid--blocks">
                {blocks.map((block) => {
                  const selected = ranges.some(
                    (range) => range.key === block.key,
                  );
                  return (
                    <button
                      key={block.key}
                      type="button"
                      className="chip chip--block"
                      aria-pressed={selected}
                      onClick={() => toggleRange(block)}
                    >
                      <span className="chip__title">{block.label}</span>
                      <span className="chip__meta">
                        {block.to - block.from + 1} Pokémon
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="range-section">
        <h3 className="range-section__title">Rango personalizado</h3>
        <div className="custom-range">
          <div className="field">
            <label htmlFor="custom-from">Desde</label>
            <input
              id="custom-from"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_DEX_ID}
              step={1}
              value={customFrom}
              onChange={(event) => {
                setCustomFrom(event.target.value);
                setError(null);
              }}
              onKeyDown={handleCustomKeyDown}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'custom-range-error' : undefined}
            />
          </div>
          <div className="field">
            <label htmlFor="custom-to">Hasta</label>
            <input
              id="custom-to"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_DEX_ID}
              step={1}
              value={customTo}
              onChange={(event) => {
                setCustomTo(event.target.value);
                setError(null);
              }}
              onKeyDown={handleCustomKeyDown}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'custom-range-error' : undefined}
            />
          </div>
          <button
            type="button"
            className="button button--secondary"
            onClick={handleAddCustom}
          >
            Añadir rango
          </button>
        </div>
        {error && (
          <p id="custom-range-error" className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>

      <div className="range-section">
        <h3 className="range-section__title">Rangos seleccionados</h3>
        {ranges.length === 0 ? (
          <p className="range-section__note">Todavía no hay rangos activos.</p>
        ) : (
          <ul className="selected-ranges">
            {ranges.map((range) => (
              <li key={range.key}>
                <button
                  type="button"
                  className="chip chip--removable"
                  onClick={() => removeRange(range.key)}
                  aria-label={`Quitar ${range.label}`}
                >
                  <span>{range.label}</span>
                  <span className="chip__remove" aria-hidden="true">
                    ×
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

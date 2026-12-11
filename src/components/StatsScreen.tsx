import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getPokemonName,
  indexById,
  loadAllGenerations,
  POKEMON_NAMES,
} from '../data';
import { GENERATIONS } from '../data/generations';
import { formatDexId } from '../lib/display';
import { DEFAULT_WEIGHT } from '../lib/srs';
import {
  computeStats,
  masteryStatus,
  type MasteryStatus,
} from '../lib/stats';
import { formatDuration } from '../lib/timing';
import {
  MAX_DEX_ID,
  type AppState,
  type Direction,
  type Outcome,
  type Pokemon,
  type PokemonProgress,
} from '../types';
import Sprite from './Sprite';

export interface StatsScreenProps {
  state: AppState;
  onExit: () => void;
}

type GenerationFilter = 'all' | number;

const STATUS_LABELS: Record<MasteryStatus, string> = {
  unpracticed: 'Sin practicar',
  weak: 'Débil',
  partial: 'Parcial',
  mastered: 'Dominado',
};

const OUTCOME_LABELS: Record<Outcome, string> = {
  correct: 'Correcto',
  'correct-typo': 'Correcto con errata',
  confusion: 'Confusión',
  wrong: 'Fallo',
};

const DIRECTION_LABELS: Record<Direction, string> = {
  'number-to-name': 'Número → Pokémon',
  'name-to-number': 'Pokémon → Número',
};

const DIRECTIONS: readonly Direction[] = [
  'number-to-name',
  'name-to-number',
];

function pokemonName(id: number): string {
  return getPokemonName(id)?.name ?? `Pokémon ${id}`;
}

function confusionEntries(
  progress: PokemonProgress | undefined,
): Array<{ id: number; count: number }> {
  if (!progress) return [];
  return Object.entries(progress.confusions)
    .map(([id, count]) => ({ id: Number(id), count }))
    .filter((entry) => Number.isInteger(entry.id) && entry.count > 0)
    .sort(
      (a, b) => b.count - a.count || a.id - b.id,
    );
}

export default function StatsScreen({ state, onExit }: StatsScreenProps) {
  const [sprites, setSprites] = useState<ReadonlyMap<number, Pokemon> | null>(
    null,
  );
  const [filter, setFilter] = useState<GenerationFilter>('all');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const detailRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let active = true;

    loadAllGenerations()
      .then((pokemon) => {
        if (active) {
          setSprites(indexById(pokemon));
        }
      })
      .catch(() => {
        if (active) {
          setSprites(new Map());
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => computeStats(state, MAX_DEX_ID), [state]);
  const reactionThresholdSeconds = (
    state.settings.reactionThresholdMs / 1000
  ).toFixed(1);

  const visibleIds = useMemo(() => {
    if (filter === 'all') {
      return Array.from({ length: MAX_DEX_ID }, (_, index) => index + 1);
    }
    const generation = GENERATIONS.find((entry) => entry.gen === filter);
    if (!generation) {
      return [];
    }
    return Array.from(
      { length: generation.endId - generation.startId + 1 },
      (_, index) => generation.startId + index,
    );
  }, [filter]);

  const selectedProgress =
    selectedId !== null ? state.progress[selectedId] : undefined;
  const selectedStatus = masteryStatus(selectedProgress);
  const selectedAverageReaction =
    selectedProgress && selectedProgress.reactionCount > 0
      ? selectedProgress.reactionTotalMs / selectedProgress.reactionCount
      : null;
  const selectedAverageWriting =
    selectedProgress && selectedProgress.writingCount > 0
      ? selectedProgress.writingTotalMs / selectedProgress.writingCount
      : null;

  useEffect(() => {
    if (selectedId !== null) {
      detailRef.current?.focus();
    }
  }, [selectedId]);

  function closeDetail() {
    const id = selectedId;
    setSelectedId(null);
    if (id !== null) {
      requestAnimationFrame(() => {
        document.getElementById(`heatmap-cell-${id}`)?.focus();
      });
    }
  }

  return (
    <section className="screen stats-screen" aria-labelledby="stats-title">
      <div className="screen-heading">
        <p className="eyebrow">Progreso</p>
        <h1 id="stats-title">Estadísticas</h1>
        <p className="screen-heading__lead">
          Dominio de la Pokédex Nacional, confusiones frecuentes y detalle de
          cada entrada. Todo se calcula en tu dispositivo.
        </p>
      </div>

      <dl className="stats-metrics">
        <div className="stat-card">
          <dt>Pokédex dominada</dt>
          <dd>{stats.masteredPercent.toFixed(1)}%</dd>
          <span className="stat-card__meta">
            {stats.masteredCount} de {MAX_DEX_ID} a menos de{' '}
            {reactionThresholdSeconds} s en ambos sentidos
          </span>
        </div>
        <div className="stat-card">
          <dt>Practicados</dt>
          <dd>{stats.practicedCount}</dd>
          <span className="stat-card__meta">Pokémon vistos al menos una vez</span>
        </div>
        <div className="stat-card">
          <dt>Acierto</dt>
          <dd>{Math.round(stats.accuracy * 100)}%</dd>
          <span className="stat-card__meta">Sobre los intentos registrados</span>
        </div>
        <div className="stat-card">
          <dt>Reacción media</dt>
          <dd>
            {stats.averageReactionMs === null
              ? '—'
              : formatDuration(stats.averageReactionMs)}
          </dd>
          <span className="stat-card__meta">Desde el estímulo hasta teclear</span>
        </div>
        <div className="stat-card">
          <dt>Escritura media</dt>
          <dd>
            {stats.averageWritingMs === null
              ? '—'
              : formatDuration(stats.averageWritingMs)}
          </dd>
          <span className="stat-card__meta">Desde el primer carácter hasta enviar</span>
        </div>
        <div className="stat-card">
          <dt>Puntuación total</dt>
          <dd>{stats.score.toLocaleString('es-ES')}</dd>
          <span className="stat-card__meta">Puntos acumulados</span>
        </div>
        <div className="stat-card">
          <dt>Intentos totales</dt>
          <dd>{stats.totalAttempts}</dd>
          <span className="stat-card__meta">Respuestas registradas</span>
        </div>
      </dl>

      <section className="panel confusions" aria-labelledby="confusions-title">
        <div className="panel__header">
          <div>
            <h2 className="panel__title" id="confusions-title">
              Confusiones más frecuentes
            </h2>
            <p className="panel__hint">
              Pokémon que confundes con otro de la Pokédex.
            </p>
          </div>
        </div>

        {stats.topConfusions.length === 0 ? (
          <p className="stats-empty">
            Todavía no hay confusiones registradas. Sigue entrenando para ver
            aquí tus mezclas habituales.
          </p>
        ) : (
          <ol className="confusion-list">
            {stats.topConfusions.map((entry) => (
              <li
                key={`${entry.pokemonId}-${entry.confusedWithId}`}
                className="confusion-row"
              >
                <div className="confusion-row__pokemon">
                  <Sprite
                    pokemon={sprites?.get(entry.pokemonId)}
                    size="sm"
                    label={`Pokémon objetivo ${pokemonName(entry.pokemonId)}`}
                  />
                  <span className="confusion-row__text">
                    <span className="confusion-row__id">
                      {formatDexId(entry.pokemonId)}
                    </span>
                    <span className="confusion-row__name">
                      {pokemonName(entry.pokemonId)}
                    </span>
                  </span>
                </div>
                <span className="confusion-row__arrow" aria-hidden="true">
                  →
                </span>
                <div className="confusion-row__pokemon">
                  <Sprite
                    pokemon={sprites?.get(entry.confusedWithId)}
                    size="sm"
                    label={`Confundido con ${pokemonName(entry.confusedWithId)}`}
                  />
                  <span className="confusion-row__text">
                    <span className="confusion-row__id">
                      {formatDexId(entry.confusedWithId)}
                    </span>
                    <span className="confusion-row__name">
                      {pokemonName(entry.confusedWithId)}
                    </span>
                  </span>
                </div>
                <span
                  className="confusion-row__count"
                  aria-label={`${entry.count} confusiones`}
                >
                  ×{entry.count}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="panel heatmap" aria-labelledby="heatmap-title">
        <div className="panel__header">
          <div>
            <h2 className="panel__title" id="heatmap-title">
              Mapa de calor de la Pokédex
            </h2>
            <p className="panel__hint">
              Toca un Pokémon para ver su detalle completo.
            </p>
          </div>
        </div>

        <div
          className="chip-grid heatmap-filter"
          role="group"
          aria-label="Filtrar mapa de calor por generación"
        >
          <button
            type="button"
            className="chip chip--compact"
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
          >
            <span className="chip__title">Todas</span>
            <span className="chip__meta">
              {formatDexId(1)}–{formatDexId(MAX_DEX_ID)}
            </span>
          </button>
          {GENERATIONS.map((generation) => (
            <button
              key={generation.gen}
              type="button"
              className="chip chip--compact"
              aria-pressed={filter === generation.gen}
              onClick={() => setFilter(generation.gen)}
            >
              <span className="chip__title">Gen {generation.gen}</span>
              <span className="chip__meta">{generation.count}</span>
            </button>
          ))}
        </div>

        <ul className="heatmap-legend" aria-label="Leyenda del mapa de calor">
          <li className="heatmap-legend__item heatmap-legend__item--unpracticed">
            Sin practicar
          </li>
          <li className="heatmap-legend__item heatmap-legend__item--weak">
            Débil / lento
          </li>
          <li className="heatmap-legend__item heatmap-legend__item--partial">
            Parcial
          </li>
          <li className="heatmap-legend__item heatmap-legend__item--mastered">
            Dominado
          </li>
        </ul>

        {sprites === null ? (
          <p className="stats-loading" role="status">
            Cargando los {MAX_DEX_ID} sprites de la Pokédex…
          </p>
        ) : (
          <ul className="heatmap-grid">
            {visibleIds.map((id) => {
              const progress = state.progress[id];
              const status = masteryStatus(progress);
              const name = POKEMON_NAMES[id - 1]?.name ?? `Pokémon ${id}`;
              return (
                <li key={id}>
                  <button
                    type="button"
                    id={`heatmap-cell-${id}`}
                    className={`heatmap__cell heatmap__cell--${status}${
                      selectedId === id ? ' is-selected' : ''
                    }`}
                    aria-pressed={selectedId === id}
                    aria-label={`${formatDexId(id)} ${name}: ${STATUS_LABELS[status]}`}
                    onClick={() => setSelectedId(id)}
                  >
                    <img
                      className="heatmap__sprite"
                      src={sprites.get(id)?.sprite}
                      alt=""
                      width={40}
                      height={40}
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                    />
                    <span className="heatmap__id">{formatDexId(id)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <p className="heatmap-count" role="status">
          {visibleIds.length} Pokémon en la vista
        </p>
      </section>

      {selectedId !== null && (
        <section
          className="panel stats-detail"
          ref={detailRef}
          tabIndex={-1}
          aria-labelledby="stats-detail-title"
          aria-live="polite"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              closeDetail();
            }
          }}
        >
          <div className="panel__header">
            <div>
              <p className="eyebrow">Detalle</p>
              <h2 className="panel__title" id="stats-detail-title">
                {formatDexId(selectedId)} · {pokemonName(selectedId)}
              </h2>
              <p className="panel__hint">
                Estado: {STATUS_LABELS[selectedStatus]}
              </p>
            </div>
            <button
              type="button"
              className="button button--ghost"
              onClick={closeDetail}
            >
              Cerrar detalle
            </button>
          </div>

          <div className="stats-detail__top">
            <Sprite
              pokemon={sprites?.get(selectedId)}
              size="lg"
              label={`Sprite de ${pokemonName(selectedId)}`}
            />
            <dl className="stats-detail__facts">
              <div>
                <dt>Visto</dt>
                <dd>{selectedProgress?.seen ?? 0}</dd>
              </div>
              <div>
                <dt>Correcto</dt>
                <dd>{selectedProgress?.correct ?? 0}</dd>
              </div>
              <div>
                <dt>Incorrecto</dt>
                <dd>{selectedProgress?.incorrect ?? 0}</dd>
              </div>
              <div>
                <dt>Peso</dt>
                <dd>{(selectedProgress?.weight ?? DEFAULT_WEIGHT).toFixed(2)}</dd>
              </div>
            </dl>
          </div>

          <dl className="stats-detail__metrics">
            <div>
              <dt>Reacción media</dt>
              <dd>
                {selectedAverageReaction === null
                  ? '—'
                  : formatDuration(selectedAverageReaction)}
              </dd>
            </div>
            <div>
              <dt>Mejor reacción</dt>
              <dd>
                {selectedProgress?.bestReactionMs === null ||
                selectedProgress?.bestReactionMs === undefined
                  ? '—'
                  : formatDuration(selectedProgress.bestReactionMs)}
              </dd>
            </div>
            <div>
              <dt>Escritura media</dt>
              <dd>
                {selectedAverageWriting === null
                  ? '—'
                  : formatDuration(selectedAverageWriting)}
              </dd>
            </div>
          </dl>

          <div className="stats-detail__section">
            <h3 className="stats-detail__subtitle">Último resultado por sentido</h3>
            <dl className="direction-outcomes">
              {DIRECTIONS.map((direction) => {
                const outcome =
                  selectedProgress?.lastOutcomeByDirection[direction] ?? null;
                const slow =
                  selectedProgress?.lastReactionSlowByDirection[direction] ??
                  null;
                return (
                  <div key={direction}>
                    <dt>{DIRECTION_LABELS[direction]}</dt>
                    <dd>
                      <span className={`badge badge--${outcome ?? 'none'}`}>
                        {outcome ? OUTCOME_LABELS[outcome] : 'Sin datos'}
                      </span>
                      <span
                        className={`badge ${
                          slow === null
                            ? 'badge--none'
                            : slow
                              ? 'badge--warning'
                              : 'badge--correct'
                        }`}
                      >
                        {slow === null ? 'Sin datos' : slow ? 'Lento' : 'Rápido'}
                      </span>
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>

          <div className="stats-detail__section">
            <h3 className="stats-detail__subtitle">Confusiones</h3>
            {confusionEntries(selectedProgress).length === 0 ? (
              <p className="stats-empty">
                Sin confusiones registradas para este Pokémon.
              </p>
            ) : (
              <ul className="confusion-list">
                {confusionEntries(selectedProgress).map((entry) => (
                  <li key={entry.id} className="confusion-row">
                    <div className="confusion-row__pokemon">
                      <Sprite
                        pokemon={sprites?.get(entry.id)}
                        size="sm"
                        label={`Confundido con ${pokemonName(entry.id)}`}
                      />
                      <span className="confusion-row__text">
                        <span className="confusion-row__id">
                          {formatDexId(entry.id)}
                        </span>
                        <span className="confusion-row__name">
                          {pokemonName(entry.id)}
                        </span>
                      </span>
                    </div>
                    <span
                      className="confusion-row__count"
                      aria-label={`${entry.count} confusiones`}
                    >
                      ×{entry.count}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {selectedId === null && (
        <p className="screen-heading__lead stats-hint">
          Selecciona una celda del mapa de calor para inspeccionar el progreso
          de ese Pokémon.
        </p>
      )}

      <div className="stats-actions">
        <button type="button" className="button button--primary" onClick={onExit}>
          Volver a configurar
        </button>
      </div>
    </section>
  );
}

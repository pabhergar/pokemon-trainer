import { useEffect, useMemo, useRef, useState } from 'react';
import { getPokemonName } from '../data';
import { GENERATIONS } from '../data/generations';
import { formatDexId } from '../lib/display';
import { DEFAULT_WEIGHT } from '../lib/srs';
import {
  computeGenerationBreakdown,
  computeStats,
  masteryStatus,
  type MasteryStatus,
} from '../lib/stats';
import { formatDuration } from '../lib/timing';
import {
  normalizeGenerations,
  sessionPool,
  sessionScopeLabel,
  type SessionConfig,
} from '../lib/session';
import type {
  AppState,
  Direction,
  GameMode,
  Outcome,
  PokemonProgress,
  SessionScope,
} from '../types';
import Sprite from './Sprite';
import { useSpriteMap } from './useSpriteMap';

const MODE_LABELS: Record<GameMode, string> = {
  bidirectional: 'Bidireccional',
  'number-to-name': 'Número → Pokémon',
  'name-to-number': 'Pokémon → Número',
  sequential: 'Secuencial',
  weak: 'Puntos débiles',
};

const STATUS_LABELS: Record<MasteryStatus, string> = {
  unpracticed: 'Sin practicar',
  weak: 'Débil o lento',
  partial: 'Parcial',
  mastered: 'Dominado',
};

const MASTERY_STATUSES: readonly MasteryStatus[] = [
  'unpracticed',
  'weak',
  'partial',
  'mastered',
];

const STATUS_GLYPHS: Record<MasteryStatus, string> = {
  unpracticed: '·',
  weak: '!',
  partial: '~',
  mastered: '✓',
};

const RESULT_LABELS: Record<Outcome, string> = {
  correct: 'Acierto',
  'correct-typo': 'Acierto con errata',
  confusion: 'Fallo por confusión',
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

type GenerationFilter = 'all' | number;

function pokemonName(id: number): string {
  return getPokemonName(id)?.name ?? `Pokémon ${id}`;
}

function formatTimestamp(timestamp: number): string {
  return new Date(timestamp).toLocaleString('es-ES', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function averageReaction(progress: PokemonProgress | undefined): number | null {
  if (!progress || progress.reactionCount <= 0) return null;
  return progress.reactionTotalMs / progress.reactionCount;
}

function averageWriting(progress: PokemonProgress | undefined): number | null {
  if (!progress || progress.writingCount <= 0) return null;
  return progress.writingTotalMs / progress.writingCount;
}

function confusionEntries(
  progress: PokemonProgress | undefined,
): Array<{ id: number; count: number }> {
  if (!progress) return [];
  return Object.entries(progress.confusions)
    .map(([id, count]) => ({ id: Number(id), count }))
    .filter((entry) => Number.isInteger(entry.id) && entry.count > 0)
    .sort((a, b) => b.count - a.count || a.id - b.id);
}

function cellLabel(id: number, progress: PokemonProgress | undefined): string {
  const status = masteryStatus(progress);
  const parts = [STATUS_LABELS[status]];
  const reaction = averageReaction(progress);
  const writing = averageWriting(progress);
  if (reaction !== null) {
    parts.push(`reacción media ${formatDuration(reaction)}`);
  }
  if (writing !== null) {
    parts.push(`escritura media ${formatDuration(writing)}`);
  }
  return `${formatDexId(id)} ${pokemonName(id)}: ${parts.join(' · ')}`;
}

export interface StatsScreenProps {
  state: AppState;
  onExit: () => void;
}

export default function StatsScreen({ state, onExit }: StatsScreenProps) {
  const session = state.session;

  if (!session) {
    return (
      <section className="screen stats-screen" aria-labelledby="stats-title">
        <div className="screen-heading">
          <p className="eyebrow">Progreso</p>
          <h1 id="stats-title">Estadísticas</h1>
        </div>
        <div className="panel screen-empty" role="status">
          <p>
            Inicia una sesión para ver el dominio de tus generaciones.
          </p>
          <button
            type="button"
            className="button button--primary"
            onClick={onExit}
          >
            Ir a configurar
          </button>
        </div>
      </section>
    );
  }

  return <SessionStats state={state} session={session} onExit={onExit} />;
}

interface SessionStatsProps {
  state: AppState;
  session: SessionScope;
  onExit: () => void;
}

function SessionStats({ state, session, onExit }: SessionStatsProps) {
  const [filter, setFilter] = useState<GenerationFilter>('all');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const detailRef = useRef<HTMLElement | null>(null);

  const generationKey = session.generations.join(',');
  const generations = useMemo(
    () => normalizeGenerations(session.generations),
    [generationKey],
  );
  const spriteStore = useSpriteMap(generations);

  const poolIds = useMemo(() => {
    const config: SessionConfig = {
      mode: session.mode,
      generations,
      spriteVisibility: session.spriteVisibility,
    };
    return sessionPool(config).map((pokemon) => pokemon.id);
  }, [generations, session.mode, session.spriteVisibility]);

  const stats = useMemo(
    () => computeStats(state.progress, poolIds),
    [state.progress, poolIds],
  );
  const breakdown = useMemo(
    () => computeGenerationBreakdown(state.progress, generations),
    [state.progress, generations],
  );

  const visibleIds = useMemo(() => {
    if (filter === 'all') {
      return poolIds;
    }
    const metadata = GENERATIONS.find((entry) => entry.gen === filter);
    if (!metadata) {
      return [];
    }
    return poolIds.filter(
      (id) => id >= metadata.startId && id <= metadata.endId,
    );
  }, [filter, poolIds]);

  const previousFilterRef = useRef(filter);

  useEffect(() => {
    if (filter !== 'all' && !generations.includes(filter)) {
      setFilter('all');
    }
  }, [filter, generations]);

  const selectedProgress =
    selectedId !== null ? state.progress[selectedId] : undefined;

  useEffect(() => {
    if (selectedId !== null) {
      detailRef.current?.focus();
    }
  }, [selectedId]);

  useEffect(() => {
    if (previousFilterRef.current === filter) {
      return;
    }
    previousFilterRef.current = filter;
    if (selectedId !== null) {
      const id = selectedId;
      setSelectedId(null);
      focusAfterClose(id);
    }
  }, [filter, selectedId]);

  function focusAfterClose(id: number) {
    const restore = () => {
      const cellElement = document.getElementById(`heatmap-cell-${id}`);
      if (cellElement) {
        cellElement.focus();
        return;
      }
      const filterElement = document.getElementById('heatmap-filter');
      if (filterElement) {
        filterElement.focus();
        return;
      }
      document.getElementById('heatmap-title')?.focus();
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(restore);
    } else {
      restore();
    }
  }

  function closeDetail() {
    const id = selectedId;
    setSelectedId(null);
    if (id !== null) {
      focusAfterClose(id);
    }
  }

  const scopeLabel = sessionScopeLabel(session.generations);
  const showFilter = generations.length > 1;
  const isLoadingSprites =
    spriteStore.sprites.size === 0 && spriteStore.failed.size === 0;
  const selectedStatus = masteryStatus(selectedProgress);

  return (
    <section className="screen stats-screen" aria-labelledby="stats-title">
      <div className="screen-heading">
        <p className="eyebrow">Progreso de la sesión</p>
        <h1 id="stats-title">{scopeLabel}</h1>
        <p className="screen-heading__lead">
          {MODE_LABELS[session.mode]} · Inicio:{' '}
          {formatTimestamp(session.startedAt)} ·{' '}
          {session.finishedAt === null
            ? 'En curso'
            : `Fin: ${formatTimestamp(session.finishedAt)}`}
        </p>
        <p className="stats-session-note">
          El dominio es solo de esta sesión y se reinicia al empezar otra.
        </p>
      </div>

      <dl className="stats-metrics">
        <div className="stat-card">
          <dt>Pokémon de la selección</dt>
          <dd>{stats.poolSize}</dd>
          <span className="stat-card__meta">
            {breakdown.length} generación
            {breakdown.length === 1 ? '' : 'es'} seleccionada
            {breakdown.length === 1 ? '' : 's'}
          </span>
        </div>
        <div className="stat-card">
          <dt>Practicados</dt>
          <dd>{stats.practicedCount}</dd>
          <span className="stat-card__meta">Vistos en esta sesión</span>
        </div>
        <div className="stat-card">
          <dt>Dominio</dt>
          <dd>{stats.masteredPercent.toFixed(1)}%</dd>
          <span className="stat-card__meta">
            {stats.masteredCount} de {stats.poolSize} dominados
          </span>
        </div>
        <div className="stat-card">
          <dt>Acierto</dt>
          <dd>{Math.round(stats.accuracy * 100)}%</dd>
          <span className="stat-card__meta">Sobre los intentos de la sesión</span>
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
          <span className="stat-card__meta">
            Desde el primer carácter hasta enviar
          </span>
        </div>
      </dl>

      <section className="panel heatmap" aria-labelledby="heatmap-title">
        <div className="panel__header">
          <div>
            <h2 className="panel__title" id="heatmap-title" tabIndex={-1}>
              Mapa de calor de la sesión
            </h2>
            <p className="panel__hint">
              Solo los Pokémon de las generaciones elegidas. Toca una celda para
              ver su detalle completo.
            </p>
            <p className="stats-session-note">
              Mapa de la sesión actual; se reinicia al empezar otra.
            </p>
          </div>
        </div>

        {showFilter && (
          <div
            className="chip-grid heatmap-filter"
            id="heatmap-filter"
            role="group"
            aria-label="Filtrar mapa de calor por generación"
            tabIndex={-1}
          >
            <button
              type="button"
              className="chip chip--compact"
              aria-pressed={filter === 'all'}
              onClick={() => setFilter('all')}
            >
              <span className="chip__title">Todas</span>
              <span className="chip__meta">{poolIds.length}</span>
            </button>
            {generations.map((generation) => {
              const metadata = GENERATIONS.find(
                (entry) => entry.gen === generation,
              );
              return (
                <button
                  key={generation}
                  type="button"
                  className="chip chip--compact"
                  aria-pressed={filter === generation}
                  onClick={() => setFilter(generation)}
                >
                  <span className="chip__title">Gen {generation}</span>
                  <span className="chip__meta">{metadata?.count ?? ''}</span>
                </button>
              );
            })}
          </div>
        )}

        <ul className="heatmap-legend" aria-label="Leyenda del mapa de calor">
          {MASTERY_STATUSES.map((status) => (
            <li
              key={status}
              className={`heatmap-legend__item heatmap-legend__item--${status}`}
            >
              {STATUS_LABELS[status]}
            </li>
          ))}
        </ul>

        {isLoadingSprites && (
          <p className="stats-loading" role="status">
            Cargando los sprites de la selección…
          </p>
        )}
        {spriteStore.failed.size > 0 && (
          <p className="stats-empty" role="status">
            Algunos sprites no se pudieron cargar; se muestran las celdas con su
            número.
          </p>
        )}

        <ul className="heatmap-grid">
          {visibleIds.map((id) => {
            const progress = state.progress[id];
            const status = masteryStatus(progress);
            const sprite = spriteStore.sprites.get(id);
            return (
              <li key={id}>
                <button
                  type="button"
                  id={`heatmap-cell-${id}`}
                  className={`heatmap__cell heatmap__cell--${status}${
                    selectedId === id ? ' is-selected' : ''
                  }`}
                  aria-expanded={selectedId === id}
                  aria-label={cellLabel(id, progress)}
                  onClick={() => setSelectedId(id)}
                >
                  {sprite ? (
                    <img
                      className="heatmap__sprite"
                      src={sprite.sprite}
                      alt=""
                      width={36}
                      height={36}
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                    />
                  ) : (
                    <span
                      className="heatmap__sprite heatmap__sprite--placeholder"
                      aria-hidden="true"
                    />
                  )}
                  <span className="heatmap__id">{formatDexId(id)}</span>
                  <span
                    className={`heatmap__status-glyph heatmap__status-glyph--${status}`}
                    aria-hidden="true"
                  >
                    {STATUS_GLYPHS[status]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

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
              pokemon={spriteStore.sprites.get(selectedId)}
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
                {averageReaction(selectedProgress) === null
                  ? '—'
                  : formatDuration(averageReaction(selectedProgress) ?? 0)}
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
                {averageWriting(selectedProgress) === null
                  ? '—'
                  : formatDuration(averageWriting(selectedProgress) ?? 0)}
              </dd>
            </div>
          </dl>

          <div className="stats-detail__section">
            <h3 className="stats-detail__subtitle">
              Último resultado por sentido
            </h3>
            <dl className="direction-outcomes">
              {DIRECTIONS.map((direction) => {
                const outcome =
                  selectedProgress?.lastOutcomeByDirection?.[direction] ?? null;
                const slow =
                  selectedProgress?.lastReactionSlowByDirection?.[direction] ??
                  null;
                const hasData = outcome !== null || slow !== null;
                return (
                  <div key={direction}>
                    <dt>{DIRECTION_LABELS[direction]}</dt>
                    {hasData ? (
                      <dd className="direction-outcomes__values">
                        <span className="direction-outcomes__item">
                          <span className="direction-outcomes__label">
                            Resultado:
                          </span>
                          <span className={`badge badge--${outcome ?? 'none'}`}>
                            {outcome === null
                              ? 'Sin datos'
                              : RESULT_LABELS[outcome]}
                          </span>
                        </span>
                        <span className="direction-outcomes__item">
                          <span className="direction-outcomes__label">
                            Velocidad:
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
                            {slow === null
                              ? 'Sin datos'
                              : slow
                                ? 'Lento'
                                : 'Rápido'}
                          </span>
                        </span>
                      </dd>
                    ) : (
                      <dd className="direction-outcomes__empty">
                        Sin datos en esta dirección
                      </dd>
                    )}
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
                        pokemon={spriteStore.sprites.get(entry.id)}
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

      <section
        className="panel generation-breakdown"
        aria-labelledby="generation-breakdown-title"
      >
        <div className="panel__header">
          <div>
            <h2 className="panel__title" id="generation-breakdown-title">
              Dominio por generación
            </h2>
            <p className="panel__hint">
              Solo se cuentan los Pokémon de las generaciones elegidas en esta
              sesión.
            </p>
          </div>
        </div>

        <ul className="generation-cards">
          {breakdown.map((entry) => (
            <li key={entry.generation} className="generation-card">
              <div className="generation-card__top">
                <h3 className="generation-card__title">{entry.label}</h3>
                <span className="generation-card__percent">
                  {entry.stats.masteredPercent.toFixed(1)}%
                </span>
              </div>
              <div
                className="generation-card__bar"
                role="progressbar"
                aria-label={`Dominio de ${entry.label}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(entry.stats.masteredPercent)}
              >
                <span
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(0, entry.stats.masteredPercent),
                    )}%`,
                  }}
                />
              </div>
              <dl className="generation-card__stats">
                <div>
                  <dt>Pokémon</dt>
                  <dd>{entry.stats.poolSize}</dd>
                </div>
                <div>
                  <dt>Practicados</dt>
                  <dd>
                    {entry.stats.practicedCount}/{entry.stats.poolSize}
                  </dd>
                </div>
                <div>
                  <dt>Dominados</dt>
                  <dd>
                    {entry.stats.masteredCount}/{entry.stats.poolSize}
                  </dd>
                </div>
                <div>
                  <dt>Acierto</dt>
                  <dd>{percent(entry.stats.accuracy)}</dd>
                </div>
                <div>
                  <dt>Reacción media</dt>
                  <dd>
                    {entry.stats.averageReactionMs === null
                      ? '—'
                      : formatDuration(entry.stats.averageReactionMs)}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel confusions" aria-labelledby="confusions-title">
        <div className="panel__header">
          <div>
            <h2 className="panel__title" id="confusions-title">
              Confusiones más frecuentes
            </h2>
            <p className="panel__hint">
              Pokémon de la selección que confundes con otro de la Pokédex.
            </p>
          </div>
        </div>

        {stats.topConfusions.length === 0 ? (
          <p className="stats-empty">
            Todavía no hay confusiones registradas en esta sesión. Sigue
            entrenando para ver aquí tus mezclas habituales.
          </p>
        ) : (
          <ol className="confusion-list">
            {stats.topConfusions.map((entry) => (
              <li
                key={`${entry.pokemonId}-${entry.confusedWithId}`}
                className="confusion-row"
              >
                <div className="confusion-row__pokemon">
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

      <div className="stats-actions">
        <button type="button" className="button button--primary" onClick={onExit}>
          Nueva sesión
        </button>
        <button type="button" className="button button--secondary" onClick={onExit}>
          Volver
        </button>
      </div>
    </section>
  );
}

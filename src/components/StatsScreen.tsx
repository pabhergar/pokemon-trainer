import { getPokemonName } from '../data';
import { formatDexId } from '../lib/display';
import {
  computeGenerationBreakdown,
  computeStats,
} from '../lib/stats';
import { formatDuration } from '../lib/timing';
import {
  sessionPool,
  sessionScopeLabel,
  type SessionConfig,
} from '../lib/session';
import type { AppState, GameMode } from '../types';

const MODE_LABELS: Record<GameMode, string> = {
  bidirectional: 'Bidireccional',
  'number-to-name': 'Número → Pokémon',
  'name-to-number': 'Pokémon → Número',
  sequential: 'Secuencial',
  weak: 'Puntos débiles',
};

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

  const config: SessionConfig = {
    mode: session.mode,
    generations: session.generations,
    spriteVisibility: session.spriteVisibility,
  };
  const poolIds = sessionPool(config).map((pokemon) => pokemon.id);
  const stats = computeStats(state.progress, poolIds);
  const breakdown = computeGenerationBreakdown(
    state.progress,
    session.generations,
  );
  const scopeLabel = sessionScopeLabel(session.generations);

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

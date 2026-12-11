import { formatDuration } from '../lib/timing';
import type { SessionTotals } from './gameTypes';

export interface GameSummaryProps {
  /** `empty` when weak mode has nothing to review; `finished` after a session. */
  variant: 'empty' | 'finished';
  session: SessionTotals;
  score: number;
  onExit: () => void;
  onShowStats?: () => void;
}

export default function GameSummary({
  variant,
  session,
  score,
  onExit,
  onShowStats,
}: GameSummaryProps) {
  const accuracy =
    session.attempts > 0
      ? `${Math.round((session.correct / session.attempts) * 100)}%`
      : '—';
  const averageReaction =
    session.reactionCount > 0
      ? formatDuration(session.reactionTotalMs / session.reactionCount)
      : '—';

  return (
    <section
      className="game-summary panel"
      role="status"
      aria-live="polite"
      aria-labelledby="game-summary-title"
    >
      <p className="eyebrow">
        {variant === 'empty' ? 'Sin puntos débiles' : 'Sesión completada'}
      </p>
      <h1 className="game-summary__title" id="game-summary-title">
        {variant === 'empty'
          ? 'No hay Pokémon débiles en esta selección'
          : 'Has repasado todos los puntos débiles'}
      </h1>
      <p className="game-summary__lead">
        {variant === 'empty'
          ? 'Has dominado los Pokémon vistos de este rango o todavía no hay suficientes datos. Prueba otro rango para seguir entrenando.'
          : 'Buen trabajo. Revisa tus estadísticas o vuelve a configurar una sesión para seguir avanzando.'}
      </p>

      {variant === 'finished' && (
        <dl className="game-summary__stats">
          <div>
            <dt>Intentos</dt>
            <dd>{session.attempts}</dd>
          </div>
          <div>
            <dt>Acierto</dt>
            <dd>{accuracy}</dd>
          </div>
          <div>
            <dt>Reacción media</dt>
            <dd>{averageReaction}</dd>
          </div>
          <div>
            <dt>Puntos de sesión</dt>
            <dd>{session.points.toLocaleString('es-ES')}</dd>
          </div>
          <div>
            <dt>Puntuación total</dt>
            <dd>{score.toLocaleString('es-ES')}</dd>
          </div>
        </dl>
      )}

      <div className="game-summary__actions">
        <button type="button" className="button button--primary" onClick={onExit}>
          Volver a configurar
        </button>
        {onShowStats && (
          <button
            type="button"
            className="button button--secondary"
            onClick={onShowStats}
          >
            Ver estadísticas
          </button>
        )}
      </div>
    </section>
  );
}

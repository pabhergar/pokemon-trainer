import { formatDuration } from '../lib/timing';
import type { SessionTotals } from './gameTypes';

export interface GameSummaryProps {
  /** `empty` when weak mode has nothing to review; `finished` after a session. */
  variant: 'empty' | 'finished';
  session: SessionTotals;
  scopeLabel: string;
  poolSize: number;
  masteredPercent: number;
  onExit: () => void;
  onShowStats?: () => void;
}

export default function GameSummary({
  variant,
  session,
  scopeLabel,
  poolSize,
  masteredPercent,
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
        {variant === 'empty' ? 'No hay puntos débiles en esta sesión' : 'Sesión completada'}
      </h1>
      <p className="game-summary__lead">
        {variant === 'empty'
          ? 'No quedan puntos débiles en las generaciones elegidas. Revisa tus estadísticas o empieza otra sesión.'
          : 'Resumen de tu sesión de entrenamiento. El dominio es solo de esta sesión; se reinicia al empezar otra.'}
      </p>

      <dl className="game-summary__stats">
        <div>
          <dt>Alcance</dt>
          <dd>{scopeLabel}</dd>
        </div>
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
          <dt>Dominio</dt>
          <dd>
            {masteredPercent.toFixed(1)}%
            <span className="game-summary__meta"> de {poolSize}</span>
          </dd>
        </div>
      </dl>

      <div className="game-summary__actions">
        <button type="button" className="button button--primary" onClick={onExit}>
          Nueva sesión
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

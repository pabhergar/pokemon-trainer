import { formatSeriesLabel, sessionScopeLabel } from '../lib/session';
import { formatDuration } from '../lib/timing';
import type { GameMode } from '../types';
import type { SequentialSeriesState, SessionTotals } from './gameTypes';

const MODE_LABELS: Record<GameMode, string> = {
  bidirectional: 'Bidireccional',
  'number-to-name': 'Número → Pokémon',
  'name-to-number': 'Pokémon → Número',
  sequential: 'Secuencial',
  weak: 'Puntos débiles',
};

export interface SessionHudProps {
  mode: GameMode;
  generations: number[];
  questionNumber: number;
  session: SessionTotals;
  series?: SequentialSeriesState;
  onExit: () => void;
}

export default function SessionHud({
  mode,
  generations,
  questionNumber,
  session,
  series,
  onExit,
}: SessionHudProps) {
  const accuracy =
    session.attempts > 0
      ? `${Math.round((session.correct / session.attempts) * 100)}%`
      : '—';
  const averageReaction =
    session.reactionCount > 0
      ? formatDuration(session.reactionTotalMs / session.reactionCount)
      : '—';

  return (
    <header className="game-hud" aria-labelledby="game-title">
      <div className="game-hud__top">
        <div className="game-hud__heading">
          <p className="eyebrow">Sesión de entrenamiento</p>
          <h1 className="game-hud__mode" id="game-title">
            {MODE_LABELS[mode]}
          </h1>
          <p className="game-hud__scope">{sessionScopeLabel(generations)}</p>
        </div>
        <button type="button" className="button button--ghost" onClick={onExit}>
          Terminar
        </button>
      </div>

      <dl className="game-hud__stats">
        <div>
          <dt>Pregunta</dt>
          <dd>{questionNumber}</dd>
        </div>
        <div>
          <dt>Acierto</dt>
          <dd>{accuracy}</dd>
        </div>
        <div>
          <dt>Reacción media</dt>
          <dd>{averageReaction}</dd>
        </div>
      </dl>

      {series && (
        <p className="game-hud__series">
          Serie {series.index + 1}/{series.ids.length}
          {series.ids.length > 0 && (
            <>
              {' · '}
              {formatSeriesLabel(series.ids)}
            </>
          )}
        </p>
      )}
    </header>
  );
}

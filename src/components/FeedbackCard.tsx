import type { RefObject } from 'react';
import { getPokemonName } from '../data';
import { formatDexId } from '../lib/display';
import { formatDuration } from '../lib/timing';
import type { Outcome, Pokemon } from '../types';
import ContextStrip from './ContextStrip';
import Sprite from './Sprite';
import type { FeedbackState } from './gameTypes';

const OUTCOME_LABELS: Record<Outcome, string> = {
  correct: 'Correcto',
  'correct-typo': 'Correcto con errata',
  confusion: 'Confusión',
  wrong: 'Fallo',
};

export interface FeedbackCardProps {
  feedback: FeedbackState;
  sprites: ReadonlyMap<number, Pokemon>;
  nextButtonRef: RefObject<HTMLButtonElement | null>;
  onNext: () => void;
  onFinish: () => void;
}

export default function FeedbackCard({
  feedback,
  sprites,
  nextButtonRef,
  onNext,
  onFinish,
}: FeedbackCardProps) {
  const { attempt, target, skipped } = feedback;
  const outcomeLabel = skipped ? 'No lo sé' : OUTCOME_LABELS[attempt.outcome];
  const wrong = attempt.outcome === 'confusion' || attempt.outcome === 'wrong';
  const matched =
    attempt.matchedId !== null ? getPokemonName(attempt.matchedId) : undefined;
  const showComparison =
    attempt.outcome === 'confusion' &&
    matched !== undefined &&
    attempt.matchedId !== null;

  return (
    <section
      className={`feedback-card feedback-card--${attempt.outcome}`}
      aria-labelledby="feedback-title"
    >
      <div
        className="feedback-card__announce"
        role="status"
        aria-live="polite"
      >
        <p className="eyebrow">Resultado</p>
        <h2 className="feedback-card__title" id="feedback-title">
          {outcomeLabel}
        </h2>
      </div>

      {showComparison && (
        <div
          className="feedback-compare feedback__extra"
          role="group"
          aria-label="Comparación entre tu respuesta y la correcta"
        >
          <div className="feedback-compare__col">
            <p className="feedback-compare__label">Tu respuesta</p>
            <Sprite
              pokemon={sprites.get(matched.id)}
              size="md"
              label={`Sprite de ${matched.name}, tu respuesta`}
            />
            <span className="feedback-compare__id">
              {formatDexId(matched.id)}
            </span>
            <span className="feedback-compare__name">{matched.name}</span>
          </div>

          <p
            className="feedback-compare__delta"
            aria-label={`Distancia en la Pokédex: ${attempt.delta ?? 0}`}
          >
            Δ = {attempt.delta ?? 0}
          </p>

          <div className="feedback-compare__col feedback-compare__col--correct">
            <p className="feedback-compare__label">Correcto</p>
            <Sprite
              pokemon={sprites.get(target.id)}
              size="md"
              label={`Sprite de ${target.name}, respuesta correcta`}
            />
            <span className="feedback-compare__id">
              {formatDexId(target.id)}
            </span>
            <span className="feedback-compare__name">{target.name}</span>
          </div>
        </div>
      )}

      <div
        className={`feedback-target${showComparison ? ' feedback-target--compare-fallback' : ''}`}
      >
        <Sprite
          pokemon={sprites.get(target.id)}
          size="lg"
          label={`Sprite de ${target.name}`}
        />
        <div className="feedback-target__text">
          <p className="feedback-target__label">
            {wrong ? 'Respuesta correcta' : 'Pokémon'}
          </p>
          <p className="feedback-target__id">{formatDexId(target.id)}</p>
          <p className="feedback-target__name">{target.name}</p>
          {attempt.outcome === 'correct-typo' && (
            <p className="feedback-target__note">
              Ortografía correcta: <strong>{target.name}</strong>
            </p>
          )}
        </div>
      </div>

      <div className="badges feedback__extra" aria-label="Etiquetas del intento">
        <span className={`badge badge--${attempt.outcome}`}>
          {outcomeLabel}
        </span>
        {attempt.reactionSlow && (
          <span className="badge badge--warning">Lento</span>
        )}
        {attempt.writingSlow && (
          <span className="badge badge--warning">Fuera de margen</span>
        )}
        {attempt.outcome === 'correct-typo' && (
          <span className="badge badge--warning">Errata</span>
        )}
      </div>

      <dl className="feedback-metrics feedback__times">
        <div>
          <dt>Reacción</dt>
          <dd>{skipped ? '—' : formatDuration(attempt.reactionMs)}</dd>
        </div>
        <div>
          <dt>Escritura</dt>
          <dd>{skipped ? '—' : formatDuration(attempt.writingMs)}</dd>
        </div>
      </dl>

      <div className="feedback__extra">
        <ContextStrip targetId={target.id} sprites={sprites} />
      </div>

      <div className="feedback-card__actions">
        <button
          type="button"
          ref={nextButtonRef}
          className="button button--primary"
          onClick={onNext}
        >
          Siguiente
        </button>
        <button
          type="button"
          className="button button--ghost"
          onClick={onFinish}
        >
          Terminar
        </button>
      </div>
    </section>
  );
}

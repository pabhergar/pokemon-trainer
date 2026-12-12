import type {
  ChangeEvent,
  FormEvent,
  KeyboardEvent,
  RefObject,
} from 'react';
import { formatDexId } from '../lib/display';
import { getAnswerInputProps } from '../lib/input';
import type { Pokemon, SpriteVisibility } from '../types';
import type { TrainingQuestion } from './gameTypes';
import Sprite from './Sprite';

export interface QuestionCardProps {
  question: TrainingQuestion;
  input: string;
  inputRef: RefObject<HTMLInputElement | null>;
  sprite?: Pokemon;
  spriteVisibility: SpriteVisibility;
  onInputChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onSkip: () => void;
  onEscape: () => void;
  /** Ends the session immediately. Rendered as a compact mobile action. */
  onFinish?: () => void;
}

export default function QuestionCard({
  question,
  input,
  inputRef,
  sprite,
  spriteVisibility,
  onInputChange,
  onSubmit,
  onSkip,
  onEscape,
  onFinish,
}: QuestionCardProps) {
  const { target, direction } = question;
  const numberToName = direction === 'number-to-name';
  const stimulus = numberToName ? formatDexId(target.id) : target.name;
  const showSprite = spriteVisibility !== 'feedback';

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onEscape();
    }
  }

  return (
    <form
      className="question-card"
      onSubmit={onSubmit}
      onKeyDown={handleKeyDown}
      aria-labelledby="question-stimulus"
      noValidate
    >
      <p className="question-card__prompt">
        {numberToName ? 'Número de Pokédex' : 'Pokémon'}
      </p>

      {showSprite && (
        <div className="question-card__sprite">
          <Sprite
            pokemon={sprite}
            size="lg"
            silhouette={spriteVisibility === 'silhouette'}
          />
        </div>
      )}

      <h2 className="question-card__stimulus" id="question-stimulus">
        {stimulus}
      </h2>

      <div className="answer-field">
        <label className="answer-field__label" htmlFor="answer-input">
          {numberToName ? 'Escribe el nombre' : 'Escribe el número'}
        </label>
        <input
          id="answer-input"
          ref={inputRef}
          className="answer-field__input"
          value={input}
          onChange={onInputChange}
          aria-describedby="answer-hint"
          {...getAnswerInputProps(direction)}
        />
      </div>

      <div className="answer-actions">
        <button type="submit" className="button button--primary">
          Comprobar
        </button>
        <button
          type="button"
          className="button button--ghost answer-actions__skip"
          onClick={onSkip}
        >
          No lo sé
        </button>
        {onFinish && (
          <button
            type="button"
            className="button button--ghost answer-actions__finish"
            onClick={onFinish}
          >
            Terminar
          </button>
        )}
      </div>

      <p className="question-card__hint" id="answer-hint">
        Enter para comprobar · Esc para saltar · «No lo sé» revela la respuesta.
      </p>
    </form>
  );
}

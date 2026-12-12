import { useState } from 'react';
import { GENERATIONS } from '../data/generations';
import type { GameMode, SpriteVisibility } from '../types';
import {
  DEFAULT_SESSION_CONFIG,
  normalizeGenerations,
  sessionScopeLabel,
  type SessionConfig,
} from '../lib/session';
import GenerationSelector from './GenerationSelector';

interface ModeOption {
  value: GameMode;
  title: string;
  description: string;
}

const MODE_OPTIONS: readonly ModeOption[] = [
  {
    value: 'bidirectional',
    title: 'Bidireccional',
    description: 'Alterna número → nombre y nombre → número al azar.',
  },
  {
    value: 'number-to-name',
    title: 'Número → Pokémon',
    description: 'Ves el número de la Pokédex y escribes el nombre.',
  },
  {
    value: 'name-to-number',
    title: 'Pokémon → Número',
    description: 'Ves el nombre y escribes su número de la Pokédex.',
  },
  {
    value: 'sequential',
    title: 'Secuencial',
    description: 'Series cortas consecutivas para fijar el orden exacto.',
  },
  {
    value: 'weak',
    title: 'Puntos débiles',
    description:
      'Solo Pokémon con puntos débiles de esta sesión; si aún no hay intentos, se entrena toda la selección.',
  },
];

interface SpriteOption {
  value: SpriteVisibility;
  title: string;
  description: string;
}

const SPRITE_OPTIONS: readonly SpriteOption[] = [
  {
    value: 'feedback',
    title: 'Solo en feedback',
    description: 'Oculto durante la pregunta; se revela al responder.',
  },
  {
    value: 'always',
    title: 'Siempre visible',
    description: 'Muestra el sprite mientras respondes para asociar.',
  },
  {
    value: 'silhouette',
    title: 'Silueta',
    description: 'Silueta negra durante la pregunta; color al responder.',
  },
];

export interface SetupScreenProps {
  initialConfig?: SessionConfig | null;
  initialSpriteVisibility?: SpriteVisibility;
  onStart: (config: SessionConfig) => void;
}

export default function SetupScreen({
  initialConfig,
  initialSpriteVisibility,
  onStart,
}: SetupScreenProps) {
  const [mode, setMode] = useState<GameMode>(
    initialConfig?.mode ?? DEFAULT_SESSION_CONFIG.mode,
  );
  const [generations, setGenerations] = useState<number[]>(
    initialConfig?.generations ?? DEFAULT_SESSION_CONFIG.generations,
  );
  const [spriteVisibility, setSpriteVisibility] = useState<SpriteVisibility>(
    initialConfig?.spriteVisibility ??
      initialSpriteVisibility ??
      DEFAULT_SESSION_CONFIG.spriteVisibility,
  );

  const selectedGenerations = normalizeGenerations(generations);
  const canStart = selectedGenerations.length > 0;
  const selectedCount = GENERATIONS.filter((generation) =>
    selectedGenerations.includes(generation.gen),
  ).reduce((total, generation) => total + generation.count, 0);

  function handleSubmit() {
    if (!canStart) return;
    onStart({
      mode,
      generations: selectedGenerations,
      spriteVisibility,
    });
  }

  return (
    <form
      className="setup"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        handleSubmit();
      }}
    >
      <div className="screen-heading">
        <p className="eyebrow">Configuración de sesión</p>
        <h1>Entrena tu Pokédex</h1>
        <p className="screen-heading__lead">
          Elige el modo, las generaciones y la visibilidad de los sprites. La
          sesión empezará con un pool ordenado por número.
        </p>
        <p className="hint">
          El dominio se mide solo en esta sesión y se reinicia al empezar otra;
          se calcula para las generaciones elegidas.
        </p>
      </div>

      <fieldset className="panel mode-panel">
        <legend className="panel__legend">Modo de entrenamiento</legend>
        <div className="mode-grid">
          {MODE_OPTIONS.map((option) => {
            const selected = mode === option.value;
            return (
              <label
                key={option.value}
                className={`mode-card${selected ? ' is-selected' : ''}`}
              >
                <input
                  className="mode-card__input"
                  type="radio"
                  name="game-mode"
                  value={option.value}
                  checked={selected}
                  onChange={() => setMode(option.value)}
                />
                <span className="mode-card__title">{option.title}</span>
                <span className="mode-card__desc">{option.description}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <GenerationSelector value={generations} onChange={setGenerations} />

      <fieldset className="panel sprite-panel">
        <legend className="panel__legend">Visibilidad de los sprites</legend>
        <div className="sprite-options">
          {SPRITE_OPTIONS.map((option) => {
            const selected = spriteVisibility === option.value;
            return (
              <label
                key={option.value}
                className={`sprite-option${selected ? ' is-selected' : ''}`}
              >
                <input
                  type="radio"
                  name="sprite-visibility"
                  value={option.value}
                  checked={selected}
                  onChange={() => setSpriteVisibility(option.value)}
                />
                <span className="sprite-option__text">
                  <span className="sprite-option__title">{option.title}</span>
                  <span className="sprite-option__desc">
                    {option.description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {mode === 'weak' && (
        <p className="hint" role="status">
          El repaso de puntos débiles usa solo los intentos de esta sesión. Si
          aún no hay puntos débiles, se entrena toda la selección.
        </p>
      )}

      <div className="panel setup-summary">
        <div className="setup-summary__text">
          <p className="setup-summary__label">Selección actual</p>
          <p
            className="setup-summary__value"
            id="setup-summary"
            aria-live="polite"
          >
            {selectedCount > 0 ? `${selectedCount} Pokémon` : 'Sin Pokémon'}
          </p>
          <p className="setup-summary__detail">
            {selectedGenerations.length > 0
              ? sessionScopeLabel(selectedGenerations)
              : 'Selecciona al menos una generación para poder empezar.'}
          </p>
        </div>
        <button
          type="submit"
          className="button button--primary setup-summary__start"
          disabled={!canStart}
          aria-describedby="setup-summary"
        >
          Empezar entrenamiento
        </button>
      </div>
    </form>
  );
}

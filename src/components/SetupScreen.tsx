import type {
  GameMode,
  PokemonName,
  SpriteVisibility,
} from '../types';
import type { RangeSelection, SessionConfig } from '../lib/session';
import { formatRange } from '../lib/display';
import RangeSelector from './RangeSelector';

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
    description: 'Solo Pokémon ya vistos que todavía no dominas.',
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
  config: SessionConfig;
  /** Union of the selected ranges, before weak-mode filtering. */
  rangePool: PokemonName[];
  /** Effective pool for the chosen mode (weak mode may filter it). */
  pool: PokemonName[];
  onConfigChange: (config: SessionConfig) => void;
  onStart: () => void;
}

export default function SetupScreen({
  config,
  rangePool,
  pool,
  onConfigChange,
  onStart,
}: SetupScreenProps) {
  const canStart = pool.length > 0;
  const first = rangePool[0];
  const last = rangePool[rangePool.length - 1];

  function updateMode(mode: GameMode) {
    onConfigChange({ ...config, mode });
  }

  function updateRanges(ranges: RangeSelection[]) {
    onConfigChange({ ...config, ranges });
  }

  function updateSpriteVisibility(spriteVisibility: SpriteVisibility) {
    onConfigChange({ ...config, spriteVisibility });
  }

  return (
    <form
      className="setup"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (canStart) {
          onStart();
        }
      }}
    >
      <div className="screen-heading">
        <p className="eyebrow">Configuración de sesión</p>
        <h1>Entrena tu Pokédex</h1>
        <p className="screen-heading__lead">
          Elige el modo, el rango y la visibilidad de los sprites. La partida
          empezará con un pool ordenado por número.
        </p>
      </div>

      <fieldset className="panel mode-panel">
        <legend className="panel__legend">Modo de entrenamiento</legend>
        <div className="mode-grid">
          {MODE_OPTIONS.map((option) => {
            const selected = config.mode === option.value;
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
                  onChange={() => updateMode(option.value)}
                />
                <span className="mode-card__title">{option.title}</span>
                <span className="mode-card__desc">{option.description}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <RangeSelector ranges={config.ranges} onChange={updateRanges} />

      <fieldset className="panel sprite-panel">
        <legend className="panel__legend">Visibilidad de los sprites</legend>
        <div className="sprite-options">
          {SPRITE_OPTIONS.map((option) => {
            const selected = config.spriteVisibility === option.value;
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
                  onChange={() => updateSpriteVisibility(option.value)}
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

      {config.mode === 'weak' && (
        <p className="hint" role="status">
          El repaso de puntos débiles filtra automáticamente los Pokémon vistos
          que aún no dominas.
          {pool.length === 0
            ? ' Ahora mismo no hay Pokémon débiles en esta selección.'
            : ` Hay ${pool.length} Pokémon débiles en esta selección.`}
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
            {rangePool.length > 0
              ? `${rangePool.length} Pokémon`
              : 'Sin Pokémon'}
          </p>
          <p className="setup-summary__detail">
            {first && last
              ? formatRange(first.id, last.id)
              : 'Añade al menos un rango para poder empezar.'}
            {config.mode === 'weak' && rangePool.length > 0
              ? ` · ${pool.length} tras el filtro de puntos débiles`
              : ''}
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

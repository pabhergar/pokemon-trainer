import { useEffect, useMemo, useState } from 'react';
import type { AppState, DeviceType } from './types';
import { detectDeviceType } from './lib/timing';
import { loadState, saveState } from './lib/storage';
import {
  createSessionConfig,
  sessionPool,
  weakPool,
  type SessionConfig,
} from './lib/session';
import SetupScreen from './components/SetupScreen';
import GameScreen from './components/GameScreen';
import StatsScreen from './components/StatsScreen';
import SettingsScreen from './components/SettingsScreen';

type Screen = 'setup' | 'game' | 'stats' | 'settings';

interface ActiveSession {
  config: SessionConfig;
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [screen, setScreen] = useState<Screen>('setup');
  const [config, setConfig] = useState<SessionConfig>(() =>
    createSessionConfig(state.settings.spriteVisibility),
  );
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [device] = useState<DeviceType>(() => detectDeviceType());
  const [saveWarning, setSaveWarning] = useState(false);

  useEffect(() => {
    if (saveState(state)) {
      setSaveWarning(false);
    } else {
      setSaveWarning(true);
    }
  }, [state]);

  useEffect(() => {
    setConfig((previous) =>
      previous.spriteVisibility === state.settings.spriteVisibility
        ? previous
        : {
            ...previous,
            spriteVisibility: state.settings.spriteVisibility,
          },
    );
  }, [state.settings.spriteVisibility]);

  const rangePool = useMemo(() => sessionPool(config), [config]);
  const pool = useMemo(
    () =>
      config.mode === 'weak'
        ? weakPool(rangePool, state.progress)
        : rangePool,
    [config.mode, rangePool, state.progress],
  );

  function handleStart() {
    if (pool.length === 0) {
      return;
    }

    setState((previous) =>
      previous.settings.spriteVisibility === config.spriteVisibility
        ? previous
        : {
            ...previous,
            settings: {
              ...previous.settings,
              spriteVisibility: config.spriteVisibility,
            },
          },
    );
    setSession({ config });
    setScreen('game');
  }

  const trainingActive = screen === 'setup' || screen === 'game';

  return (
    <div className="app" data-device={device}>
      <a className="skip-link" href="#main">
        Saltar al contenido
      </a>

      {saveWarning && (
        <div className="storage-warning" role="alert">
          <p>
            No se pudo guardar el progreso. Revisa el almacenamiento del
            navegador.
          </p>
          <button
            type="button"
            className="button button--ghost"
            onClick={() => setSaveWarning(false)}
          >
            Descartar aviso
          </button>
        </div>
      )}

      <header className="app-header">
        <div className="app-header__inner">
          <div className="app-brand">
            <span className="app-brand__mark" aria-hidden="true" />
            <div className="app-brand__text">
              <p className="app-brand__title">Pokédex Speed Trainer</p>
              <p className="app-brand__subtitle">Terminal de entrenamiento</p>
            </div>
          </div>
          <div
            className="app-header__score"
            aria-label={`Puntuación total: ${state.score}`}
          >
            <span className="app-header__score-label">Puntuación</span>
            <strong className="app-header__score-value">
              {state.score.toLocaleString('es-ES')}
            </strong>
          </div>
        </div>
        <nav className="app-nav" aria-label="Navegación principal">
          <button
            type="button"
            className="app-nav__button"
            aria-current={trainingActive ? 'page' : undefined}
            onClick={() => setScreen('setup')}
          >
            Entrenar
          </button>
          <button
            type="button"
            className="app-nav__button"
            aria-current={screen === 'stats' ? 'page' : undefined}
            onClick={() => setScreen('stats')}
          >
            Estadísticas
          </button>
          <button
            type="button"
            className="app-nav__button"
            aria-current={screen === 'settings' ? 'page' : undefined}
            onClick={() => setScreen('settings')}
          >
            Ajustes
          </button>
        </nav>
      </header>

      <main className="app-main" id="main">
        {screen === 'game' && session ? (
          <GameScreen
            state={state}
            onStateChange={setState}
            device={device}
            config={session.config}
            onExit={() => setScreen('setup')}
            onShowStats={() => setScreen('stats')}
          />
        ) : screen === 'stats' ? (
          <StatsScreen state={state} onExit={() => setScreen('setup')} />
        ) : screen === 'settings' ? (
          <SettingsScreen
            state={state}
            onStateChange={setState}
            onExit={() => setScreen('setup')}
          />
        ) : (
          <SetupScreen
            config={config}
            rangePool={rangePool}
            pool={pool}
            onConfigChange={setConfig}
            onStart={handleStart}
          />
        )}
      </main>
    </div>
  );
}

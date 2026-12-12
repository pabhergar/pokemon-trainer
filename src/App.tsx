import { useEffect, useMemo, useState } from 'react';
import type { AppState, DeviceType } from './types';
import { detectDeviceType } from './lib/timing';
import {
  finishSession,
  loadState,
  saveState,
  startSession,
} from './lib/storage';
import type { SessionConfig } from './lib/session';
import SetupScreen from './components/SetupScreen';
import GameScreen from './components/GameScreen';
import StatsScreen from './components/StatsScreen';
import SettingsScreen from './components/SettingsScreen';

type Screen = 'setup' | 'game' | 'stats' | 'settings';

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [screen, setScreen] = useState<Screen>('setup');
  const [device] = useState<DeviceType>(() => detectDeviceType());
  const [saveWarning, setSaveWarning] = useState(false);

  useEffect(() => {
    if (saveState(state)) {
      setSaveWarning(false);
    } else {
      setSaveWarning(true);
    }
  }, [state]);

  const sessionConfig = useMemo<SessionConfig | null>(() => {
    if (!state.session) return null;
    return {
      mode: state.session.mode,
      generations: state.session.generations,
      spriteVisibility: state.session.spriteVisibility,
    };
  }, [state.session]);

  function handleStart(config: SessionConfig) {
    setState((previous) => startSession(previous, config));
    setScreen('game');
  }

  function handleEndSession() {
    setState((previous) => finishSession(previous));
    setScreen('stats');
  }

  function handleSessionFinished() {
    setState((previous) => finishSession(previous));
  }

  const trainingActive = screen === 'setup' || screen === 'game';

  return (
    <div
      className={`app${screen === 'game' ? ' app--in-game' : ''}`}
      data-device={device}
    >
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
        {screen === 'game' && sessionConfig ? (
          <GameScreen
            state={state}
            onStateChange={setState}
            device={device}
            config={sessionConfig}
            onExit={() => setScreen('setup')}
            onShowStats={handleEndSession}
            onEndSession={handleEndSession}
            onSessionFinished={handleSessionFinished}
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
            initialConfig={sessionConfig}
            initialSpriteVisibility={state.settings.spriteVisibility}
            onStart={handleStart}
          />
        )}
      </main>
    </div>
  );
}

import {
  useState,
  type ChangeEvent,
  type Dispatch,
  type SetStateAction,
} from 'react';
import {
  createInitialState,
  exportState,
  importState,
} from '../lib/storage';
import { DEFAULT_CALIBRATIONS } from '../lib/timing';
import type { AppState, Settings } from '../types';

export interface SettingsScreenProps {
  state: AppState;
  onStateChange: Dispatch<SetStateAction<AppState>>;
  onExit: () => void;
}

interface FeedbackMessage {
  tone: 'success' | 'error';
  text: string;
}

interface PendingImport {
  name: string;
  text: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function secondsFromMs(ms: number): number {
  return Math.round((ms / 1000) * 10) / 10;
}

function calibrationLabel(samples: number, cpsEma: number): string {
  if (samples <= 0 || !(cpsEma > 0)) {
    return 'Sin muestras todavía';
  }
  return `${samples} muestras · ${cpsEma.toFixed(2)} car/s`;
}

export default function SettingsScreen({
  state,
  onStateChange,
  onExit,
}: SettingsScreenProps) {
  const [message, setMessage] = useState<FeedbackMessage | null>(null);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(
    null,
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmCalibrationReset, setConfirmCalibrationReset] =
    useState(false);

  const reactionSeconds = secondsFromMs(state.settings.reactionThresholdMs);
  const writingSeconds = secondsFromMs(state.settings.writingBaseMs);

  function updateSettings(patch: Partial<Settings>) {
    onStateChange((previous) => ({
      ...previous,
      settings: { ...previous.settings, ...patch },
    }));
    setMessage(null);
  }

  function handleExport() {
    const date = new Date().toISOString().slice(0, 10);
    const blob = new Blob([exportState(state)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `pokedex-speed-trainer-progreso-${date}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage({
      tone: 'success',
      text: 'Progreso exportado. Revisa tus descargas.',
    });
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      setPendingImport(null);
      return;
    }

    try {
      const text = await file.text();
      setPendingImport({ name: file.name, text });
      setMessage(null);
    } catch {
      setPendingImport(null);
      setMessage({
        tone: 'error',
        text: 'No se pudo leer el archivo seleccionado.',
      });
    }
  }

  function handleImport() {
    if (!pendingImport) return;

    const confirmed = window.confirm(
      'Se reemplazará todo tu progreso actual por el del archivo. ¿Continuar?',
    );
    if (!confirmed) return;

    try {
      const imported = importState(pendingImport.text);
      onStateChange(imported);
      setPendingImport(null);
      setConfirmReset(false);
      setMessage({
        tone: 'success',
        text: 'Progreso importado correctamente.',
      });
    } catch (error) {
      setMessage({
        tone: 'error',
        text:
          error instanceof Error
            ? error.message
            : 'El archivo de progreso no es válido.',
      });
    }
  }

  function handleResetProgress() {
    onStateChange((previous) => ({
      ...createInitialState(previous.settings),
      calibrations: {
        desktop: { ...previous.calibrations.desktop },
        mobile: { ...previous.calibrations.mobile },
      },
    }));
    setConfirmReset(false);
    setPendingImport(null);
    setMessage({
      tone: 'success',
      text: 'Progreso restablecido. Se conservan tus ajustes y calibraciones.',
    });
  }

  function handleResetCalibrations() {
    onStateChange((previous) => ({
      ...previous,
      calibrations: {
        desktop: { ...DEFAULT_CALIBRATIONS.desktop },
        mobile: { ...DEFAULT_CALIBRATIONS.mobile },
      },
    }));
    setConfirmCalibrationReset(false);
    setMessage({
      tone: 'success',
      text: 'Calibraciones restablecidas. La próxima sesión volverá a medir tu ritmo.',
    });
  }

  return (
    <section className="screen settings-screen" aria-labelledby="settings-title">
      <div className="screen-heading">
        <p className="eyebrow">Preferencias</p>
        <h1 id="settings-title">Ajustes</h1>
        <p className="screen-heading__lead">
          Ajusta los umbrales de velocidad, gestiona tus datos y revisa la
          calibración de escritura por dispositivo.
        </p>
      </div>

      <fieldset className="panel settings-panel">
        <legend className="panel__legend">Ritmo y dificultad</legend>

        <div className="setting-row">
          <div className="setting-row__text">
            <label htmlFor="reaction-threshold">Umbral de reacción</label>
            <p className="setting-row__hint">
              Si tardas más en empezar a teclear, el intento se marca como
              lento y suma menos puntos.
            </p>
          </div>
          <output
            className="setting-row__value"
            htmlFor="reaction-threshold"
          >
            {reactionSeconds.toFixed(1)} s
          </output>
          <input
            id="reaction-threshold"
            className="setting-row__range"
            type="range"
            min={2}
            max={10}
            step={0.5}
            value={reactionSeconds}
            aria-describedby="reaction-threshold-hint"
            onChange={(event) => {
              const seconds = clamp(Number(event.target.value), 2, 10);
              updateSettings({
                reactionThresholdMs: Math.round(seconds * 1000),
              });
            }}
          />
          <p className="setting-row__hint" id="reaction-threshold-hint">
            Objetivo recomendado: 5 s o menos. Rango de 2 a 10 s.
          </p>
        </div>

        <div className="setting-row">
          <div className="setting-row__text">
            <label htmlFor="writing-base">Margen base de escritura</label>
            <p className="setting-row__hint">
              Tiempo fijo añadido antes de contar la calibración de caracteres
              por segundo.
            </p>
          </div>
          <output className="setting-row__value" htmlFor="writing-base">
            {writingSeconds.toFixed(1)} s
          </output>
          <input
            id="writing-base"
            className="setting-row__range"
            type="range"
            min={0.5}
            max={3}
            step={0.1}
            value={writingSeconds}
            aria-describedby="writing-base-hint"
            onChange={(event) => {
              const seconds = clamp(Number(event.target.value), 0.5, 3);
              updateSettings({ writingBaseMs: Math.round(seconds * 1000) });
            }}
          />
          <p className="setting-row__hint" id="writing-base-hint">
            Entre 0,5 y 3 s. El margen total crece con la longitud del nombre.
          </p>
        </div>

        <div className="setting-row">
          <div className="setting-row__text">
            <label htmlFor="sequential-length">Longitud de las series</label>
            <p className="setting-row__hint">
              Número de Pokémon consecutivos en el modo secuencial.
            </p>
          </div>
          <output className="setting-row__value" htmlFor="sequential-length">
            {state.settings.sequentialLength}
          </output>
          <input
            id="sequential-length"
            className="setting-row__range"
            type="range"
            min={3}
            max={10}
            step={1}
            value={state.settings.sequentialLength}
            aria-describedby="sequential-length-hint"
            onChange={(event) => {
              const length = clamp(
                Math.round(Number(event.target.value)),
                3,
                10,
              );
              updateSettings({ sequentialLength: length });
            }}
          />
          <p className="setting-row__hint" id="sequential-length-hint">
            Entre 3 y 10 Pokémon por serie.
          </p>
        </div>
      </fieldset>

      <section className="panel data-panel" aria-labelledby="data-title">
        <div className="panel__header">
          <div>
            <h2 className="panel__title" id="data-title">
              Gestión de datos
            </h2>
            <p className="panel__hint">
              Exporta un único JSON para sincronizar tu progreso entre
              dispositivos.
            </p>
          </div>
        </div>

        <div className="settings-actions">
          <button
            type="button"
            className="button button--secondary"
            onClick={handleExport}
          >
            Exportar progreso
          </button>

          <div className="settings-file">
            <label htmlFor="import-file">Importar archivo JSON</label>
            <input
              id="import-file"
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
            />
          </div>
        </div>

        {pendingImport && (
          <div className="settings-pending" role="status">
            <p>
              Archivo listo: <strong>{pendingImport.name}</strong>
            </p>
            <div className="settings-pending__actions">
              <button
                type="button"
                className="button button--primary"
                onClick={handleImport}
              >
                Importar y reemplazar
              </button>
              <button
                type="button"
                className="button button--ghost"
                onClick={() => setPendingImport(null)}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {message && (
          <p
            className={`settings-message settings-message--${message.tone}`}
            role={message.tone === 'error' ? 'alert' : 'status'}
          >
            {message.text}
          </p>
        )}

        <div className="settings-danger">
          <h3>Reiniciar progreso</h3>
          <p>
            Borra puntuación, historial y dominio de la Pokédex. Tus ajustes y
            calibraciones se conservan.
          </p>
          {confirmReset ? (
            <div className="settings-danger__confirm" role="alert">
              <p>Esta acción no se puede deshacer. ¿Seguro que quieres borrar todo el progreso?</p>
              <div className="settings-pending__actions">
                <button
                  type="button"
                  className="button button--danger"
                  onClick={handleResetProgress}
                >
                  Sí, borrar el progreso
                </button>
                <button
                  type="button"
                  className="button button--ghost"
                  onClick={() => setConfirmReset(false)}
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="button button--ghost"
              onClick={() => setConfirmReset(true)}
            >
              Restablecer progreso
            </button>
          )}
        </div>
      </section>

      <section className="panel calibration-panel" aria-labelledby="calibration-title">
        <div className="panel__header">
          <div>
            <h2 className="panel__title" id="calibration-title">
              Calibración de escritura
            </h2>
            <p className="panel__hint">
              Velocidad media registrada por tipo de dispositivo. Se actualiza
              con cada respuesta válida.
            </p>
          </div>
        </div>

        <dl className="calibration-list">
          <div>
            <dt>Escritorio</dt>
            <dd>
              {calibrationLabel(
                state.calibrations.desktop.samples,
                state.calibrations.desktop.cpsEma,
              )}
            </dd>
          </div>
          <div>
            <dt>Móvil / táctil</dt>
            <dd>
              {calibrationLabel(
                state.calibrations.mobile.samples,
                state.calibrations.mobile.cpsEma,
              )}
            </dd>
          </div>
        </dl>

        {confirmCalibrationReset ? (
          <div className="settings-danger__confirm" role="alert">
            <p>¿Restablecer las calibraciones de ambos dispositivos?</p>
            <div className="settings-pending__actions">
              <button
                type="button"
                className="button button--danger"
                onClick={handleResetCalibrations}
              >
                Sí, restablecer calibraciones
              </button>
              <button
                type="button"
                className="button button--ghost"
                onClick={() => setConfirmCalibrationReset(false)}
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="button button--ghost"
            onClick={() => setConfirmCalibrationReset(true)}
          >
            Restablecer calibraciones
          </button>
        )}
      </section>

      <section className="panel about-panel" aria-labelledby="about-title">
        <h2 className="panel__title" id="about-title">
          Sobre esta aplicación
        </h2>
        <p>
          Pokédex Speed Trainer es una aplicación hecha por fans para practicar
          la memoria de la Pokédex Nacional. No está afiliada a Nintendo, Game
          Freak ni Creatures Inc.
        </p>
        <p>
          Los nombres y los sprites proceden de la{' '}
          <a href="https://pokeapi.co/" target="_blank" rel="noreferrer">
            PokéAPI
          </a>
          . Pokémon y los nombres de los personajes son marcas de sus
          respectivos propietarios. Esta app se distribuye sin ánimo de lucro.
        </p>
      </section>

      <div className="settings-actions settings-actions--end">
        <button type="button" className="button button--primary" onClick={onExit}>
          Volver
        </button>
      </div>
    </section>
  );
}

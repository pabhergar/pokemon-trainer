# Pokédex Speed Trainer

Aplicación web progresiva (PWA) para memorizar la Pokédex Nacional completa
(#0001–#1025) en ambos sentidos: número → nombre y nombre → número. El objetivo
es evocar cada respuesta en menos de 5 segundos, con apoyo visual de sprites y
repaso espaciado de los puntos débiles.

## Funciones

- Entrenamiento bidireccional, solo número → Pokémon, solo Pokémon → número,
  series secuenciales y repaso de puntos débiles.
- Selección por generaciones (una o varias) como único control de alcance; no
  hay bloques ni rangos personalizados.
- Cronómetro en dos fases: reacción (hasta el primer carácter) y escritura
  (hasta enviar), con umbrales ajustables y calibración por dispositivo.
- Sprites pixel-art embebidos como Data URI Base64, con visibilidad configurable
  (solo en feedback, siempre visible o silueta).
- Dominio por sesión: el progreso y el dominio se calculan solo para la sesión
  actual (o la última) y para las generaciones elegidas, y se reinician al
  empezar otra sesión.
- Estadísticas de la sesión: métricas generales, tarjetas por generación y
  confusiones más frecuentes, sin puntuación total.
- Mapa de calor de la sesión limitado a las generaciones elegidas, con filtro
  por generación, leyenda de dominio y detalle interactivo por Pokémon (estado,
  aciertos, tiempos, peso y confusiones). Al empezar otra sesión, el mapa se
  reinicia con el nuevo progreso.
- Vista de sesión móvil mínima: pokémon, tiempos de reacción/escritura y acciones
  de siguiente/terminar, ajustada a `100dvh` para evitar scroll.
- Exportación e importación de la sesión actual o la última en un único JSON.
- Funcionamiento offline tras la primera carga mediante service worker.
- Interfaz mobile-first en español, pensada para 320 px sin scroll horizontal ni
  desbordamiento vertical en la sesión.

## Stack

- [React 19](https://react.dev/) + TypeScript
- [Vite 8](https://vite.dev/)
- [Vitest](https://vitest.dev/)
- [vite-plugin-pwa](https://vite-pwa-org.netlify.app/) + Workbox
- Sin backend ni base de datos: todo el estado vive en `localStorage`.

## Requisitos

- Node.js **>= 22.22.2** (ver `engines` en `package.json`)
- npm

## Instalación y desarrollo

```bash
npm ci
npm run dev
```

Comandos principales:

```bash
npm test            # tests con Vitest
npm run build       # type-check + build de producción en dist/
npm run verify-build # valida rutas relativas, chunks y PWA tras el build
npm run preview     # sirve dist/ en local (opcional)
npm run generate-icons # regenera los iconos PWA desde el script
```

## Datos y sprites

El catálogo se genera en `src/data/`:

- `names.json`: 1025 entradas `{ id, name, generation }`.
- `gen1.json` … `gen9.json`: un chunk por generación con los sprites
  (`data:image/png;base64,...`) para carga diferida.

Pipeline:

```bash
npm run fetch-data   # descarga nombres y sprites desde PokéAPI y escribe src/data/
npm run verify-data  # comprueba tamaño, orden, IDs y que cada sprite sea un PNG Base64
```

`fetch-data` guarda la caché de especies y sprites en
`.opencode/scratch/pokemon-fetch/` (ignorada por git). Los chunks de generación
se cargan bajo demanda y se precachean en el service worker para que la app
funcione sin conexión después de la primera visita.

## Offline y PWA

`vite-plugin-pwa` genera `sw.js` y `manifest.webmanifest` en cada build. El
service worker precachea el HTML, CSS, JS y todos los chunks de las nueve
generaciones, por lo que el entrenamiento completo queda disponible offline. La
app se puede instalar como PWA en escritorio y móvil.

## Despliegue en GitHub Pages

El workflow `.github/workflows/deploy.yml` compila, ejecuta los tests y publica
`dist/` en GitHub Pages con rutas relativas (compatible con subdirectorios).

1. Sube el repositorio a GitHub.
2. Entra en **Settings → Pages**.
3. En **Build and deployment → Source**, elige **GitHub Actions**.
4. Haz push a `main` (o lanza el workflow manualmente). La URL publicada
   aparecerá en el entorno `github-pages` del workflow.

## Progreso y almacenamiento

El progreso se guarda automáticamente en `localStorage` con la clave
`pokedex-speed-trainer:v1`. Incluye ajustes, la sesión actual o la última (su
alcance de generaciones, historial de intentos, dominio y pesos SRS) y la
calibración de escritura por dispositivo. No se guarda ninguna puntuación total.

- **Exportar**: descarga un JSON fechado con la sesión actual o la última desde
  **Ajustes → Gestión de datos**.
- **Importar**: selecciona un JSON exportado, confirma el reemplazo de la sesión
  actual o la última y revisa los errores de validación en español.
- **Restablecer sesión**: borrado en dos pasos que elimina el historial y el
  dominio de la sesión actual o la última; conserva ajustes y calibraciones. Las
  calibraciones se pueden reiniciar por separado.

## Estructura del proyecto

```
src/
  App.tsx              navegación y estado global
  components/          pantallas y piezas de UI (setup, juego, stats, ajustes)
  data/                catálogo generado y cargadores por generación
  lib/                 lógica pura: matching, tiempos, SRS, estadísticas, storage
  types.ts             tipos compartidos
scripts/
  fetch-pokemon.mjs    generación del dataset desde PokéAPI
  verify-data.mjs      validación del dataset
  generate-icons.mjs   iconos PWA y favicon sin dependencias
  verify-build.mjs     validación del build estático/PWA
public/                iconos PWA y favicon generados
.github/workflows/     despliegue en GitHub Pages
```

## Atribución y descargo

Aplicación hecha por fans, sin ánimo de lucro y **no afiliada a Nintendo, Game
Freak ni Creatures Inc.** Los nombres y sprites de Pokémon proceden de
[PokéAPI](https://pokeapi.co/). Pokémon y los nombres relacionados son marcas de
sus respectivos propietarios.

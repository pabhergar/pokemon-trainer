# Especificación de Requerimientos: Pokédex Speed Trainer

## 1. Visión General y Objetivo del Producto

Desarrollar una aplicación web progresiva (PWA) o estática de alto rendimiento diseñada para entrenar la memoria asociativa bidireccional y visual de la Pokédex Nacional completa (del #0001 al #1025+).

El objetivo del usuario es memorizar todos los Pokémon en orden estricto y ser capaz de evocar la respuesta en **menos de 5 segundos** en ambos sentidos:

* **Número** $\rightarrow$ **Pokémon** (ej. `0025` $\rightarrow$ `Pikachu`)

* **Pokémon** $\rightarrow$ **Número** (ej. `Pikachu` $\rightarrow$ `25`)

* **Apoyo Visual (Sprites):** Integrar sprites en formato Base64 embebido para reforzar la memoria fotográfica y asociativa (Número $\leftrightarrow$ Imagen $\leftrightarrow$ Nombre) sin comprometer el rendimiento ni el funcionamiento *offline*.

## 2. Arquitectura, Datos y Despliegue

* **Naturaleza de la aplicación:** Single Page Application (SPA) 100% client-side (HTML/CSS/JS o framework ligero como React/Vue/Svelte compilado a estáticos), sin necesidad de backend propio.

* **Alojamiento:** Compatible con despliegue estático gratuito (GitHub Pages, Vercel, Cloudflare Pages) bajo un subdirectorio o dominio personalizado.

* **Persistencia:** Uso de `localStorage` o `IndexedDB` para almacenar el progreso del usuario, historial de tiempos, pesos del algoritmo de repetición espaciada (SRS) y configuraciones. Debe incluir opción de **exportar/importar progreso en JSON** para sincronización manual entre PC y móvil.

* **Dataset Estático y Sprites Embebidos (Estilo `pkmnquiz.com`):**

  * El catálogo de Pokémon (ID, nombre oficial, generación y sprite) debe empaquetarse en archivos JSON/JS locales (pudiendo dividirse por generación para *lazy-loading* eficiente si se desea) para garantizar **latencia cero (0 ms)** durante las rondas y soporte 100% *offline*.

  * **Formato de Sprites:** Cada Pokémon debe incluir su mini-sprite (`menu-sprite` o sprite compacto de $\approx 68\times 56\text{ px}$ o $40\times 30\text{ px}$ en PNG optimizado) codificado en **Data URI Base64** (`data:image/png;base64,...`) para renderizarse directamente mediante etiquetas `<img src="data:image/png;base64,..." />` sin realizar miles de peticiones HTTP externas.

  * **Incluir script de construcción (Build/Scraper Script):** Proveer un script auxiliar (Node.js o Python) en el repositorio capaz de generar/actualizar el JSON de datos extrayendo los nombres y convirtiendo los sprites (desde PokéAPI o spritesheets oficiales) a cadenas Base64 optimizadas.

## 3. Mecánica de Tiempos (Cronómetro en Dos Fases)

Para evitar penalizar la velocidad de mecanografía frente a la velocidad de recuperación mental, la medición de tiempo debe dividirse en dos métricas independientes:

### 3.1. Tiempo de Reacción / Evocación ($T_{\text{reacción}}$)

* **Inicio:** En el instante exacto en que se renderiza el estímulo (número o nombre).

* **Detención:** En el primer evento de entrada válido (`keydown` de carácter alfanumérico o evento `input` con longitud $\ge 1$).

* **Umbral objetivo:** $T_{\text{reacción}} \le 5.0\text{ s}$ (configurable por el usuario). Si supera los 5 segundos antes de empezar a teclear, el intento se considera **Lento** aunque la respuesta final sea correcta.

### 3.2. Tiempo de Escritura ($T_{\text{escritura}}$)

* **Inicio:** En el momento en que se detiene $T_{\text{reacción}}$ (primer carácter introducido).

* **Detención:** Al enviar la respuesta (`Enter` o botón de envío).

* **Cálculo adaptable:**

  * En modo **Número** $\rightarrow$ **Pokémon**, el margen permitido para escribir debe escalar dinámicamente según la longitud del nombre del Pokémon objetivo:
    

    $$
    T_{\text{límite\_escritura}} = T_{\text{base}} + (L \times f_{\text{dispositivo}})
    $$

    
    Donde $L$ es el número de caracteres del nombre, $T_{\text{base}}$ es un margen fijo (ej. $1.5\text{ s}$) y $f_{\text{dispositivo}}$ es mayor en pantallas táctiles/móviles que en escritorio.

  * **Modo Adaptativo (Auto-calibración):** El sistema debe registrar la media móvil de velocidad de escritura del usuario (caracteres por segundo) separada por tipo de dispositivo (PC vs. Móvil) y ajustar automáticamente el margen de escritura permitido a su ritmo real, evitando falsos negativos en móvil.

## 4. Motor de Evaluación y Validación de Respuestas

### 4.1. Normalización

Antes de evaluar, tanto la entrada del usuario como el valor esperado deben normalizarse: minúsculas, eliminación de espacios extra, normalización de caracteres especiales/diacríticos (ej. `flabebe` válido para `Flabébé`, `mr mime` o `mr. mime` válidos para `Mr. Mime`, `nidoran f` / `nidoran-f` / `nidoran♀`).

### 4.2. Validación de Texto (Número $\rightarrow$ Pokémon)

1. **Acierto Exacto:** Coincide tras la normalización.

2. **Detección de Confusión con Otro Pokémon (Prioridad Alta):** Si el texto introducido no coincide con el objetivo, pero coincide exactamente (o con distancia mínima) con **otro Pokémon distinto** de la Pokédex, se clasifica como **Confusión**, nunca como error tipográfico.

3. **Tolerancia a Errores Tipográficos (Fuzzy Matching):** Si no es exacto ni coincide con otro Pokémon, calcular la **Distancia de Levenshtein** (o Damerau-Levenshtein) respecto al Pokémon esperado:

   * Umbral sugerido: $1$ error permitido para nombres de $4\text{–}6$ letras; hasta $2$ errores para nombres de $\ge 7$ letras.

   * Si entra dentro del umbral, se valida como **Acierto (con errata leve)**, mostrando la ortografía correcta en el feedback sin penalizar la racha.

### 4.3. Sistema de Puntuación por Cercanía (En caso de Confusión o Fallo)

Cuando el usuario falla o confunde un Pokémon/número, el sistema debe evaluar **qué tan cerca estuvo en el orden de la Pokédex** ($\Delta = \vert{}ID_{\text{usuario}} - ID_{\text{esperado}}\vert{}$):

* **Modo Pokémon** $\rightarrow$ **Número:** $\Delta$ se calcula directamente entre el número introducido y el real.

* **Modo Número** $\rightarrow$ **Pokémon (Confusión con otro Pokémon):** $\Delta$ se calcula entre el ID del Pokémon que escribió el usuario y el ID del Pokémon que realmente correspondía.

* **Escala de Feedback y Puntuación por Cercanía:**

  * $\Delta = 0$: Acierto total (100 pts base).

  * $\Delta = 1$: Error de adyacencia inmediata (anterior/siguiente en la Pokédex). Penalización leve (ej. 50 pts) y refuerzo de orden secuencial.

  * $2 \le \Delta \le 5$: Mismo bloque/línea evolutiva cercana. Penalización media (ej. 25 pts).

  * $6 \le \Delta \le 15$: Misma zona/región aproximada. Penalización alta (ej. 10 pts).

  * $\Delta > 15$ o texto irreconocible: Fallo total (0 pts).

## 5. Modos de Entrenamiento y Progresión por Bloques

### 5.1. Selección de Rango / Bloques

El usuario debe poder filtrar y combinar el pool de entrenamiento mediante:

* **Por Generación:** Gen 1 (1–151), Gen 2 (152–251), ..., Gen 9 (906–1025).

* **Por Bloques Fijos:** Tramos de 10, 20, 25 o 50 Pokémon (ej. `#0001–#0025`, `#0026–#0050`) para dominar anclas numéricas.

* **Rango Personalizado:** Selección manual `Desde ID` – `Hasta ID`.

### 5.2. Modos de Juego y Apoyo Visual

1. **Bidireccional Aleatorio (Principal):** Alterna aleatoriamente entre `Número -> Pokémon` y `Pokémon -> Número`.

2. **Solo Número** $\rightarrow$ **Pokémon** / **Solo Pokémon** $\rightarrow$ **Número**: Para trabajar debilidades específicas.

3. **Modo Secuencial / Anclas:** Presenta series cortas consecutivas (ej. dado el `#0147`, responder `#0147`, `#0148`, `#0149`) para consolidar el orden estricto.

4. **Repaso de Puntos Débiles:** Filtra únicamente los Pokémon con mayor tasa de error, confusiones recurrentes o $T_{\text{reacción}} > 5\text{ s}$.

5. **Configuración de Visibilidad de Sprites (Selector en sesión):**

   * **Solo en Feedback (Por defecto):** Oculto durante la pregunta para no dar pistas en `Número -> Pokémon`, revelándose inmediatamente al responder junto con el número y nombre para anclar la memoria visual.

   * **Siempre Visible (Modo Aprendizaje):** Muestra el sprite junto al número o nombre durante la pregunta para facilitar la asociación inicial de bloques nuevos.

   * **Modo Silueta (Opcional):** Muestra el sprite en negro sólido (`filter: brightness(0)`) durante la pregunta y lo revela a color al responder.

### 5.3. Algoritmo de Repetición Espaciada (SRS) Orientado a Velocidad

Cada entrada de la Pokédex tendrá un peso dinámico de aparición:

* **Acierto +** $T_{\text{reacción}} \le 5\text{ s}$**:** Reduce significativamente la frecuencia de aparición a corto plazo.

* **Acierto +** $T_{\text{reacción}} > 5\text{ s}$ **(Lento):** Mantiene o incrementa ligeramente su peso para entrenar la velocidad de evocación.

* **Confusión cercana (**$\Delta \le 5$**):** Incrementa el peso de **ambos** Pokémon (el objetivo y el confundido) para forzar su diferenciación.

* **Fallo lejano:** Eleva al máximo la prioridad de aparición en las siguientes rondas.

## 6. Requisitos de Interfaz de Usuario (UI/UX) y Responsividad

### 6.1. Diseño Mobile-First y Escritorio

* **Renderizado Pixel-Art Nítido:** Todas las imágenes de sprites en Base64 deben estilizarse con `image-rendering: pixelated;` (y `crisp-edges`) para mantener la nitidez clásica de los sprites de Pokémon al escalarlos sin difuminado.

* **En Escritorio (PC):** Flujo 100% operable con teclado sin tocar el ratón (`Enter` para enviar, atajos rápidos para reiniciar o saltar).

* **En Móvil:**

  * Uso de `inputmode="numeric"` automático cuando la pregunta es `Pokémon -> Número` para desplegar directamente el teclado numérico del sistema operativo.

  * Uso de `autocomplete="off"`, `autocorrect="off"`, `autocapitalize="off"` y `spellcheck="false"` en el campo de texto para evitar que el autocorrector del móvil arruine nombres de Pokémon o revele sugerencias.

  * Diseño compacto en la mitad superior de la pantalla para que el teclado virtual móvil no tape el estímulo ni el temporizador.

### 6.2. Feedback Visual Inmediato

* **Indicador de Tiempo Dual:** Barra de progreso visual que muestre los $5\text{ s}$ de reacción (cambiando de color de verde a ámbar/rojo al acercarse al límite) y, tras empezar a escribir, la transición al margen de escritura.

* **Tarjeta de Resultado Post-Intento:**

  * Mostrar siempre el **sprite en Base64**, el número (`#0059`) y el nombre (`Arcanine`) tras responder, acompañados de $T_{\text{reacción}}$ y $T_{\text{escritura}}$ desglosados.

  * Si hubo confusión, mostrar comparativa visual lado a lado con ambos sprites: `[Sprite] #0058 Growlithe (Tu respuesta)` vs `[Sprite] #0059 Arcanine (Correcto, Δ = 1)`.

  * Mostrar la tira de contexto inmediato de la Pokédex con sus mini-sprites (`[Sprite] #0058` | **`[Sprite] #0059`** | `[Sprite] #0060`) para reforzar visualmente el orden en cada fallo.

### 6.3. Panel de Estadísticas y Mapa de Calor

* **Mapa de Calor de la Pokédex (Grid #1 – #1025):** Cuadrícula visual interactiva donde cada celda muestra el número y el mini-sprite en Base64 (en escala de grises o semitransparente si aún no se domina, y a todo color según el nivel de dominio):

  * Gris / Desaturado: Sin practicar.

  * Rojo/Naranja: Fallos frecuentes o lentos ($> 5\text{ s}$).

  * Amarillo: Dominado parcialmente (solo en un sentido o cerca de $5\text{ s}$).

  * Verde: Dominado en ambos sentidos en $< 5\text{ s}$.

* **Métricas clave:** Tiempo medio de reacción global, porcentaje de la Pokédex dominada bajo el umbral de 5 segundos y top de confusiones más frecuentes.

## 7. Criterios de Aceptación para la Implementación

1. La aplicación debe poder compilarse a archivos estáticos listos para subir a un repositorio de GitHub y servirse mediante GitHub Pages sin errores de rutas relativas.

2. Todos los Pokémon deben contar con su sprite embebido en formato Data URI Base64 (`data:image/png;base64,...`) renderizado con `image-rendering: pixelated`, funcionando sin conexión a internet tras la carga inicial.

3. El cronómetro de 5 segundos debe detenerse exactamente en el primer carácter ingresado, iniciando en ese instante el cronómetro de escritura adaptable.

4. Escribir el nombre exacto de otro Pokémon nunca debe aprobarse como errata tipográfica del Pokémon objetivo; debe detectarse como confusión y calcular su distancia $\Delta$.

5. En dispositivos móviles, el campo de entrada de números debe invocar el teclado numérico nativo y desactivar el autocorrector en entradas de texto.

6. Todo el progreso debe persistir localmente y poder exportarse/importarse en un único archivo `.json`.
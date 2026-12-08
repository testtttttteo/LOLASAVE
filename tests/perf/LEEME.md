# Mediciones de rendimiento (J2 y J3)

Scripts para medir la línea base y comprobar después que el juego no empeoró
(criterios J2 y J3 de `docs/prd-backend-supabase.md`, sección 6).

- `medir.mjs`: abre el juego en Chromium sin interfaz (Playwright) y escribe un JSON con las métricas.
- `servir.mjs`: servidor estático mínimo, sin caché, para servir una carpeta por HTTP.
- `linea-base.json`: resultados de la versión V17.5 (commit `5431c68`), tomados el 2026-12-08.

## Requisitos

- Node 18 o más nuevo.
- Playwright con Chromium ya instalado (`require('playwright')` debe funcionar).
- El juego servido por HTTP. No sirve abrirlo con `file://`.

## Cómo medir

1. Servir la versión a medir. Por ejemplo, la build de Vite:

   ```
   npm run build
   node tests/perf/servir.mjs dist 8765
   ```

   Para volver a medir la línea base: copiar `index.html`, `manifest.webmanifest` e `icon.svg`
   del commit `5431c68` (`git show 5431c68:index.html > carpeta/index.html`, etc.) y servir esa carpeta.

2. En otra terminal:

   ```
   node tests/perf/medir.mjs http://127.0.0.1:8765/ --out resultado.json --etiqueta "despues de T1"
   ```

Opciones:

| Opción | Por defecto | Qué hace |
|---|---|---|
| `--out` | `medicion-<fecha>.json` | Archivo de salida |
| `--reps` | 3 | Repeticiones de cada escenario de fluidez |
| `--reps-carga` | 5 | Repeticiones de cada escenario de carga |
| `--segundos` | 20 | Segundos de combate medidos |
| `--solo` | (todo) | `carga` o `fluidez` |
| `--etiqueta` | vacío | Texto libre que se guarda en el JSON |

Tarda unos 4 minutos con los valores por defecto. Conviene correrlo dos veces y comparar, porque la máquina es compartida.

## Qué mide

**J3, carga.** Celular emulado (Pixel 7 en horizontal, 915x412, táctil), red 4G emulada por CDP
(latencia 40 ms, bajada 9 Mbps, subida 3 Mbps), CPU 4x más lenta, caché deshabilitada.
`interactivo_ms` es el tiempo desde el inicio de la navegación hasta que el botón "Jugar con bots"
está visible y habilitado y ya ocurrió DOMContentLoaded (los manejadores de los botones ya están puestos).
Se mide dos veces: con PeerJS de unpkg.com permitido y con PeerJS bloqueado.

**J2, fluidez.** Partida 2v2 contra bots (mapa claro, draft libre, héroe Su'rulfar, jugador quieto),
jugada por la interfaz real. Se espera la fase `combat`, 1 s de calentamiento y luego se registran
los intervalos entre `requestAnimationFrame` durante 20 s. Escritorio 1280x720 sin limitar la CPU y
celular con CPU 4x. Reporta FPS media, p50, p95, p99, máximo, cuadros de más de 50 ms y la
ocupación del hilo principal en ms por segundo (`hilo_tareas_ms_por_s`).

## Detección del combate después de Vite

El script lee la fase de la partida con `window.__LOLA_PERF.fase()` si existe y, si no, con el global `S`
de la versión de un solo archivo (`S.game.phase`). Con Vite el código pasa a módulos y `S` deja de ser
global, así que conviene exponer un gancho de solo lectura, por ejemplo:

```js
window.__LOLA_PERF = { fase: () => S.game && S.game.phase };
```

Sin gancho el script espera 15 s fijos después de elegir héroe y lo anota en `deteccion`.
Los selectores que usa son `#in-name`, `#puertas [data-p="bots"]`, `#b-bots-ir`, `#dr-roster [data-h]`,
`#dr-lock` y `#drm-lock`; si cambian, hay que ajustar el script.

## Cómo comparar con la línea base

- J3: `interactivo_ms` medio con PeerJS permitido no debe superar la línea base + 1000 ms.
- J2: la FPS media de cada escenario no debe bajar más de 5%. Como en esta máquina los FPS topan en 60,
  mirar también `hilo_tareas_ms_por_s`: si sube claramente más que la dispersión de la línea base,
  hay que revisarlo aunque los FPS no cambien.

## Advertencias

- Chromium sin interfaz dibuja por software (SwiftShader, sin GPU). Los números sirven para comparar
  antes y después en la misma máquina, no como valores absolutos de un celular.
- Comparar solo mediciones hechas en la misma máquina y con las mismas opciones.
- Es una medición orientativa: la prueba manual en celulares reales sigue siendo obligatoria.

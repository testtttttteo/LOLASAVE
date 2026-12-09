# LOLA

Arena de héroes en pixel art medieval para jugar desde el celular o el PC, contra bots o con amigos online.

> **Repositorio oficial:** `testtttttteo/lola_123` (privado). `main` se publica en Cloudflare (Worker de recursos estáticos, ver `docs/prd-backend-supabase.md` sección 12.2): cada push a `main` es un despliegue a producción, así que solo se empuja a `main` lo que pasó las pruebas locales. `testtttttteo/LOLASAVE` queda como copia histórica.

## Cómo jugar con amigos

1. Uno abre el juego, escribe su nombre y toca **Crear sala**. Aparece un código de 4 letras.
2. Elige el modo: **1v1**, **2v2** o **Todos contra todos**. Si faltan jugadores, puede agregar bots.
3. Los demás abren el mismo link, escriben su nombre y el código y tocan **Unirse**. También pueden entrar directo con **Compartir enlace**.
4. El anfitrión toca **Empezar partida**.

El celular del anfitrión calcula la partida, así que conviene que sea el que tenga mejor señal y lo dejen con la pantalla encendida.

## Archivos

- `index.html`: el juego completo, en un solo archivo. Es la entrada de Vite.
- `src/peer.js`: carga PeerJS desde npm (versión fijada) y lo deja en `window.Peer` para el juego.
- `src/backend/`: acceso a Supabase. `cliente.js` crea el cliente con las variables de entorno, `cuenta.js` es la API de cuenta (registro, login, sesión, perfil) y `errores.js` traduce los errores a códigos estables.
- `src/cuenta/`: pantallas de cuenta (login, registro, servidor no disponible y Perfil), sus textos en español e inglés y su CSS.
- `public/`: archivos que se copian tal cual a la raíz del sitio: `manifest.webmanifest` e `icon.svg` (para instalarlo como app, "Agregar a pantalla de inicio") y `.nojekyll`.
- `vite.config.js`, `package.json` y `package-lock.json`: configuración del build y dependencias.
- `.env.example`: plantilla de variables de entorno (valores públicos de Supabase).

Para la conexión online usa PeerJS (conexión directa entre navegadores). No necesita servidor propio.

## Desarrollo

Requiere Node 20.19 o más nuevo, o 22.12 o más nuevo (`.nvmrc` indica 22).

```sh
npm ci                     # instala las dependencias con las versiones fijadas
cp .env.example .env.local # y completa los valores (ver comentarios del archivo)
npm run dev                # servidor de desarrollo
npm run build              # build de producción en dist/
npm run preview            # sirve dist/ para probar el build
```

El juego ahora se debe servir por http(s). Si abres `index.html` directo desde el disco (`file://`), el navegador bloquea los scripts de tipo módulo y se pierde el modo online.

### Cuenta (login obligatorio)

`src/cuenta/index.js` cubre el juego con `#scr-cuenta` hasta que hay una sesión con perfil. Para el juego deja un puente en `window.LolaCuenta`:

- `LolaCuenta.estado`: `'cargando'`, `'sin_sesion'`, `'lista'`, `'sin_servidor'` o `'sin_config'`.
- `LolaCuenta.cuenta`: `{ id, nombre, rol, creadoEn, heroes, skins, equipadas, preferencias }` (congelado) o `null`. `rol` es `'player'` o `'admin'`; `skins` es `[{ heroe, skin }]`, `equipadas` es `{ heroe: skin }` y `preferencias` es `{ idioma, sonido }` (`null` = el jugador nunca las guardó). El nombre y el rol salen siempre de `perfiles`. Nunca incluye el email.
- `LolaCuenta.alCambiar(fn)`: llama a `fn({ estado, cuenta })` en cada cambio y devuelve la función para dejar de escuchar. También se emite el evento `lola:cuenta` en `window`.

Preferencias: `index.html` emite el evento `lola:preferencias` (`{ idioma }` o `{ sonido }`) al cambiar el idioma o el sonido y `src/cuenta/index.js` las guarda con `guardar_preferencias`. Al cargar la cuenta, si el servidor no tiene valor se sube el local; si lo tiene, gana el servidor (el sonido se aplica con el evento `lola:aplicar-preferencias` y el idioma recarga la página una sola vez).

Fuera del menú (sala, selección, combate) el módulo no hace ninguna petición a Supabase: la renovación del token se pausa y se reanuda al volver al menú.

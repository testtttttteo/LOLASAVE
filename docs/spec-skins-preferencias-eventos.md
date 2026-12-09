# Spec: skins y códigos en la cuenta, preferencias sincronizadas, cerrar sesión visible, eventos y roles

Fecha: 2026-12-09. Issues: lola_123 #12 (T8), #34, #11, más trazabilidad y roles (nuevo).
Complementa `docs/prd-backend-supabase.md` (secciones 11.3, 11.5, 11.8 y 11.9). Si algo choca, manda esta spec.

## 1. Problema

- Un código de skin canjeado solo vale en ese navegador y hasta cerrar el juego (`CODIGOS_SKIN` y `skinsLibres` en `index.html`). El dueño canjeó en un dispositivo y en el PC no tenía la skin.
- Idioma y sonido viven en `localStorage`: cada dispositivo vuelve a los valores por defecto.
- El botón de cerrar sesión está dentro de Perfil y el dueño no lo encontró (no recuerda en qué dispositivo).
- No hay registro de lo que pasa con las cuentas (trazabilidad) ni roles.

## 2. Decisiones del dueño (2026-12-09)

| # | Decisión |
|---|---|
| E1 | **Sin límite de intentos de canje por ahora** (cierra P4). Los canjes fallidos sí se registran como evento, para decidir con datos. |
| E2 | **Logs "lo básico" más la última vez que inició sesión.** |
| E3 | Perfil muestra **fecha de creación** a todos; la etiqueta de rol **solo a los admin**. |
| E4 | Dos roles: `player` (por defecto) y `admin`. **Hoy tienen los mismos permisos.** |
| E5 | Cerrar sesión se diseña y prueba en **celular y escritorio**. |

## 3. Restricciones (no negociables)

- **J1:** cero llamadas a Supabase durante el combate. Todo esto ocurre en menú, perfil, colección y selección (antes del combate).
- **J5:** todos los modos siguen funcionando igual. **El mensaje `pick` de PeerJS no cambia de formato.** La skin sigue viajando como hoy (`msg.skin`).
- Escrituras solo por RPC `SECURITY DEFINER` con `search_path = ''` y nombres calificados. RLS en todas las tablas. `GRANT EXECUTE` explícito por función (los permisos por defecto ya están revocados en la primera migración).
- Las migraciones aplicadas **no se editan**. Todo va en una migración nueva.
- El rol **nunca** se lee de `user_metadata` ni del JWT: el jugador puede cambiar sus metadatos. Solo `perfiles.rol`.
- Sin secretos en el repo. Textos nuevos en español e inglés.

## 4. Base de datos (una migración nueva)

### 4.1 `perfiles` (columnas nuevas)

| Columna | Tipo | Regla |
|---|---|---|
| `rol` | text not null default `'player'` | check `rol in ('player','admin')`. Solo cambia con `cambiar_rol` (administración). |
| `ultimo_ingreso` | timestamptz null | Lo pone un trigger cuando Auth actualiza `auth.users.last_sign_in_at`. Backfill desde `auth.users`. |
| `idioma` | text null | check `idioma in ('es','en')`. null = el jugador nunca guardó preferencias. |
| `sonido` | boolean null | null = nunca guardó. |

`creado_en` ya existe.

### 4.2 Skins

- `skins` (`heroe_id` fk `heroes`, `id`, `nombre`, `gratis` bool), pk (`heroe_id`,`id`), id con formato `^[a-z][a-z0-9_]{0,39}$`. Seed: `ton/base` (gratis), `ton/simio`, `smok/base` (gratis), `smok/marea`. Lectura pública (anon y authenticated), como `heroes`.
- `jugador_skins` (`usuario_id` fk perfiles on delete cascade, `heroe_id`, `skin_id`, `origen` check `in ('codigo')`, `obtenido_en`), pk (usuario, heroe, skin), fk compuesta a `skins`. Cada jugador lee las suyas.
- `skins_equipadas` (`usuario_id`, `heroe_id`) pk → `skin_id`, fk compuesta a `skins`. Cada jugador lee las suyas. Equipar `base` = borrar la fila.

### 4.3 Códigos (los jugadores no pueden leer nada de esto)

- `codigos`: `codigo` pk (check `^[A-Z0-9]{3,32}$`), `usos_max` int null (null = sin límite), `usos` int default 0, `vence_en` timestamptz null, `activo` bool default true, `nota` text, `creado_en`.
- `codigo_premios`: `id` identity, `codigo` fk, `tipo` (`heroe`|`skin`), `heroe_id`, `skin_id` (null si tipo heroe; check de coherencia), fk a heroes y skins.
- `canjes`: pk (`codigo`, `usuario_id`), `canjeado_en`.
- Seed: `M0NKE` → skin `ton/simio`; `MAREA` → skin `smok/marea`; ambos sin límite de usos.
- RLS activado, **sin políticas y sin grants** para anon/authenticated.

### 4.4 Eventos (trazabilidad)

Tabla `eventos`: `id` bigint identity pk, `usuario_id` uuid null (**sin FK**: el registro sobrevive aunque se borre la cuenta), `tipo` text con check, `datos` jsonb not null default `'{}'`, `creado_en` timestamptz default now(). Índices (`usuario_id`, `creado_en desc`) y (`tipo`, `creado_en desc`). RLS activado, sin políticas, sin grants para el juego: **solo se lee desde el editor SQL o con service_role**.

Tipos ("lo básico"):

| tipo | Dónde se escribe | datos |
|---|---|---|
| `cuenta_creada` | trigger de alta (se reemplaza la función con `create or replace`) | `{nombre}` |
| `inicio_sesion` | trigger `after update of last_sign_in_at on auth.users` cuando el valor cambia | `{}` |
| `nombre_cambiado` | `cambiar_nombre` (reemplazada) | `{antes, despues}` |
| `codigo_canjeado` | `canjear_codigo` | `{codigo, premios}` |
| `codigo_fallido` | `canjear_codigo` | `{codigo, motivo}` (el código se recorta a 32 caracteres) |
| `rol_cambiado` | `cambiar_rol` | `{antes, despues}` |

No se registra equipar skin ni cambiar preferencias (no es "lo básico"). Nunca se guarda el email ni contraseñas en `datos`.
Backfill: un `cuenta_creada` con `{nombre, retroactivo: true}` y `creado_en = perfiles.creado_en` por cada perfil existente.

**Clave de diseño:** en PL/pgSQL, `raise exception` deshace todo lo escrito en la función, también el evento. Por eso `canjear_codigo` **no lanza excepción en los fallos esperados**: escribe `codigo_fallido` y devuelve `{ok:false, error}`.

### 4.5 Funciones

| Función | Quién | Contrato |
|---|---|---|
| `mi_cuenta()` → jsonb | authenticated | `{id, nombre, rol, creado_en, ultimo_ingreso, idioma, sonido, heroes:[id], skins:[{heroe, skin}], equipadas:{heroe: skin}}`. Sin sesión: error `sin_sesion`. Una sola ida y vuelta. |
| `canjear_codigo(codigo text)` → jsonb | authenticated | Normaliza `upper(trim())`. Éxito: `{ok:true, premios:[{tipo:'skin', heroe, skin} | {tipo:'heroe', heroe}]}`. Fallo: `{ok:false, error}` con `error` en `codigo_invalido` (no existe, inactivo o formato malo), `codigo_vencido`, `codigo_agotado`, `codigo_ya_canjeado`. Atómico: `select ... for update` del código, inserta canje, suma uso, entrega premios con `on conflict do nothing` (si ya tenías el premio, no falla). Sin sesión: `raise sin_sesion`. |
| `equipar_skin(heroe text, skin text)` → void | authenticated | `base` borra la fila. Si no: la skin existe (`skin_inexistente`) y es gratis o la tienes (`skin_bloqueada`). |
| `guardar_preferencias(idioma text, sonido boolean)` → void | authenticated | Un parámetro null no cambia ese campo. Idioma inválido: `preferencia_invalida`. |
| `cambiar_rol(usuario uuid, rol text)` → void | **solo administración** (sin grant al juego) | Valida rol y que el perfil exista; registra `rol_cambiado`. |

`cambiar_nombre` se reemplaza (misma firma y mismos errores) para registrar `nombre_cambiado` solo cuando el nombre cambia de verdad.

### 4.6 Pruebas SQL (pgTAP, `supabase/tests/*.sql`, `npx supabase test db`)

RLS (un jugador no ve filas de otro; nadie del juego lee `codigos`, `codigo_premios`, `canjes`, `eventos`), grants (`cambiar_rol` no ejecutable por anon/authenticated), cada error de cada RPC, canje doble, código vencido/agotado/inactivo, premio ya obtenido, evento registrado en éxito y en fallo, trigger de inicio de sesión, rol por defecto `player`, el jugador no puede cambiar su rol por ninguna vía.

## 5. Cliente

### 5.1 Cuenta (`src/backend/cuenta.js`, `src/cuenta/`)

- `cargarCuenta()` usa `mi_cuenta()`. `LolaCuenta.cuenta` (congelado, sin email para el juego) pasa a ser `{id, nombre, rol, creadoEn, heroes, skins:[{heroe,skin}], equipadas:{}, preferencias:{idioma, sonido}}`. Se mantiene compatible con lo que ya usa el juego.
- Perfil: "Jugando desde: <fecha local>" para todos; etiqueta "Admin" solo si `rol === 'admin'`.
- **Cerrar sesión visible (#11):** primero reproducir en celular emulado (Playwright `devices['Pixel 7']` y `iPhone 13`) y en escritorio 1366x768, y averiguar la causa real (por ejemplo, que `Perfil` quede fuera del pie del menú). La salida debe ser visible desde el menú principal en ambos sin scroll. Proponer el cambio mínimo y coherente con el estilo actual.

### 5.2 Preferencias (#34)

- `index.html` emite `lola:preferencias` (CustomEvent con `{idioma}` o `{sonido}`) al cambiar sonido o idioma. Es un cambio mínimo en esos dos lugares.
- Al cargar la cuenta: si el servidor tiene `null`, se sube lo local. Si tiene valores, **gana el servidor**: sonido se aplica en el momento; idioma se escribe en `localStorage` y, si difiere del actual, se recarga **una sola vez** (con guarda contra bucles) y solo si no hay partida en curso.
- El cambio de idioma hoy recarga al instante: guardar en el servidor antes de recargar, con un tope de espera de unos 1,5 s. Si falla, se recarga igual (el valor local sigue siendo correcto).
- Nunca durante el combate (J1).

### 5.3 Skins y códigos (#12)

- Se eliminan `CODIGOS_SKIN` y `skinsLibres` del cliente.
- `skinLibre(k, sk)` consulta las skins de `LolaCuenta.cuenta`. Sin sesión lista, solo se permiten las gratis.
- Al cargar la cuenta, `S.skinDraft` se inicializa con `equipadas`.
- Elegir una skin en la ventana de skins llama a `equipar_skin` en segundo plano, sin bloquear la interfaz. Si falla, se informa sin romper la selección.
- "Redimir código" llama a `canjear_codigo`: botón deshabilitado mientras espera, mensaje por cada error (es/en), muestra lo desbloqueado y actualiza la cuenta en memoria sin recargar.
- La lógica va en un módulo nuevo (`src/cuenta/skins.js` + `src/backend/skins.js`) expuesto como `window.LolaSkins`; `index.html` solo cambia lo mínimo.

## 6. Pruebas E2E (en el repo, `tests/e2e/`)

Scripts de Node con `playwright` (ya instalado; no correr `playwright install`) contra `vite` y Supabase local:

- Canjear `MAREA` en un contexto de navegador y ver la skin desbloqueada y equipada en **otro contexto** con la misma cuenta.
- Cada error de canje muestra su mensaje.
- Preferencias: cambiar sonido e idioma en un contexto y verlos aplicados en otro.
- Cerrar sesión visible y funcional en celular y escritorio.
- Perfil muestra la fecha; un admin (promovido con SQL) ve la etiqueta y un player no.
- **J1:** una partida contra bots no hace ninguna petición a Supabase entre el inicio y el fin del combate.
- **J5:** humo de los modos (online por código, bots, entrenamiento, PvE) sin errores de consola.

## 7. Fuera de alcance

Límite de intentos (E1), generador de códigos (#15), permisos distintos para admin, panel de administración, registrar equipar skin o preferencias, mostrar el último ingreso en la interfaz.

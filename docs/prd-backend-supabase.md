# LOLA: backend con Supabase (PRD y spec técnico)

| | |
|---|---|
| Estado | **Spec aprobado. Implementación sin empezar.** |
| Rama | `claude/backend-supabase` (parte de `claude/mattpocock-skills`, que agrega las skills de Matt Pocock) |
| Fecha | 2026-12-08 |
| Origen | Sesión de grilling (21 preguntas) con el dueño del producto. Todas las decisiones de este documento fueron confirmadas por él. |
| Documento relacionado | [`lanzamiento-publico.md`](./lanzamiento-publico.md): lo que falta para abrir el juego al público |

---

## 0. Cómo retomar esta rama

**Tareas abiertas:** los issues de GitHub de `lola_123`, empezando por la hoja de ruta (issue #37) (etiqueta `tu-tarea` para el dueño, `desarrollo` para código).

**Repositorio oficial desde 2026-12-08: `testtttttteo/lola_123` (privado), rama `main`** (decisión D24). Se copió de `testtttttteo/LOLASAVE` con toda la historia; el `main` viejo quedó como `main-anterior`. LOLASAVE ya no se usa.

Si vas a continuar este trabajo, lee en este orden:

1. **Sección 1 (Resumen)** para entender el objetivo en 2 minutos.
2. **Sección 14 (Plan de tareas)**: dice qué está hecho, qué sigue y en qué orden.
3. **Sección 15 (Pendientes por refinar)**: decisiones que **no** están cerradas. No las asumas; resuélvelas con el dueño del producto antes de implementar la tarea que las necesite.
4. El resto del documento cuando trabajes en cada parte.

Reglas que no se negocian (vienen de las decisiones del dueño):

- **La jugabilidad no puede empeorar.** Ninguna llamada a Supabase durante el combate (ver sección 6).
- **Las partidas siguen con PeerJS.** El flujo de salas por código no cambia.
- **Toda escritura en la base pasa por funciones del servidor (RPC).** El cliente nunca escribe directo en tablas.
- **Cada cambio de esquema es una migración en el repo.** Nunca se edita el esquema de producción a mano.

---

# Parte I: Producto (PRD)

## 1. Resumen

LOLA es una arena de héroes en pixel art que se juega en el navegador (celular o PC), contra bots o con amigos por PeerJS. Hoy no tiene backend: el progreso vive en el navegador y se pierde.

Esta versión agrega **cuentas con login, progreso persistente, héroes desbloqueables, skins por cuenta, códigos de canje y estadísticas por héroe**, usando **Supabase** como backend. La partida en sí sigue igual (PeerJS, calculada en el celular del anfitrión). El despliegue será en **Cloudflare Pages** (en otra sesión).

## 2. Problema

Desde la perspectiva del jugador:

- **No hay identidad.** El nombre se escribe en cada dispositivo y cualquiera puede usar el mismo.
- **El progreso no existe.** Todos los héroes están disponibles desde el inicio, así que no hay sensación de avance.
- **Las skins canjeadas se pierden al recargar la página.** Hoy viven solo en memoria.
- **Los códigos de canje están a la vista** en el código fuente (`M0NKE`, `MAREA`) y no tienen límites.
- **No hay estadísticas.** No sabes cuánto has jugado ni qué tan bien te va con cada héroe.

Desde la perspectiva del dueño del producto:

- No hay base para una progresión tipo Brawl Stars (tutorial, monedas, tienda) que se quiere construir más adelante.
- El objetivo de largo plazo es **lanzar el juego al público**. Para eso hace falta una base sólida, aunque la primera versión sea para un grupo chico.

## 3. Solución

- El jugador **crea una cuenta** con email, contraseña y un nombre único, e inicia sesión antes de entrar al menú.
- Una cuenta nueva empieza con **7 héroes**. El resto se desbloquea con **códigos**.
- Cada cuenta tiene sus **skins** y elige **una equipada por héroe**.
- Al terminar una partida **online en la que todos son humanos**, se suman las **estadísticas por héroe**: partidas jugadas, ganadas y daño total.
- Todo esto se guarda en Supabase y acompaña al jugador en cualquier dispositivo.
- **La partida se juega exactamente igual que hoy.**

## 4. Objetivos y no objetivos

### Objetivos de la v1 (esta fase)

1. Login con email y contraseña, obligatorio.
2. Progreso persistente: héroes, skins, skin equipada por héroe.
3. Códigos de canje validados en el servidor.
4. Estadísticas por héroe en el perfil.
5. Jugabilidad igual o mejor que hoy, verificada con criterios medibles.
6. Base técnica para escalar: Vite, módulos, migraciones, tests, entornos separados.

### No objetivos (fuera de alcance de la v1)

Ver sección 16. En resumen: tienda, monedas, tutorial, lista de salas abiertas, servidor autoritativo, dividir el `index.html`, despliegue (va en otra sesión) y todo lo que figura en `lanzamiento-publico.md`.

## 5. Usuarios

- **v1: beta privada.** Un grupo de amigos, menos de 50 personas.
- **Futuro: público abierto.** El diseño de la v1 no debe impedirlo. Lo que falta está en `lanzamiento-publico.md`.

## 6. Requisito central: la jugabilidad no empeora

Criterios de aceptación medibles (aprobados por el dueño):

| # | Criterio | Cómo se verifica |
|---|---|---|
| J1 | **Cero llamadas a Supabase durante el combate.** Solo antes (login, perfil, selección, inicio de partida) y después (guardar estadísticas). | Test de Playwright que juega una partida contra bots e intercepta la red. Falla si hay una petición a Supabase entre el inicio y el fin del combate. |
| J2 | **Cuadros por segundo:** la caída máxima respecto de la línea base es del 5%. | Medición de duración de cuadros en navegador automatizado, antes y después. |
| J3 | **Carga:** el tiempo hasta poder tocar "Jugar" sube como máximo +1 s. | Medición en celular emulado con red 4G simulada. |
| J4 | **Guardar en segundo plano:** guardar estadísticas no bloquea la pantalla de resultados. Si Supabase está lento o falla, el juego sigue. | Test que simula un Supabase lento y comprueba que la interfaz responde. |
| J5 | **Todos los modos funcionan igual:** online por código, contra bots, entrenamiento y PvE. | Pruebas de humo automáticas por modo, más una prueba manual con amigos antes de publicar. |

Nota: las mediciones en navegador automatizado son orientativas. La prueba manual en celulares reales es obligatoria antes de publicar.

**Regla de diseño que se deriva:** toda llamada a Supabase es asíncrona y **no bloquea** el juego, salvo el login (que es la puerta de entrada). Si una llamada durante el flujo de partida falla (confirmar participación, guardar estadísticas), la partida se juega igual y simplemente no se registra.

## 7. Historias de usuario

### Cuenta

1. Como jugador nuevo, quiero crear una cuenta con email, contraseña y nombre, para guardar mi progreso.
2. Como jugador nuevo, quiero saber si el nombre que elijo está disponible antes de enviar el formulario, para no perder lo que escribí.
3. Como jugador, quiero iniciar sesión con mi email y contraseña, para recuperar mi progreso en cualquier dispositivo.
4. Como jugador, quiero que la sesión quede iniciada en mi dispositivo, para no escribir la contraseña cada vez que abro el juego.
5. Como jugador, quiero cerrar sesión, para usar el juego en un dispositivo compartido sin dejar mi cuenta abierta.
6. Como jugador, quiero cambiar mi nombre sin perder mi progreso, para corregir un error o cambiar de identidad.
7. Como jugador, quiero ver un mensaje claro si mi contraseña es muy corta o mi email no es válido, para corregirlo.
8. Como jugador que olvidó su contraseña, quiero saber qué hacer (contactar al administrador), para no quedarme bloqueado.
9. Como jugador, quiero ver un mensaje claro si el servidor está en pausa o caído, para saber que no es un problema mío y avisar al administrador.
10. Como jugador, quiero que otros jugadores nunca vean mi email, para proteger mi privacidad.

### Héroes

11. Como jugador nuevo, quiero empezar con 7 héroes que cubran roles distintos, para aprender a jugar.
12. Como jugador, quiero ver qué héroes tengo y cuáles están bloqueados, para saber qué me falta desbloquear.
13. Como jugador, quiero desbloquear héroes con códigos, para ampliar mi colección.
14. Como jugador, quiero que mis héroes desbloqueados se conserven en cualquier dispositivo.
15. Como jugador en una sala, si todos mis héroes ya fueron tomados, quiero poder elegir un héroe prestado solo para esa partida, para no quedarme sin jugar.
16. Como jugador, quiero que un héroe prestado se distinga visualmente, para saber que no es mío.

### Skins

17. Como jugador, quiero ver qué skins tengo para cada héroe.
18. Como jugador, quiero equipar una skin por héroe, para que se use automáticamente cuando lo elijo.
19. Como jugador, quiero que mi skin equipada se conserve en cualquier dispositivo.
20. Como jugador, quiero que las skins canjeadas no se pierdan al recargar la página.
21. Como jugador en una partida, quiero que los demás vean la skin que tengo equipada.

### Códigos

22. Como jugador, quiero canjear un código y ver qué me dio, para saber qué desbloqueé.
23. Como jugador, quiero un mensaje claro si el código no existe, venció, se agotó o ya lo usé.
24. Como jugador, quiero que un código promocional (como `MAREA`) funcione para mí aunque otros ya lo hayan usado.
25. Como administrador, quiero crear códigos promocionales sin límite de usos, para repartirlos en el grupo.
26. Como administrador, quiero crear códigos de un solo uso, para regalos individuales.
27. Como administrador, quiero generar lotes de códigos de un solo uso para un premio, para no escribirlos a mano.
28. Como administrador, quiero que un código pueda dar varios premios (un pack de héroes y skins).
29. Como administrador, quiero que un código pueda vencer en una fecha.
30. Como administrador, quiero que nadie pueda leer la lista de códigos desde el juego.
31. Como administrador, quiero que se limiten los intentos fallidos de canje, para evitar que adivinen códigos.

### Estadísticas

32. Como jugador, quiero ver cuántas partidas jugué y gané con cada héroe.
33. Como jugador, quiero ver el daño total que hice con cada héroe.
34. Como jugador, quiero ver un resumen de mis estadísticas en mi perfil.
35. Como jugador, quiero que solo cuenten las partidas en las que todos los jugadores son humanos, para que las estadísticas reflejen habilidad real.
36. Como jugador, quiero que las partidas de entrenamiento, contra bots y PvE no afecten mis estadísticas.
37. Como jugador que se queda en una partida, quiero que cuente aunque otro jugador abandone.
38. Como jugador, quiero que abandonar una partida cuente como derrota, para que nadie se salve de perder cerrando la pestaña.
39. Como jugador, quiero que guardar las estadísticas no me haga esperar en la pantalla de resultados.
40. Como administrador, quiero un registro de cada resultado reportado, para detectar trampas y corregirlas.
41. Como administrador, quiero poder resetear las estadísticas de un jugador que hizo trampa.

### Reglas de partida

42. Como jugador, quiero que los baneos solo se activen cuando todos los jugadores de la sala tienen al menos 15 héroes, para que nadie quede sin opciones.
43. Como anfitrión, quiero que la sala funcione igual que hoy (código de 4 letras), para no aprender nada nuevo.

### Operación

44. Como administrador, quiero recuperar la contraseña de un jugador desde el panel de Supabase, mientras no haya un servicio de correo.
45. Como administrador, quiero cambiar los héroes iniciales desde el panel sin publicar una versión nueva.
46. Como administrador, quiero un backup automático de los datos, porque el plan gratis no tiene.
47. Como administrador, quiero un procedimiento documentado para reactivar Supabase si se pausa.
48. Como desarrollador, quiero un entorno local para probar sin tocar los datos reales.
49. Como desarrollador, quiero tests automáticos que comprueben que un jugador no puede leer ni modificar datos ajenos.

## 8. Supuestos confirmados

El dueño del producto confirmó estos supuestos. Están aquí para revisión.

**Cuenta y sesión**

1. La pantalla de login aparece **antes del menú principal**. El registro pide email, contraseña y nombre.
2. La contraseña tiene **mínimo 6 caracteres** (decisión D21; antes 8).
3. La sesión **queda iniciada** en el dispositivo hasta que el jugador cierre sesión.
4. El nombre tiene **de 3 a 14 caracteres**, solo letras A-Z (sin tildes ni ñ) y números. Es **único sin distinguir mayúsculas** y **se puede cambiar** desde el perfil.

**Datos**

5. El **idioma y el sonido siguen siendo por dispositivo** (`localStorage`), no por cuenta.
6. Cada cuenta tiene sus skins y **una equipada por héroe**. Se equipan desde la pantalla de Héroes existente. Las skins base son gratis para todos.
7. Las estadísticas por héroe se muestran en la ficha del héroe y en un resumen del perfil.
8. Un **héroe prestado suma estadísticas** a ese héroe, pero **no lo desbloquea**.

**Reglas de partida**

9. Los baneos solo se habilitan si **todos** los jugadores de la sala tienen **15 o más héroes**.
10. Al entrar a una sala, cada jugador envía al anfitrión su ID de usuario, sus héroes y sus skins equipadas. **El anfitrión no consulta Supabase.**

**Proyecto**

11. Este spec define el despliegue en Cloudflare Pages, pero **desplegar queda para otra sesión**.
12. Fuera de alcance en la v1: tienda, monedas, tutorial, lista de salas abiertas, servidor autoritativo y dividir el `index.html`.

## 9. Riesgos aceptados

| Riesgo | Por qué se acepta en la v1 | Mitigación |
|---|---|---|
| Supabase Free se pausa tras 1 semana sin uso y **nadie puede jugar** (login obligatorio) | Decisión explícita del dueño (plan Free permanente y login obligatorio). | Pantalla de error clara y procedimiento documentado de reactivación (sección 12.4). |
| Supabase Free **no tiene backups** | Plan Free. | Backup automático propio (sección 12.5). |
| Registro **sin verificar el correo**: alguien podría registrarse con un correo ajeno | Grupo cerrado de amigos. Evita depender de un servicio de correo. | Se activa la verificación antes del lanzamiento público. |
| Recuperación de contraseña **manual** | El correo de fábrica de Supabase solo envía a miembros del equipo del proyecto (máximo 2 por hora). | Botón listo y desactivado hasta conectar un SMTP. |
| El **anfitrión** informa las estadísticas de todos y podría falsificarlas | Las partidas se calculan en su celular. La protección real requiere un servidor autoritativo. | Solo se aceptan resultados de jugadores que confirmaron participar, con límites de cordura, un reporte por partida y registro auditable. |
| Si el anfitrión se desconecta, **la partida no se registra** | Consecuencia del punto anterior. | Se resuelve con el servidor autoritativo (futuro). |
| El anfitrión confía en la lista de héroes que declara cada jugador | El anfitrión no consulta Supabase (para no tocar la jugabilidad). | Se resuelve con el servidor autoritativo (futuro). |
| Un corte de señal involuntario cuenta como derrota | Es la norma en juegos competitivos y desincentiva abandonar. | El administrador puede corregir a mano. |

---

# Parte II: Spec técnico

## 10. Arquitectura

```
                         Navegador del jugador
  +--------------------------------------------------------------+
  |  Juego existente (index.html)                                 |
  |    menú -> sala -> selección -> combate -> resultados          |
  |        |            |                          |               |
  |        |  (pocos puntos de integración)        |               |
  |        v            v                          v               |
  |  Módulo backend (nuevo, en módulos aparte)                    |
  |    auth | progreso | codigos | partidas                        |
  +--------|---------------------------------------|--------------+
           | HTTPS (supabase-js)                  | PeerJS (WebRTC)
           v                                      v
  +--------------------+              +---------------------------+
  | Supabase           |              | Otros jugadores           |
  | (São Paulo)        |              | (el anfitrión calcula     |
  |  Auth              |              |  la partida, igual que hoy)|
  |  Postgres + RLS    |              +---------------------------+
  |  Funciones RPC     |
  +--------------------+
```

Principios:

- **El juego no habla con Supabase directamente.** Solo con el **módulo backend**, que expone una interfaz chica. Así el juego no depende de detalles de Supabase y el módulo se puede probar solo.
- **Lecturas con RLS, escrituras con RPC.** El cliente puede leer **solo sus propias filas** gracias a RLS. Para escribir, llama a funciones de Postgres (`SECURITY DEFINER`, con `search_path` fijo) que validan todo. Ninguna tabla tiene políticas de `insert`, `update` ni `delete` para el rol `authenticated`.
- **La partida no pasa por Supabase.** PeerJS sigue igual. El anfitrión no consulta Supabase.

## 11. Decisiones de implementación

### 11.1 Build y estructura

- Se introduce **Vite** como herramienta de build. El `index.html` existente sigue siendo la entrada y el juego no se reescribe.
- El código nuevo (módulo backend y pantallas de cuenta) vive en **módulos ES aparte**, no dentro del `index.html`.
- Las dependencias se instalan con **npm, con versión fijada**: `@supabase/supabase-js` y también **PeerJS** (hoy se carga desde unpkg sin control de integridad; pasar a npm elimina ese riesgo).
- La URL y la clave pública de Supabase se inyectan como **variables de entorno** de Vite (por ejemplo `VITE_SUPABASE_URL`). La clave pública es pública por diseño. **Nunca** se pone en el cliente la clave `service_role`.
- **Dividir el `index.html` en módulos queda fuera de esta fase** (ver `lanzamiento-publico.md`, punto 8).

### 11.2 Entornos

| Entorno | Qué es | Uso |
|---|---|---|
| Desarrollo | Supabase **local en Docker** (CLI de Supabase) | Desarrollo y tests. Se resetea en segundos. |
| Producción | Proyecto Supabase en la nube, plan **Free**, región **São Paulo (`sa-east-1`)** | Datos reales. La región es **irreversible**. |

- El esquema se define con **migraciones SQL** en el repo y se aplica en orden: primero local, después producción.
- Los datos de catálogo (héroes, skins y códigos iniciales) se cargan con un **seed** o con migraciones de datos.

### 11.3 Modelo de datos

Los nombres son orientativos y se confirman al implementar. Todas las tablas tienen **RLS activado**.

**Catálogo** (lo define el administrador; los jugadores lo leen):

- `heroes`: `id` (la clave del juego, por ejemplo `beast`), `nombre`, `inicial` (bool), `activo` (bool).
  - Iniciales: `beast` (Su'rulfar), `lire` (Lire), `monh` (Monh), `maidas` (Maidas), `nigromante` (Karilthal), `biteroi` (Biteroi), `trelgon` (Trelgon).
- `skins`: (`heroe_id`, `id`), `nombre`, `gratis` (bool). Las skins `base` son gratis.

**Jugador** (cada uno lee solo lo suyo):

- `perfiles`: `id` (= `auth.users.id`), `nombre`, fechas. Restricción: `nombre` cumple `^[A-Za-z0-9]{3,14}$` y es único sobre `lower(nombre)`.
- `jugador_heroes`: (`usuario_id`, `heroe_id`), `origen` (`inicial` o `codigo`), `obtenido_en`.
- `jugador_skins`: (`usuario_id`, `heroe_id`, `skin_id`), `origen`, `obtenido_en`.
- `skins_equipadas`: (`usuario_id`, `heroe_id`) → `skin_id`. Solo puede apuntar a una skin gratis o que el jugador tenga.
- `estadisticas_heroe`: (`usuario_id`, `heroe_id`), `jugadas`, `ganadas`, `dano_total` (bigint), `actualizado_en`.

**Códigos** (los jugadores **no** pueden leerlos):

- `codigos`: `codigo` (normalizado a mayúsculas), `usos_max` (vacío = sin límite; 1 = un solo uso), `usos`, `vence_en` (opcional), `activo`, `nota`.
- `codigo_premios`: `codigo`, `tipo` (`heroe` o `skin`), `heroe_id`, `skin_id`. Un código puede tener varios premios.
- `canjes`: (`codigo`, `usuario_id`), `canjeado_en`. La clave primaria impide canjear dos veces.
- `canje_intentos`: registro de intentos para limitar los fallos.
- Carga inicial: `M0NKE` (skin `simio` de `ton`) y `MAREA` (skin `marea` de `smok`), sin límite de usos.

**Partidas** (registro y auditoría):

- `partidas`: `id`, `anfitrion_id`, `modo`, `cuenta_para_estadisticas` (bool, decidido al iniciar), `estado` (`abierta`, `registrada`, `rechazada`, `vencida`), fechas.
- `partida_participantes`: (`partida_id`, `usuario_id`), `heroe_id`, `confirmado_en`.
- `partida_reportes`: el reporte en bruto del anfitrión (`jsonb`), quién lo envió, cuándo, si se aceptó y el motivo de rechazo. Es el **registro auditable**. Aquí sí conviene JSONB, porque se guarda tal cual llegó.

### 11.4 Alta de cuenta

- El registro usa Supabase Auth (email y contraseña). El nombre viaja en los metadatos del registro.
- Un **trigger** sobre la creación del usuario crea el perfil y entrega los **héroes iniciales** (los marcados `inicial = true` en ese momento) en la misma transacción. Si el nombre no es válido o está tomado, el registro completo falla y no queda una cuenta a medias.
- Una función `nombre_disponible(nombre)` permite avisar **antes** de enviar el formulario.
- Configuración de Auth: confirmación de correo **desactivada**, contraseña mínima de **6** caracteres (D21).
- **El error del trigger no llega al cliente con supabase-js** (verificado en T6): supabase-js envía `X-Supabase-Api-Version: 2024-01-01` y con esa cabecera Auth responde HTTP 500 `unexpected_failure` / "Database error saving new user", no `nombre_tomado`. Con curl sin esa cabecera sí llega `nombre_tomado`. Por eso el cliente valida el formato y llama a `nombre_disponible` antes de registrar, y si el registro da 500 vuelve a consultar `nombre_disponible` para distinguir la carrera (`nombre_tomado`) de un error real (`desconocido`). El comentario de la migración `20261208200000` describe el comportamiento sin cabecera; no se edita porque la migración ya está aplicada.
- Cambiar los héroes iniciales afecta solo a las cuentas **nuevas**.
- **`perfiles.nombre` es la única fuente de verdad del nombre.** El nombre de los metadatos del registro (`user_metadata.nombre`) solo se lee una vez, en el alta. Después el propio jugador puede cambiar sus metadatos y quedan desincronizados, así que **nunca** se lee el nombre de `user_metadata` ni del JWT (ni en el cliente ni en el servidor).

### 11.5 Funciones del servidor (contratos)

Todas validan que haya una sesión iniciada (`auth.uid()`), salvo las de administrador.

| Función | Qué hace | Validaciones |
|---|---|---|
| `nombre_disponible(nombre)` | Responde si el nombre se puede usar. | Formato y unicidad. |
| `cambiar_nombre(nombre)` | Cambia el nombre del jugador. | Formato y unicidad. |
| `canjear_codigo(codigo)` | Entrega los premios y devuelve qué se desbloqueó. | Existe, está activo, no venció, quedan usos y no lo canjeaste. Límite de intentos fallidos (por ejemplo 10 por hora por cuenta, a refinar). El canje es atómico: suma el uso y entrega los premios en una sola transacción. Si ya tenías un premio, no falla. |
| `equipar_skin(heroe, skin)` | Equipa una skin para un héroe. | La skin es gratis o la tienes. |
| `abrir_partida(modo, humanos, total)` | La llama el anfitrión al empezar. Devuelve el ID de la partida. | `cuenta_para_estadisticas = (modo online) y (humanos = total) y (humanos >= 2)`. |
| `confirmar_participacion(partida, heroe)` | Cada jugador avisa que está en la partida. | La partida está abierta y dentro del plazo. |
| `registrar_partida(partida, resultados)` | El anfitrión informa los resultados de todos al terminar. | Quien llama es el anfitrión. Un solo reporte por partida. Solo se aplican resultados de jugadores que confirmaron. Límites de cordura sobre el daño. Si la partida no cuenta, se guarda el reporte y no se suman estadísticas. |
| `generar_codigos(premios, cantidad, usos_max, vence)` | **Administrador.** Crea un lote de códigos aleatorios. | No se puede llamar desde el juego (sin permiso de ejecución para `anon` ni `authenticated`). Se usa desde el editor SQL. |

Las lecturas (perfil, héroes, skins, equipadas y estadísticas) se hacen con `select` directos protegidos por RLS. Si conviene, se agrupan en una sola función `mi_progreso()` para cargar todo en una ida y vuelta.

### 11.6 Flujo de una partida que cuenta

1. **Sala (igual que hoy).** Al unirse, cada cliente envía al anfitrión por PeerJS: nombre, ID de usuario, héroes que tiene y skins equipadas. Esto **amplía el mensaje `hello` actual**.
2. **Antes del combate.** El anfitrión llama a `abrir_partida` y difunde el ID por PeerJS. Cada jugador llama a `confirmar_participacion` en segundo plano. Si algo falla, la partida se juega igual y no se registra.
3. **Combate.** **Cero llamadas a Supabase** (criterio J1).
4. **Fin de la partida** (fase `gameover`). El anfitrión arma los resultados: héroe, si ganó y el **daño acumulado de toda la partida**. Hoy el juego mide el daño por ronda (`dmgRound`), así que hay que acumularlo en todas las rondas. Los que abandonaron van incluidos como derrota, con el daño que alcanzaron a hacer. El anfitrión llama a `registrar_partida` en segundo plano (criterio J4).

### 11.7 Selección de héroes

- El selector muestra los héroes propios disponibles y los bloqueados.
- **Héroe prestado:** si ninguno de tus héroes está libre (por tomados o baneados), puedes elegir cualquier héroe libre. Se marca como prestado en la interfaz y en el estado de la partida. Suma estadísticas a ese héroe y no lo desbloquea.
- **El anfitrión valida** cada elección contra la lista declarada por el jugador: héroe propio, o prestado solo si no quedaba ninguno propio libre.
- **Baneos:** el anfitrión los habilita solo si todos los jugadores declararon 15 o más héroes. Si no, se juega sin fase de baneo.
- **Elección automática** al acabarse el tiempo: debe respetar las mismas reglas. Hoy elige entre todos los libres.
- Los **bots** no cambian: pueden usar cualquier héroe.

### 11.8 Pantallas nuevas o cambiadas

- **Login y registro**, antes del menú. Registro: email, contraseña (8 o más) y nombre (con aviso de disponibilidad). Login: email y contraseña. Enlace "Olvidé mi contraseña" que explica que hay que contactar al administrador (el botón real queda desactivado hasta tener SMTP).
- **Servidor no disponible:** mensaje claro si Supabase no responde (por ejemplo, proyecto pausado), con un botón para reintentar.
- **Perfil:** nombre (editable), resumen de estadísticas y cerrar sesión.
- **Héroes:** estado bloqueado o desbloqueado, skins propias, skin equipada y estadísticas del héroe.
- **Redimir código:** pasa a llamar a `canjear_codigo`. Se elimina `CODIGOS_SKIN` del cliente.
- Todo texto nuevo pasa por el sistema de traducción existente (español e inglés).

### 11.9 Seguridad

- **RLS en todas las tablas.** Lecturas solo de filas propias. El catálogo se puede leer. `codigos`, `codigo_premios`, `canjes`, `canje_intentos` y `partida_reportes` no son legibles por los jugadores.
- **Escrituras solo por RPC** (`SECURITY DEFINER`, `search_path` fijo y validación de entradas).
- **Funciones de administrador** sin permiso de ejecución para los roles del juego.
- **Secretos fuera del repo.** La clave `service_role` y la conexión a la base nunca van al cliente ni al repo; van en secretos de GitHub o Cloudflare.
- **Email privado:** nunca se envía a otros jugadores. Por PeerJS solo viajan el nombre y el ID de usuario.
- **Nombres escapados** al mostrarse (el juego ya usa `esc()`; mantenerlo).
- Los nombres de usuario por PeerJS son **declarativos**: el anfitrión puede ver un ID de usuario, pero no obtiene datos privados de nadie.

## 12. Operación y despliegue

### 12.1 Supabase producción

- Proyecto plan **Free** en **São Paulo**, en la organización existente del dueño.
- Migraciones aplicadas desde el repo, nunca a mano.
- **Configuración de Auth igual a `supabase/config.toml`:** contraseña mínima de 6 caracteres, confirmación de correo desactivada, registro por email activado, y la URL del sitio y las URLs de redirección con el dominio real. Esto **no** viaja con las migraciones: se ajusta en el panel (Authentication) o con `supabase config push`, y hay que revisarlo después de cada cambio en `config.toml`.
- **Estado al 2026-12-08 (creado con el conector de Supabase):**
  - Proyecto `lola`, ref `xolzoylnfnwqhorwmgnt`, región `sa-east-1`, URL `https://xolzoylnfnwqhorwmgnt.supabase.co`. La clave pública (`sb_publishable_...`) se obtiene en el panel (Project Settings, API Keys); va en variables de entorno de Cloudflare y en `.env.local`, nunca en el repo.
  - Migraciones aplicadas: `perfiles_y_heroes` y `catalogo_heroes`, con el mismo SQL que los archivos del repo. **Las versiones remotas no coinciden con los nombres de archivo** (remoto `20261208204321` y `20261208204337`; repo `20261208200000` y `20261208202033`), porque el conector asigna la versión al aplicar. Antes del primer `supabase db push` con la CLI, alinear el historial: `supabase migration repair --status reverted 20261208204321 20261208204337` y `supabase migration repair --status applied 20261208200000 20261208202033`.
  - Verificado por HTTP con la clave pública: `nombre_disponible` responde `true`; `heroes` devuelve los 7 iniciales; `perfiles` sin sesión da `42501`; `cambiar_nombre` sin sesión da `42501`.
  - Asesor de seguridad: 3 avisos WARN de funciones `SECURITY DEFINER` ejecutables por `anon` o `authenticated` (`nombre_disponible`, `cambiar_nombre`). Son **intencionales**: son las RPC del contrato (11.5). Asesor de rendimiento: índice `jugador_heroes_heroe_idx` sin uso (normal sin datos; sirve a la FK con `on delete restrict`).
  - Hecho por el dueño en el panel: "Confirm email" desactivado (verificado: `mailer_autoconfirm = true`) y contraseña mínima 6.
  - **Falta:** Authentication → URL Configuration: URL del sitio y redirecciones con el dominio de Cloudflare cuando exista.
- Ojo: `double_confirm_changes = true` (valor de fábrica) sin SMTP deja a los jugadores **sin poder cambiar su email**, porque la confirmación nunca llega. Cambiar el email no está en el alcance de la v1; revisarlo al conectar SMTP.

### 12.2 Cloudflare (Workers con recursos estáticos)

- **Cambio (D23, 2026-12-08):** Cloudflare ofrece ahora el flujo "Workers" en vez de Pages. Se usa un Worker sin código que sirve `dist/` (`wrangler.jsonc`, nombre `lola`, `assets.directory = ./dist`). `_headers` funciona igual (verificado con `wrangler dev`: CSP, HSTS y caché de `/assets/*`; `/_headers` da 404). Wrangler fijado como devDependency 4.172.0. Comandos: build `npm run build`, deploy `npx wrangler deploy`. Las variables `VITE_*` se leen al compilar desde `.env.production` (versionado; solo valores públicos). Un Worker de solo recursos estáticos no acepta variables de ejecución, y no hacen falta. Lo dicho abajo de "Pages" aplica igual salvo eso.

- Conectado al repo de GitHub. Build: `npm run build` (Vite). Salida: `dist`.
- Despliegue por integración con GitHub (decisiones D22 y D24): repo `testtttttteo/lola_123`, rama de producción `main`. Cada push a `main` despliega producción; las demás ramas generan versiones de prueba. Por eso solo se empuja a `main` lo que pasó las pruebas locales.
- Configuración: preset ninguno, build `npm run build`, salida `dist`, raíz del repo. Variables (Production y Preview): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `NODE_VERSION=22`. Las `VITE_*` se incrustan al compilar: cambiarlas exige un nuevo despliegue.
- Variables de entorno: URL y clave pública de Supabase.
- Cabeceras de seguridad con `_headers`: CSP (permitir Supabase y el servidor de señalización de PeerJS por `https` y `wss`), HSTS, `X-Content-Type-Options`, `Referrer-Policy` y `Permissions-Policy`. **Ojo:** el `index.html` actual usa scripts y estilos en línea y fuentes `data:`, así que la CSP inicial necesitará excepciones (ver pendientes).
- En Supabase Auth hay que configurar la URL del sitio y las URLs permitidas con el dominio de Cloudflare.
- Apagar GitHub Pages en `LOLASAVE` (Settings, Pages) para que deje de publicar la versión vieja. `lola_123` es privado y no tiene Pages.
- Límites verificados del plan gratis: 500 builds al mes, archivos de hasta 25 MiB (el `index.html` pesa 2,3 MB), 20.000 archivos por sitio.

### 12.3 Recuperación manual de contraseña

Mientras no haya SMTP: el administrador verifica la identidad del jugador por otro canal, y desde el panel de Supabase (Authentication, Users) le asigna una contraseña temporal que el jugador cambia después.

**Crear cuentas a mano:** el trigger de alta exige un nombre válido en los metadatos, así que "Add user" o "Invite" del panel (que no permiten cargar metadatos) **fallan**. Si el administrador necesita crear una cuenta, usa la API de administración (por ejemplo `supabase.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { nombre } })` con la clave `service_role`, fuera del cliente) incluyendo `user_metadata.nombre`. **Pendiente:** el cambio de contraseña desde el perfil no está en el alcance actual (ver pendientes).

### 12.4 Reactivar Supabase pausado

Supabase Free pausa el proyecto tras 1 semana sin actividad. Procedimiento: entrar al panel de Supabase y reanudar el proyecto. **Pendiente:** documentar los pasos exactos (la página oficial de facturación del plan gratis no estaba disponible al escribir esto).

### 12.5 Backups

- GitHub Action programada (por ejemplo, semanal) que hace `pg_dump` de producción.
- **Restricción importante:** el dump incluye emails y hashes de contraseña. Mientras el repo sea **público**, los artefactos de Actions pueden ser descargados por cualquier usuario con sesión en GitHub. Por eso el backup **debe ir cifrado** (por ejemplo, con `age`) o guardarse fuera de GitHub. Pasar el repo a privado está previsto antes del lanzamiento.
- Probar la restauración al menos una vez en el entorno local.

## 13. Decisiones de testing

**Qué es un buen test aquí:** prueba **comportamiento observable** (lo que ve el jugador o lo que devuelve una función), no detalles internos. Si mañana se reescribe por dentro, el test no debería cambiar.

**Seams propuestos** (los puntos donde se enganchan los tests). **Pendiente: confirmarlos con el dueño antes de implementar.**

1. **Base de datos (SQL):** tests de RLS y de cada RPC contra el Supabase local. Por ejemplo, "un jugador no puede leer el perfil de otro", "`canjear_codigo` no entrega dos veces", "un código de un solo uso se agota", "`registrar_partida` rechaza un segundo reporte" y "no se aplican resultados de quien no confirmó". Herramienta sugerida: pgTAP, que viene con la CLI de Supabase.
2. **Página completa (Playwright):** flujo de registro, login y juego, más los criterios de jugabilidad J1 a J5. El repo ya tiene un antecedente: durante la sesión de grilling se cargó el juego en Chromium sin interfaz para inspeccionarlo.

El módulo backend se prueba **a través** de estos dos seams, no con mocks de Supabase. Si hiciera falta un tercer seam (tests unitarios del módulo con Vitest), se agrega solo con una razón concreta.

**Antecedentes en el repo:** ninguno. Hoy el repo no tiene tests.

**Línea base:** antes de tocar el juego hay que medir J2 (cuadros por segundo) y J3 (carga) en la versión actual. Sin línea base no se puede comprobar que no empeoró.

---

# Parte III: Plan, pendientes y traspaso

## 14. Plan de tareas

Orden sugerido. Cada tarea debe dejar el juego funcionando. Estado al 2026-12-08: **ninguna empezada.**

| # | Tarea | Depende de | Estado |
|---|---|---|---|
| T0 | Armar Playwright y medir la **línea base** de J2 y J3 en la versión actual | (nada) | Hecho (3a9f841) |
| T1 | Introducir **Vite**: `package.json`, PeerJS y supabase-js por npm con versión fijada, build que produce un juego idéntico. Pruebas de humo J5 en verde. | T0 | Hecho (36a8005) |
| T2 | **Supabase local:** inicializar la CLI, configurar Auth (sin confirmación de correo, contraseña de 8 o más) y comprobar que levanta en Docker | (nada) | Hecho (db220aa) |
| T3 | Migraciones: **catálogo, perfiles, trigger de alta con héroes iniciales, RLS** + tests SQL | T2 | Hecho; faltan tests SQL (issue #16) |
| T4 | **Seed del catálogo:** 51 héroes, skins y códigos `M0NKE` y `MAREA`, con un script que extraiga el catálogo del código para evitar errores de tipeo | T3 | Parcial: héroes hechos; skins y códigos en issue #12 |
| T5 | **Módulo backend:** cliente de Supabase, registro, login, sesión, cerrar sesión, cargar progreso y cambiar nombre | T1, T3 | Hecho (login en producción) |
| T6 | **Pantallas:** login, registro, perfil y "servidor no disponible". Traducciones. | T5 | Hecho; botón de salir poco visible (issue #11) |
| T7 | **Héroes bloqueados:** `hello` ampliado, selector con bloqueados, héroe prestado, validación en el anfitrión, regla de baneos y elección automática | T5 | Pendiente (issue #13) |
| T8 | **Skins y códigos:** equipar por héroe, `canjear_codigo` con límite de intentos, quitar `CODIGOS_SKIN` del cliente | T5 | Pendiente (issue #12) |
| T9 | **Partidas y estadísticas:** `abrir_partida`, `confirmar_participacion`, `registrar_partida`, acumulación del daño por partida, envío en segundo plano y vista de estadísticas | T7 | Pendiente (issue #14) |
| T10 | **Generador de códigos** de administrador | T8 | Pendiente (issue #15) |
| T11 | **Verificación:** J1 a J5 contra la línea base y prueba manual con amigos | T6 a T9 | Pendiente (issue #16) |
| T12 | **Producción:** crear el proyecto en São Paulo, aplicar migraciones y el seed, y montar el backup cifrado | T11 | Parcial: proyecto y migraciones hechos; backup en issues #7 y #19 |
| T13 | **Despliegue en Cloudflare Pages** con cabeceras de seguridad (otra sesión). Requiere autorizar el conector de Cloudflare. | T12 | Hecho: Worker de recursos estáticos en https://lola.sebavadell.workers.dev |

Sugerencia de flujo: usar las skills de Matt Pocock disponibles en la rama (`tdd` para T3, T8 y T9; `code-review` antes de fusionar).

## 15. Pendientes por refinar

Decisiones **no cerradas**. Resolverlas con el dueño antes de la tarea indicada.

| # | Pendiente | Necesario para |
|---|---|---|
| P1 | **Confirmar los seams de testing** (sección 13). | T0 y T3 |
| P2 | **Fuente de verdad del catálogo.** Los héroes existen en el código del juego y en la tabla `heroes`. ¿Qué pasa si se agrega un héroe al código y no a la base (o al revés)? Propuesta: el script del seed se corre en cada versión, y un héroe que no está en la base se trata como bloqueado. | T4 |
| P3 | **Límites de cordura del daño:** valores concretos, por ejemplo un daño máximo por segundo de partida según los héroes más fuertes. Requiere datos del juego. | T9 |
| P4 | **Límite de intentos de canje:** ¿10 fallos por hora por cuenta? | T8 |
| P5 | **Plazo de una partida abierta:** cuándo vence una partida sin reporte (por ejemplo, 3 horas) y si se limpia. | T9 |
| P6 | **Cambio de contraseña desde el perfil** (por ejemplo, después de una contraseña temporal del administrador). No se decidió si entra en la v1. | T6 |
| P7 | **Diseño visual** de login, registro y perfil, coherente con el estilo pixel art. Sugerido: usar la skill de diseño UI y revisar en celular y PC. | T6 |
| P8 | **CSP exacta** para Cloudflare, dado que el juego usa scripts en línea. | T13 |
| P9 | **Dónde se guarda el backup** y cómo se cifra. | T12 |
| P10 | **Pasos exactos para reactivar** un proyecto pausado. | T12 |
| P11 | **Nombre de las claves de Supabase:** Supabase está migrando de "anon key" a "publishable key". Verificar en la documentación al implementar. | T5 |
| P12 | **Protección de contraseñas filtradas** de Supabase: verificar si está disponible en el plan gratis. | T2 |
| P13 | **Reset de estadísticas** de un tramposo: ¿una función de administrador o SQL a mano? | T9 |
| P14 | ~~Si se apaga GitHub Pages.~~ Resuelto por D24: el repo oficial es `lola_123`; apagar Pages en `LOLASAVE`. | T13 |
| P15 | **Login con proveedores externos (OAuth):** el trigger de alta rechaza cuentas sin `nombre` en los metadatos, y Google o Discord no lo envían. Antes de activar OAuth hay que definir un nombre provisorio (por ejemplo generado) y cómo el jugador elige el suyo después. | Antes de activar OAuth |

## 16. Fuera de alcance

- **Tienda, monedas y compras** (estilo Brawl Stars). El diseño de premios por código sirve de base: la tienda entregaría premios de la misma forma.
- **Tutorial** con héroe de regalo (eliges 1 de 3) y **una moneda cada 3 partidas**.
- **Lista de salas abiertas** y matchmaking. Se mantiene la sala por código.
- **Servidor autoritativo** para las partidas (Cloudflare Durable Objects u otro).
- **Dividir el `index.html`** en módulos.
- **Despliegue** en Cloudflare (otra sesión, T13).
- Todo lo listado en [`lanzamiento-publico.md`](./lanzamiento-publico.md).
- Estadísticas separadas de partidas contra bots o PvE.
- Login con Google, Discord u otros proveedores.
- Sincronizar idioma y sonido entre dispositivos.

## 17. Registro de decisiones

Fecha de todas: 2026-12-08.

| # | Decisión | Alternativas descartadas | Por qué |
|---|---|---|---|
| D1 | PeerJS para la partida; Supabase para todo lo demás | Realtime como transporte; servidor autoritativo | No arriesgar la jugabilidad; Supabase no puede correr un bucle de juego. |
| D2 | Beta privada (menos de 50), con bases de producción | Comunidad semiabierta; público abierto | Lanzar rápido sin rehacer después. |
| D3 | Supabase Free permanente | Pro desde el inicio; Free y luego Pro | Decisión de costo del dueño. Riesgos en la sección 9. |
| D4 | Email y contraseña | Solo Google; Google y Discord; anónimo y luego Google | Decisión del dueño. |
| D5 | Sin verificación de correo; recuperación manual por ahora y SMTP después | SMTP desde el inicio | Usar solo herramientas de Supabase por ahora. |
| D6 | Login obligatorio para todo | Modo invitado; obligatorio salvo si Supabase falla | Decisión del dueño, con riesgo aceptado (sección 9). |
| D7 | Estadísticas por héroe (jugadas, ganadas, daño) en columnas de Postgres | JSONB; base NoSQL externa | Son contadores simples y SQL los consulta mejor. Sin servicio extra. |
| D8 | 7 héroes iniciales; el resto con códigos | Set grande; casi todo libre | Progresión real, preparada para la tienda futura. |
| D9 | Héroe prestado si no queda ninguno propio libre | Permitir repetir héroe; bloquear el inicio | No cambia las reglas actuales y nadie queda trabado. |
| D10 | Baneos solo si todos tienen 15 o más héroes | (propuesta del dueño) | Evitar que los baneos dejen a alguien sin opciones. |
| D11 | El anfitrión informa los resultados, con resguardos | Cada jugador lo suyo; cruzar reportes; servidor autoritativo | Transición hasta tener servidor. Mismo punto de entrada (`registrar_partida`). |
| D12 | Solo cuentan partidas 100% humanas, juzgadas al iniciar | 2 o más humanos; todo menos entrenamiento; grupos separados | Estadísticas que reflejan habilidad real. |
| D13 | Quien abandona suma una derrota; la partida sigue contando | No suma nada; se anula para todos | Desincentiva el abandono y protege a los que se quedan. |
| D14 | Códigos flexibles (recurrentes y de un solo uso, packs, vencimiento) con generador de lotes | Solo promocionales simples | Cubre promos, regalos y la futura tienda sin migrar. |
| D15 | Nombre único, solo letras y números | Libre; único y fijo | Identidad clara y privacidad (nunca el email). |
| D16 | Vite con módulos nuevos; dividir el juego después | Sin build; dividir todo ahora | Base escalable sin arriesgar la jugabilidad. Un cambio grande a la vez. |
| D17 | Región São Paulo | Virginia; Frankfurt | Jugadores en Sudamérica. Irreversible. |
| D18 | Supabase local en Docker + un proyecto en la nube | Dos proyectos en la nube; uno solo | Desarrollo gratis y reseteable, con tests de seguridad. |
| D19 | Criterios de jugabilidad J1 a J5 | (propuesta aceptada) | Que "no empeorar" sea verificable. |
| D20 | Un documento en la rama `claude/backend-supabase` | Dos documentos; rama actual | Una sola fuente de verdad y ramas con propósito claro. |
| D21 | Contraseña mínima de 6 caracteres (antes 8), en producción, local y cliente | 8 caracteres (recomendado por NIST SP 800-63B) | Elección del dueño por ahora. Riesgo: más fácil adivinar contraseñas, con recuperación manual. Revisar antes del lanzamiento público. |
| D24 | Repo oficial `testtttttteo/lola_123` (privado) con `main` = trabajo de backend | Seguir en `LOLASAVE` | Repo privado, `main` ya tiene el build y Cloudflare publica `main` sin ramas temporales. |
| D23 | Workers con recursos estáticos en lugar de Pages | Pages | Es el flujo que ofrece hoy el panel de Cloudflare; mismas cabeceras y build. |
| D22 | Cloudflare Pages conectado a GitHub (despliegue automático por push) | Subida directa con wrangler y token de API | Sin claves en la sesión, URL de prueba por rama, despliegues reproducibles desde el repo. |

## 18. Mapa del código actual (para quien implemente)

Las referencias de línea son de la versión V17.5 del `index.html` y pueden moverse.

| Qué | Dónde (aprox.) |
|---|---|
| Catálogo de héroes (`HEROES`, 51 activos en 3 casas) | línea 1551 y siguientes (`Object.assign(HEROES, …)`) |
| Ajustes de balance en capas | líneas 3004 a 3060 |
| Skins (`SKINS`), códigos en el cliente (`CODIGOS_SKIN`) y desbloqueos en memoria (`skinsLibres`) | líneas 2133 a 2140 |
| Configuración del draft (`DRAFT_BAN`) | línea 1445 |
| Clase `Game` (simulación) | línea 11646 |
| Draft: `heroesLibres()`, `ban()` y `pick()` | líneas 11771 a 11815 |
| Fin de ronda: `endRound()`, con daño y kills por ronda (`dmgRound`, `killsRound`) | línea 19116 |
| Fases: `lobby`, `draft`, `mejoras`, `countdown`, `combat`, `results` y `gameover` | varias |
| Red: `HostSession` (acepta conexiones, `hello`) y `ClientSession` (envía `hello` con el nombre) | líneas 20046 y 20133 |
| Nombre del jugador en `localStorage` (`lola-nombre`) | línea 29620 |
| Pantalla de Redimir código | línea 31296 |
| Traducciones (español e inglés) | línea 31385 y siguientes |

## 19. Referencias verificadas (2026-12-08)

- Precios y límites de Supabase: https://supabase.com/pricing
- Límites de Realtime: https://supabase.com/docs/guides/realtime/limits
- Benchmarks de Realtime: https://supabase.com/docs/guides/realtime/benchmarks
- Regiones de Supabase: https://supabase.com/docs/guides/platform/regions
- SMTP de Auth (el correo de fábrica no sirve para producción): https://supabase.com/docs/guides/auth/auth-smtp
- Límites de Auth: https://supabase.com/docs/guides/auth/rate-limits
- CAPTCHA en Auth: https://supabase.com/docs/guides/auth/auth-captcha
- Límites de Cloudflare Pages: https://developers.cloudflare.com/pages/platform/limits/
- Plugins y marketplaces de Claude Code: https://code.claude.com/docs/en/plugins/marketplace-reference.md

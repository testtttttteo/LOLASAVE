# Requisitos para el lanzamiento público

Estado: pendiente. Fecha: 2026-12-08.

La v1 del backend (login, progreso, héroes, skins, códigos y estadísticas) se construye
como **beta privada para un grupo de amigos** (menos de 50 personas). Varias decisiones
de la v1 son aceptables a esa escala, pero **no** para abrir el juego al público.

Esta lista registra lo que hay que resolver **antes** del lanzamiento público. El diseño
de la v1 debe permitir cada cambio sin rehacer lo construido.

| # | Decisión de la v1 | Problema en público | Qué hacer antes de lanzar | La v1 lo permite porque |
|---|---|---|---|---|
| 1 | Supabase plan Free permanente | Se pausa tras 1 semana sin uso y no tiene backups automáticos. Un juego público no puede apagarse ni perder cuentas. | Pasar a Supabase Pro (desde USD 25 al mes) y probar la restauración de un backup. | Cambiar de plan no requiere cambiar código. |
| 2 | Correo sin verificar al registrarse | Cualquiera crea cuentas con correos ajenos o falsos. | Activar la verificación de correo. | Es una opción de configuración de Supabase Auth. |
| 3 | Recuperación de contraseña manual (el administrador la resetea desde el panel) | No escala con miles de usuarios. | Conectar un SMTP propio (Resend, Brevo u otro) y activar el botón "Olvidé mi contraseña". | El botón queda diseñado y desactivado en la v1. |
| 4 | El anfitrión informa las estadísticas de todos | Con público, la trampa afecta rankings y, a futuro, la tienda. | Pasar las partidas a un servidor autoritativo (Cloudflare Durable Objects u otro) que llame a la misma función de registro. | Todo resultado entra por una sola función del servidor (`registrar_partida`). |
| 5 | Sin CAPTCHA | Bots creando cuentas en masa. | Activar Cloudflare Turnstile en registro e inicio de sesión. | Supabase Auth lo soporta con configuración y un token en el formulario. |
| 6 | Sin moderación de nombres | Nombres ofensivos visibles para todos. | Lista de palabras prohibidas y un mecanismo para reportar y renombrar. | El nombre se valida en una sola función del servidor. |
| 7 | Sin términos de servicio ni política de privacidad | Guardar emails de personas de distintos países implica obligaciones legales (por ejemplo, el RGPD). | Redactar ambos documentos, pedir su aceptación al registrarse y permitir borrar la cuenta. | Se agrega como un paso del registro. |
| 8 | Todo el juego en un `index.html` de 31.000 líneas | Difícil de mantener en equipo y propenso a regresiones. | Fase propia para dividirlo en módulos, con tests, sin mezclarla con otros cambios. | La v1 ya introduce Vite y módulos para el código nuevo. |
| 9 | Si el anfitrión se desconecta, la partida no se registra | Pérdida de estadísticas en partidas reales. | Se resuelve con el punto 4. | Igual que el punto 4. |
| 10 | El anfitrión confía en la lista de héroes que declara cada jugador | Un jugador puede usar héroes que no tiene. | Validar la propiedad en el servidor autoritativo (punto 4). | La propiedad ya vive en Supabase. |

Otros puntos a definir antes del lanzamiento:

- Dispositivos y navegadores soportados, y criterios de accesibilidad.
- Límites de uso (rate limits) en todas las funciones públicas.
- Monitoreo y alertas (errores del cliente, salud de Supabase).
- Repositorio privado (hoy es público).

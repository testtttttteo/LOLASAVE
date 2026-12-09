// Traducción de errores de Supabase a un conjunto chico de códigos estables.
// La interfaz solo conoce estos códigos y nunca muestra el texto crudo del servidor.
//
//   credenciales            email o contraseña incorrectos
//   nombre_invalido         el nombre no cumple 3 a 14 letras A-Z o números
//   nombre_tomado           otro jugador ya usa ese nombre
//   clave_debil             contraseña de menos de 6 caracteres
//   email_invalido          el email no tiene un formato válido
//   email_en_uso            ya existe una cuenta con ese email
//   demasiados_intentos     el servidor limitó las peticiones (HTTP 429)
//   sin_sesion              la acción necesita sesión y no hay (o venció)
//   perfil_inexistente      la cuenta no tiene perfil (cuenta borrada o base reseteada)
//   servidor_no_disponible  sin red, tiempo agotado, proyecto pausado o caído
//   sin_config              faltan las variables de entorno de Supabase
//   desconocido             cualquier otro caso (incluye un 500 sin mensaje reconocible)

export const CODIGOS = [
  'credenciales', 'nombre_invalido', 'nombre_tomado', 'clave_debil', 'email_invalido', 'email_en_uso',
  'demasiados_intentos', 'sin_sesion', 'perfil_inexistente', 'servidor_no_disponible', 'sin_config', 'desconocido',
];

// Mensajes que lanzan las funciones de la base (SQLSTATE P0001, campo `message`).
const MENSAJES_BASE = new Set(['nombre_invalido', 'nombre_tomado', 'sin_sesion', 'perfil_inexistente']);

// Códigos de error de Supabase Auth (campo `code`) que tienen traducción propia.
const CODIGOS_AUTH = {
  invalid_credentials: 'credenciales',
  weak_password: 'clave_debil',
  email_address_invalid: 'email_invalido',
  user_already_exists: 'email_en_uso',
  email_exists: 'email_en_uso',
  over_request_rate_limit: 'demasiados_intentos',
  over_email_send_rate_limit: 'demasiados_intentos',
  session_not_found: 'sin_sesion',
  refresh_token_not_found: 'sin_sesion',
  refresh_token_already_used: 'sin_sesion',
  bad_jwt: 'sin_sesion',
  no_authorization: 'sin_sesion',
};

// Códigos de PostgREST sin sesión: 42501 (anon no tiene EXECUTE en las RPC de cuenta)
// y PGRST301/PGRST303 (JWT vencido o inválido).
const CODIGOS_POSTGREST = { '42501': 'sin_sesion', PGRST301: 'sin_sesion', PGRST303: 'sin_sesion' };

// Estados HTTP que indican un servidor caído, pausado o detrás de un proxy que falla.
// 540 es el que usa Supabase para un proyecto pausado; 520 a 530 son de Cloudflare.
function esCaida(estado) {
  return estado === 0 || estado === 502 || estado === 503 || estado === 504 || (estado >= 520 && estado <= 530) || estado === 540;
}

// Error con código estable que lanzan las funciones de cuenta.js.
export class ErrorCuenta extends Error {
  constructor(codigo, causa) {
    super(codigo);
    this.name = 'ErrorCuenta';
    this.codigo = codigo;
    if (causa !== undefined) this.causa = causa;
  }
}

// Recibe el `error` de supabase-js (Auth o PostgREST) y, si se conoce, el estado HTTP.
export function codigoDeError(error, estado) {
  if (!error) return 'desconocido';
  if (error instanceof ErrorCuenta) return error.codigo;
  const nombre = error.name || '';
  const st = typeof error.status === 'number' ? error.status : (typeof estado === 'number' ? estado : undefined);
  const mensaje = typeof error.message === 'string' ? error.message : '';
  const codigo = typeof error.code === 'string' ? error.code : '';

  // Errores de la base: mismo contrato por RPC (HTTP 400) y por el alta (HTTP 500).
  if (MENSAJES_BASE.has(mensaje)) return mensaje;

  if (codigo && CODIGOS_AUTH[codigo]) return CODIGOS_AUTH[codigo];
  if (codigo && CODIGOS_POSTGREST[codigo]) return CODIGOS_POSTGREST[codigo];
  if (codigo === 'validation_failed' && /email/i.test(mensaje)) return 'email_invalido';
  if (nombre === 'AuthWeakPasswordError') return 'clave_debil';
  if (nombre === 'AuthSessionMissingError') return 'sin_sesion';
  if (st === 429) return 'demasiados_intentos';
  if (st === 401) return 'sin_sesion';

  // Sin respuesta del servidor: fetch rechazado, abortado por tiempo o estado de caída.
  if (nombre === 'AbortError' || nombre === 'TimeoutError') return 'servidor_no_disponible';
  if (nombre === 'AuthRetryableFetchError' && (st === undefined || esCaida(st))) return 'servidor_no_disponible';
  if (st !== undefined && esCaida(st)) return 'servidor_no_disponible';
  // PostgREST devuelve el fallo de red como un error con code '' y un mensaje "TypeError: ...".
  if (!codigo && /^(TypeError|AbortError)\b|Failed to fetch|NetworkError|fetch failed|Load failed|aborted/i.test(mensaje)) return 'servidor_no_disponible';

  // Un 500 sin mensaje reconocible (por ejemplo "Database error saving new user").
  return 'desconocido';
}

export function aErrorCuenta(error, estado) {
  if (error instanceof ErrorCuenta) return error;
  return new ErrorCuenta(codigoDeError(error, estado), error);
}

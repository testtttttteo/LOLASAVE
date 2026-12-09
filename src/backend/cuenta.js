// API de cuenta de LOLA: registro, login, sesión, perfil (PRD 7, historias 1 a 10; 11.4).
// Es la única puerta del juego hacia Supabase Auth y las tablas de cuenta.
//
// Todas las funciones asíncronas lanzan ErrorCuenta con un `codigo` estable (ver
// errores.js) en lugar de los errores crudos de supabase-js.
//
// Regla: el nombre del jugador se lee SIEMPRE de perfiles.nombre. Nunca de
// user_metadata ni del JWT, porque el propio jugador puede editar sus metadatos.
import { supabase, configurado, servidorDisponible } from './cliente.js';
import { ErrorCuenta, aErrorCuenta } from './errores.js';

export { configurado, servidorDisponible };
export { ErrorCuenta, codigoDeError } from './errores.js';

// Mismas reglas que la base (perfiles_nombre_formato y la configuración de Auth).
export const NOMBRE_RE = /^[A-Za-z0-9]{3,14}$/;
export const CLAVE_MIN = 6;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const limpiar = (v) => String(v ?? '').trim();

function exigirConfig() {
  if (!configurado) throw new ErrorCuenta('sin_config');
}

// true si el nombre tiene formato válido y nadie más lo usa (sin distinguir mayúsculas).
// Con sesión iniciada, el nombre propio cuenta como disponible.
export async function nombreDisponible(nombre) {
  exigirConfig();
  const n = limpiar(nombre);
  if (!NOMBRE_RE.test(n)) return false;
  const { data, error, status } = await supabase.rpc('nombre_disponible', { nombre: n });
  if (error) throw aErrorCuenta(error, status);
  return data === true;
}

// Crea la cuenta y deja la sesión iniciada. Devuelve la cuenta cargada.
// La contraseña no se recorta: se usa tal cual se escribió, igual que en el login.
export async function registrar(email, password, nombre) {
  exigirConfig();
  const e = limpiar(email);
  const n = limpiar(nombre);
  const p = String(password ?? '');
  if (!EMAIL_RE.test(e)) throw new ErrorCuenta('email_invalido');
  if (p.length < CLAVE_MIN) throw new ErrorCuenta('clave_debil');
  if (!NOMBRE_RE.test(n)) throw new ErrorCuenta('nombre_invalido');
  if (!(await nombreDisponible(n))) throw new ErrorCuenta('nombre_tomado');

  const { data, error } = await supabase.auth.signUp({ email: e, password: p, options: { data: { nombre: n } } });
  if (error) {
    let err = aErrorCuenta(error);
    // supabase-js envía la cabecera de versión de API y, con ella, Auth oculta el
    // mensaje del trigger ("Database error saving new user", HTTP 500). Como el
    // formato ya se validó, la causa probable es que otro jugador tomó el nombre
    // entre la consulta y el registro: se vuelve a preguntar para confirmarlo.
    if (err.codigo === 'desconocido' && error.status === 500) {
      try { if (!(await nombreDisponible(n))) err = new ErrorCuenta('nombre_tomado', error); } catch (x) { /* queda desconocido */ }
    }
    throw err;
  }
  // Sin sesión significa que Auth exige confirmar el correo, y LOLA no lo usa (PRD D5).
  if (!data || !data.session) throw new ErrorCuenta('desconocido');
  return cargarCuenta();
}

// Inicia sesión y devuelve la cuenta cargada.
export async function iniciarSesion(email, password) {
  exigirConfig();
  const e = limpiar(email);
  const p = String(password ?? '');
  if (!EMAIL_RE.test(e)) throw new ErrorCuenta('email_invalido');
  if (!p) throw new ErrorCuenta('credenciales');
  const { error } = await supabase.auth.signInWithPassword({ email: e, password: p });
  if (error) throw aErrorCuenta(error);
  return cargarCuenta();
}

// Cierra la sesión de este dispositivo. Si el servidor no responde, la sesión
// local se borra igual: en un dispositivo compartido lo importante es que no
// quede abierta (el token de renovación vence solo en el servidor).
// Limitación: en ese caso el borrado es manual (localStorage) y no pasa por
// supabase-js, así que otras pestañas abiertas del juego no reciben SIGNED_OUT y
// siguen con su sesión hasta recargar (al recargar ya no la encuentran).
export async function cerrarSesion() {
  if (!configurado) return;
  let fallo = null;
  try {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    fallo = error || null;
  } catch (x) {
    fallo = x;
  }
  if (fallo) {
    const clave = supabase.auth.storageKey;
    try {
      for (const k of [clave, clave + '-user', clave + '-code-verifier']) localStorage.removeItem(k);
    } catch (x) { /* sin almacenamiento */ }
  }
}

// Sesión guardada en este dispositivo, o null. Si el token venció, supabase-js
// lo renueva aquí (una petición); si el servidor no responde, lanza servidor_no_disponible.
export async function sesionActual() {
  if (!configurado) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw aErrorCuenta(error);
  return data.session || null;
}

// Avisa de cada cambio de sesión: fn(evento, sesion). Devuelve la función para dejar de escuchar.
// Importante: dentro de fn no se debe esperar otra llamada a Supabase (supabase-js
// la bloquea hasta que fn termina); hay que diferirla, por ejemplo con setTimeout.
export function alCambiarSesion(fn) {
  if (!configurado) return () => {};
  const { data } = supabase.auth.onAuthStateChange((evento, sesion) => fn(evento, sesion));
  return () => data.subscription.unsubscribe();
}

// Carga la cuenta con sesión con una sola ida y vuelta: RPC mi_cuenta().
// Devuelve { id, nombre, rol, creadoEn, ultimoIngreso, heroes: [ids], skins: [{heroe, skin}],
// equipadas: {heroe: skin}, preferencias: {idioma, sonido}, email }.
// idioma y sonido son null si el jugador nunca guardó preferencias. El nombre y el rol salen
// de perfiles (única fuente de verdad, nunca de user_metadata). El email sale de la sesión y
// es solo para mostrárselo a su dueño: no se publica en el puente del juego ni viaja a otros jugadores.
export async function cargarCuenta() {
  exigirConfig();
  const sesion = await sesionActual();
  if (!sesion) throw new ErrorCuenta('sin_sesion');
  const { data, error, status } = await supabase.rpc('mi_cuenta');
  if (error) throw aErrorCuenta(error, status);
  if (!data || !data.id) throw new ErrorCuenta('perfil_inexistente');
  return {
    id: data.id,
    nombre: data.nombre,
    rol: data.rol === 'admin' ? 'admin' : 'player',
    creadoEn: data.creado_en || null,
    ultimoIngreso: data.ultimo_ingreso || null,
    heroes: [...(data.heroes || [])].sort(),
    skins: (data.skins || []).map((s) => ({ heroe: s.heroe, skin: s.skin })),
    equipadas: { ...(data.equipadas || {}) },
    preferencias: {
      idioma: data.idioma === 'es' || data.idioma === 'en' ? data.idioma : null,
      sonido: typeof data.sonido === 'boolean' ? data.sonido : null,
    },
    email: emailDeSesion(sesion),
  };
}

// Guarda idioma y/o sonido del jugador (RPC guardar_preferencias). Un valor undefined o null
// no cambia ese campo en el servidor. No se llama durante el combate (J1): quien la use
// debe hacerlo con el menú a la vista.
export async function guardarPreferencias({ idioma = null, sonido = null } = {}) {
  exigirConfig();
  if (idioma !== null && idioma !== 'es' && idioma !== 'en') throw new ErrorCuenta('desconocido');
  if (idioma === null && sonido === null) return;
  const { error, status } = await supabase.rpc('guardar_preferencias', { idioma, sonido: sonido === null ? null : !!sonido });
  if (error) throw aErrorCuenta(error, status);
}

// Cambia el nombre del jugador con sesión. Devuelve el nombre nuevo.
export async function cambiarNombre(nombre) {
  exigirConfig();
  const n = limpiar(nombre);
  if (!NOMBRE_RE.test(n)) throw new ErrorCuenta('nombre_invalido');
  const { data, error, status } = await supabase.rpc('cambiar_nombre', { nombre: n });
  if (error) throw aErrorCuenta(error, status);
  return typeof data === 'string' ? data : n;
}

// Email de la sesión, solo para mostrárselo a su dueño (nunca se envía a otros jugadores).
export function emailDeSesion(sesion) {
  return (sesion && sesion.user && sesion.user.email) || '';
}

// Renovación del token en segundo plano. Se pausa durante las partidas para que
// no haya ninguna petición a Supabase en combate (PRD criterio J1) y se reanuda
// en el menú. Reanudar renueva enseguida si el token está por vencer.
// Ojo: start/stopAutoRefresh() quitan el control de visibilidad propio de
// supabase-js; quien los llama (src/cuenta/index.js) debe pausar también con la
// pestaña oculta (escucha visibilitychange).
export function pausarRenovacion() {
  if (configurado) supabase.auth.stopAutoRefresh().catch(() => {});
}
export function reanudarRenovacion() {
  if (configurado) supabase.auth.startAutoRefresh().catch(() => {});
}

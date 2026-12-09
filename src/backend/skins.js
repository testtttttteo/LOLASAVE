// API de skins y códigos de LOLA (spec 5.3, issue #12). Solo se llama desde el menú,
// la colección y la selección de héroe: nunca durante el combate (J1).
//
// Las funciones lanzan ErrorCuenta con un `codigo` estable. Los fallos esperados
// de canjear_codigo NO se lanzan: llegan como { ok:false, error } (ver canjearCodigo).
import { supabase, configurado } from './cliente.js';
import { ErrorCuenta, aErrorCuenta } from './errores.js';

// Fallos esperados de canjear_codigo (vienen en el JSON, no como error HTTP).
export const ERRORES_CANJE = ['codigo_invalido', 'codigo_vencido', 'codigo_agotado', 'codigo_ya_canjeado'];
// Mensajes que lanza equipar_skin (SQLSTATE P0001, campo `message`).
const MENSAJES_SKIN = new Set(['skin_inexistente', 'skin_bloqueada']);

function exigirConfig() {
  if (!configurado) throw new ErrorCuenta('sin_config');
}
function aError(error, estado) {
  if (error && MENSAJES_SKIN.has(error.message)) return new ErrorCuenta(error.message, error);
  return aErrorCuenta(error, estado);
}

// Canjea un código. Devuelve { ok:true, premios:[{tipo:'skin',heroe,skin}|{tipo:'heroe',heroe}] }
// o { ok:false, error } con error en ERRORES_CANJE. Cualquier otro problema (sin sesión,
// servidor caído...) lanza ErrorCuenta.
export async function canjearCodigo(codigo) {
  exigirConfig();
  const c = String(codigo ?? '').trim();
  if (!c) return { ok: false, error: 'codigo_invalido' };
  const { data, error, status } = await supabase.rpc('canjear_codigo', { codigo: c });
  if (error) throw aError(error, status);
  if (data && data.ok === true) return { ok: true, premios: Array.isArray(data.premios) ? data.premios : [] };
  if (data && ERRORES_CANJE.includes(data.error)) return { ok: false, error: data.error };
  throw new ErrorCuenta('desconocido', data);
}

// Equipa una skin ('base' la quita). Lanza ErrorCuenta (skin_inexistente, skin_bloqueada, sin_sesion...).
export async function equiparSkin(heroe, skin) {
  exigirConfig();
  const { error, status } = await supabase.rpc('equipar_skin', { heroe: String(heroe), skin: String(skin) });
  if (error) throw aError(error, status);
}

// RESPALDO (se puede quitar cuando mi_cuenta() ya entregue skins/equipadas en LolaCuenta.cuenta):
// lee las skins y las equipadas del jugador directo de las tablas (RLS: cada jugador lee las suyas).
// Devuelve { skins:[{heroe, skin}], equipadas:{heroe: skin} }.
export async function cargarSkinsDirecto() {
  exigirConfig();
  const [s, e] = await Promise.all([
    supabase.from('jugador_skins').select('heroe_id, skin_id'),
    supabase.from('skins_equipadas').select('heroe_id, skin_id'),
  ]);
  if (s.error) throw aError(s.error, s.status);
  if (e.error) throw aError(e.error, e.status);
  const equipadas = {};
  for (const f of e.data || []) equipadas[f.heroe_id] = f.skin_id;
  return { skins: (s.data || []).map((f) => ({ heroe: f.heroe_id, skin: f.skin_id })), equipadas };
}

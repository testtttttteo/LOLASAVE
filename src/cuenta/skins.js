// Puente de skins y códigos para el juego clásico (window.LolaSkins), issue #12.
//
// Guarda en memoria las skins del jugador y las equipadas. Se siembra con cada
// evento 'lola:cuenta' y se actualiza al canjear o equipar, sin recargar.
//
//   LolaSkins.lista                true cuando ya se conocen las skins de la cuenta
//   LolaSkins.tiene(heroe, skin)   true si la skin es del jugador
//   LolaSkins.equipada(heroe)      skin equipada, o undefined
//   LolaSkins.equipadas()          copia { heroe: skin }
//   LolaSkins.canjear(codigo)      Promise<{ ok, error?, premios? }>; nunca rechaza (error = código estable)
//   LolaSkins.equipar(heroe, skin) sin esperar; si falla, evento 'lola:skins-error'
//   LolaSkins.texto(clave)         textos es/en del diálogo de canje (idioma de localStorage 'lola-idioma')
//   Evento 'lola:skins' en window (detail: { motivo }) en cada cambio.
//
// RESPALDO: si LolaCuenta.cuenta no trae `skins` (cuenta.js sin mi_cuenta), este módulo
// las lee de las tablas jugador_skins y skins_equipadas con cargarSkinsDirecto(). Cuando
// cuenta.js entregue skins/equipadas, el respaldo no se usa solo; se puede borrar junto
// con cargarSkinsDirecto().
//
// J1: ninguna llamada ocurre en combate. El respaldo solo corre con el menú a la vista.
import { canjearCodigo, equiparSkin, cargarSkinsDirecto } from '../backend/skins.js';
import { codigoDeError } from '../backend/errores.js';

let cuentaId = null;         // jugador cuyas skins están en memoria
let lista = false;
let cargando = null;         // jugador cuyo respaldo está en curso
const propias = new Set();   // 'heroe:skin'
let equipadas = {};

const idioma = () => { try { return localStorage.getItem('lola-idioma') === 'en' ? 'en' : 'es'; } catch (e) { return 'es'; } };
const ES = {
  codigo_invalido: 'Código inválido',
  codigo_vencido: 'Este código ya venció',
  codigo_agotado: 'Este código ya se agotó',
  codigo_ya_canjeado: 'Ya canjeaste este código',
  sin_sesion: 'Inicia sesión para canjear códigos',
  servidor_no_disponible: 'No hay conexión con el servidor. Inténtalo de nuevo',
  demasiados_intentos: 'Demasiados intentos. Espera un momento',
  desconocido: 'No se pudo canjear el código. Inténtalo de nuevo',
  canjeando: 'Canjeando…',
  desbloqueaste: 'Desbloqueaste: ',
  sin_premios: 'Código canjeado',
  skin_error: 'No se pudo guardar tu skin en la cuenta',
};
const EN = {
  codigo_invalido: 'Invalid code',
  codigo_vencido: 'This code has expired',
  codigo_agotado: 'This code has run out',
  codigo_ya_canjeado: 'You already redeemed this code',
  sin_sesion: 'Log in to redeem codes',
  servidor_no_disponible: 'Cannot reach the server. Try again',
  demasiados_intentos: 'Too many attempts. Wait a moment',
  desconocido: 'Could not redeem the code. Try again',
  canjeando: 'Redeeming…',
  desbloqueaste: 'Unlocked: ',
  sin_premios: 'Code redeemed',
  skin_error: 'Could not save your skin to your account',
};
const texto = (clave) => (idioma() === 'en' ? EN : ES)[clave] || ES[clave] || clave;

const avisar = (motivo) => window.dispatchEvent(new CustomEvent('lola:skins', { detail: { motivo } }));

function sembrar(skins, eq, id) {
  propias.clear();
  for (const f of skins || []) if (f && f.heroe && f.skin) propias.add(f.heroe + ':' + f.skin);
  equipadas = {};
  for (const [h, s] of Object.entries(eq || {})) if (typeof s === 'string' && s) equipadas[h] = s;
  cuentaId = id;
  lista = true;
}
function vaciar() {
  propias.clear(); equipadas = {}; cuentaId = null; lista = false; cargando = null;
}

function alCuenta(detalle) {
  const { estado, cuenta } = detalle || {};
  if (estado !== 'lista' || !cuenta) {
    if (estado !== 'cargando') { const habia = lista; vaciar(); if (habia) avisar('cuenta'); }
    return;
  }
  if (Array.isArray(cuenta.skins)) {   // camino normal: cuenta.js ya trae skins y equipadas
    sembrar(cuenta.skins, cuenta.equipadas, cuenta.id);
    avisar('cuenta');
    return;
  }
  if (cuentaId !== cuenta.id) vaciar();
  if (!lista) respaldo(cuenta.id);
}

async function respaldo(id) {
  if (cargando === id) return;
  const home = document.getElementById('scr-home');
  if (home && home.classList.contains('hidden')) return;   // J1: nunca encima de una partida
  cargando = id;
  try {
    const r = await cargarSkinsDirecto();
    const actual = window.LolaCuenta && window.LolaCuenta.cuenta;
    if (!actual || actual.id !== id) return;
    // No pisar lo que el jugador ya canjeó o equipó mientras se cargaba.
    const previas = [...propias], eqPrev = { ...equipadas };
    sembrar(r.skins, r.equipadas, id);
    for (const k of previas) propias.add(k);
    equipadas = { ...equipadas, ...eqPrev };
    avisar('respaldo');
  } catch (e) {
    console.warn('LolaSkins: no se pudieron leer las skins', codigoDeError(e));
  } finally {
    if (cargando === id) cargando = null;
  }
}

window.LolaSkins = {
  get lista() { return lista; },
  tiene(heroe, skin) { return propias.has(heroe + ':' + skin); },
  equipada(heroe) { return equipadas[heroe]; },
  equipadas() { return { ...equipadas }; },
  texto,
  async canjear(codigo) {
    try {
      const r = await canjearCodigo(codigo);
      if (r.ok) {
        for (const p of r.premios) if (p.tipo === 'skin') propias.add(p.heroe + ':' + p.skin);
        avisar('canje');
      }
      return r;
    } catch (e) {
      return { ok: false, error: codigoDeError(e) };
    }
  },
  equipar(heroe, skin) {
    const antes = equipadas[heroe];
    if (skin && skin !== 'base') equipadas[heroe] = skin; else delete equipadas[heroe];
    const lc = window.LolaCuenta;
    if (!lc || lc.estado !== 'lista') return;   // sin sesión: solo en memoria
    equiparSkin(heroe, skin).catch((e) => {
      if (antes) equipadas[heroe] = antes; else delete equipadas[heroe];
      const codigo = codigoDeError(e);
      console.warn('LolaSkins: no se pudo equipar', codigo);
      window.dispatchEvent(new CustomEvent('lola:skins-error', { detail: { heroe, skin, error: codigo, mensaje: texto('skin_error') } }));
    });
  },
};

window.addEventListener('lola:cuenta', (e) => alCuenta(e.detail));
if (window.LolaCuenta) alCuenta({ estado: window.LolaCuenta.estado, cuenta: window.LolaCuenta.cuenta });

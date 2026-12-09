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
// La fuente única es LolaCuenta.cuenta (mi_cuenta). Las skins se siembran UNA vez por jugador:
// las republicaciones de la misma cuenta (renombrar, guardar preferencias) se ignoran, porque
// la memoria de este módulo (canjes y equipadas) es la más reciente. Cada cambio se devuelve
// a LolaCuenta.actualizarLocal() para que cualquier republicación lleve datos al día.
//
// J1: ninguna llamada ocurre en combate.
import { canjearCodigo, equiparSkin } from '../backend/skins.js';
import { codigoDeError } from '../backend/errores.js';

let cuentaId = null;         // jugador cuyas skins están en memoria
let lista = false;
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
// Una clave desconocida (por ejemplo un error de otro módulo) muestra el mensaje genérico, nunca la clave cruda.
const texto = (clave) => { const T = idioma() === 'en' ? EN : ES; return T[clave] || T.desconocido; };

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
  propias.clear(); equipadas = {}; cuentaId = null; lista = false;
}

function alCuenta(detalle) {
  const { estado, cuenta } = detalle || {};
  if (estado !== 'lista' || !cuenta) {
    if (estado !== 'cargando') { const habia = lista; vaciar(); if (habia) avisar('cuenta'); }
    return;
  }
  if (!Array.isArray(cuenta.skins)) return;
  if (lista && cuentaId === cuenta.id) return;   // misma cuenta ya sembrada: lo que hay en memoria manda
  sembrar(cuenta.skins, cuenta.equipadas, cuenta.id);
  avisar('cuenta');
}

// Informa a la cuenta publicada de un cambio local (canje, premio de héroe, equipar).
const aCuenta = (parche) => { const lc = window.LolaCuenta; if (lc && typeof lc.actualizarLocal === 'function') lc.actualizarLocal(parche); };
const idActual = () => (window.LolaCuenta && window.LolaCuenta.cuenta && window.LolaCuenta.cuenta.id) || null;

window.LolaSkins = {
  get lista() { return lista; },
  tiene(heroe, skin) { return propias.has(heroe + ':' + skin); },
  equipada(heroe) { return equipadas[heroe]; },
  equipadas() { return { ...equipadas }; },
  texto,
  async canjear(codigo) {
    const id = cuentaId;
    try {
      const r = await canjearCodigo(codigo);
      // La cuenta cambió mientras se esperaba: el resultado no es de este jugador, se descarta.
      if (cuentaId !== id || idActual() !== id) return { ok: false, error: 'sin_sesion' };
      if (r.ok) {
        const skins = [], heroes = [];
        for (const p of r.premios) {
          if (p.tipo === 'skin') { propias.add(p.heroe + ':' + p.skin); skins.push({ heroe: p.heroe, skin: p.skin }); }
          else if (p.tipo === 'heroe' && p.heroe) heroes.push(p.heroe);
        }
        aCuenta({ skins, heroes });
        avisar('canje');
      }
      return r;
    } catch (e) {
      return { ok: false, error: codigoDeError(e) };
    }
  },
  equipar(heroe, skin) {
    const id = cuentaId;
    const antes = equipadas[heroe];
    const poner = (v) => { if (v && v !== 'base') equipadas[heroe] = v; else delete equipadas[heroe]; aCuenta({ equipadas: { ...equipadas } }); };
    poner(skin);
    const lc = window.LolaCuenta;
    if (!lc || lc.estado !== 'lista') return;   // sin sesión: solo en memoria
    equiparSkin(heroe, skin).catch((e) => {
      if (cuentaId !== id) return;   // otro jugador: este resultado ya no importa
      poner(antes);
      const codigo = codigoDeError(e);
      console.warn('LolaSkins: no se pudo equipar', codigo);
      window.dispatchEvent(new CustomEvent('lola:skins-error', { detail: { heroe, skin, error: codigo, mensaje: texto('skin_error') } }));
    });
  },
};

window.addEventListener('lola:cuenta', (e) => alCuenta(e.detail));
if (window.LolaCuenta) alCuenta({ estado: window.LolaCuenta.estado, cuenta: window.LolaCuenta.cuenta });

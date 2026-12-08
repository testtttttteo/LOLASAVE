// Pantallas de cuenta de LOLA (tarea T6): login, registro, servidor no disponible y Perfil.
//
// Se carga como módulo después del script clásico del juego y no toca su lógica.
// Lo que hace sobre el juego:
//   * Cubre el menú con #scr-cuenta hasta que hay una sesión con perfil cargado.
//   * Pone el nombre del perfil en #in-name y lo deja de solo lectura (las salas usan ese campo).
//   * Maneja el botón #b-perfil del pie del menú.
//   * Pausa la renovación del token mientras el menú no está visible (sin peticiones en partida, J1).
//
// Puente para el juego (window.LolaCuenta), documentado en el README:
//   LolaCuenta.estado     'cargando' | 'sin_sesion' | 'lista' | 'sin_servidor' | 'sin_config'
//   LolaCuenta.cuenta     { id, nombre, heroes: [ids] } congelado, o null. Nunca incluye el email.
//   LolaCuenta.alCambiar(fn)  fn({ estado, cuenta }) en cada cambio; devuelve la función para dejar de escuchar.
//   Evento 'lola:cuenta' en window con detail { estado, cuenta }.
import './cuenta.css';
import {
  configurado, servidorDisponible, registrar, iniciarSesion, cerrarSesion, sesionActual, alCambiarSesion,
  nombreDisponible, cambiarNombre, cargarCuenta, pausarRenovacion, reanudarRenovacion,
  codigoDeError, NOMBRE_RE, CLAVE_MIN, EMAIL_RE,
} from '../backend/cuenta.js';
import { t, tError } from './textos.js';

const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------ puente con el juego
const oyentes = new Set();
const puente = { estado: 'cargando', cuenta: null };
window.LolaCuenta = {
  get estado() { return puente.estado; },
  get cuenta() { return puente.cuenta; },
  alCambiar(fn) { oyentes.add(fn); return () => oyentes.delete(fn); },
};
function publicar(estado, cuenta = puente.cuenta) {
  puente.estado = estado;
  puente.cuenta = cuenta ? Object.freeze({ id: cuenta.id, nombre: cuenta.nombre, heroes: Object.freeze([...cuenta.heroes]) }) : null;
  const detalle = { estado: puente.estado, cuenta: puente.cuenta };
  for (const fn of oyentes) { try { fn(detalle); } catch (e) { console.warn('LolaCuenta: oyente con error', e); } }
  window.dispatchEvent(new CustomEvent('lola:cuenta', { detail: detalle }));
}

// ------------------------------------------------------------ marcado
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function campoClave(id, autocomplete, ayuda) {
  const desc = [ayuda ? id + '-ayuda' : '', id + '-err'].filter(Boolean).join(' ');
  return `
    <div class="cu-campo">
      <label for="${id}">${esc(t('clave'))}</label>
      <div class="cu-fila">
        <input id="${id}" name="password" type="password" autocomplete="${autocomplete}" required minlength="${CLAVE_MIN}" autocapitalize="off" spellcheck="false" aria-describedby="${desc}">
        <button type="button" class="btn small cu-ver" data-ver="${id}" aria-controls="${id}" aria-pressed="false">${esc(t('ver'))}<span class="cu-sr"> ${esc(t('clave').toLowerCase())}</span></button>
      </div>
      ${ayuda ? `<p class="cu-ayuda" id="${id}-ayuda">${esc(ayuda)}</p>` : ''}
      <p class="cu-err" id="${id}-err"></p>
    </div>`;
}
function campoEmail(id) {
  return `
    <div class="cu-campo">
      <label for="${id}">${esc(t('email'))}</label>
      <input id="${id}" name="email" type="email" autocomplete="email" inputmode="email" required autocapitalize="off" spellcheck="false" aria-describedby="${id}-err">
      <p class="cu-err" id="${id}-err"></p>
    </div>`;
}

function marcadoCuenta() {
  return `
  <div class="cu-wrap">
    <header class="logo cu-logo"><h1 id="cu-titulo">LOLA</h1><p class="sub">${esc(t('subtitulo'))}</p></header>
    <div class="panel cu-panel">
      <div class="cu-vista cu-cargando" data-vista="cargando" role="status">
        <div class="spin" aria-hidden="true"></div><p>${esc(t('cargando'))}</p>
      </div>

      <div class="cu-vista" data-vista="servidor" hidden>
        <h2 class="cu-t" id="cu-srv-t">${esc(t('servidor_t'))}</h2>
        <p class="cu-txt" id="cu-srv-txt" role="alert" data-alerta="${esc(t('servidor_txt'))}"></p>
        <button type="button" class="btn gold wide" id="cu-reintentar">${esc(t('reintentar'))}</button>
      </div>

      <div class="cu-vista" data-vista="config" hidden>
        <h2 class="cu-t">${esc(t('config_t'))}</h2>
        <p class="cu-txt" id="cu-cfg-txt" role="alert" data-alerta="${esc(t('config_txt'))}"></p>
      </div>

      <div class="cu-vista" data-vista="form" hidden>
        <div class="sel-fila cu-tabs" role="tablist" aria-label="${esc(t('tabs'))}">
          <button type="button" class="sel-op on" role="tab" id="cu-tab-entrar" aria-controls="cu-f-entrar" aria-selected="true">${esc(t('tab_entrar'))}</button>
          <button type="button" class="sel-op" role="tab" id="cu-tab-crear" aria-controls="cu-f-crear" aria-selected="false" tabindex="-1">${esc(t('tab_crear'))}</button>
        </div>

        <form class="cu-form" id="cu-f-entrar" role="tabpanel" aria-labelledby="cu-tab-entrar" novalidate>
          ${campoEmail('cu-e-email')}
          ${campoClave('cu-e-clave', 'current-password', '')}
          <p class="cu-alerta cu-ancho" id="cu-e-alerta" role="alert"></p>
          <button type="submit" class="btn gold wide cu-ancho" id="cu-e-ir">${esc(t('entrar'))}</button>
          <div class="cu-pie cu-ancho">
            <button type="button" class="cu-link" id="cu-olvide-b" aria-expanded="false" aria-controls="cu-olvide">${esc(t('olvide'))}</button>
          </div>
          <p class="cu-nota cu-ancho" id="cu-olvide" hidden>${esc(t('olvide_txt'))}</p>
        </form>

        <form class="cu-form" id="cu-f-crear" role="tabpanel" aria-labelledby="cu-tab-crear" novalidate hidden>
          ${campoEmail('cu-r-email')}
          ${campoClave('cu-r-clave', 'new-password', t('clave_ayuda'))}
          <div class="cu-campo cu-ancho">
            <label for="cu-r-nombre">${esc(t('nombre'))}</label>
            <input id="cu-r-nombre" name="nombre" type="text" autocomplete="nickname" required maxlength="14" autocapitalize="off" autocorrect="off" spellcheck="false" aria-describedby="cu-r-nombre-ayuda cu-r-nombre-disp cu-r-nombre-err">
            <p class="cu-ayuda" id="cu-r-nombre-ayuda">${esc(t('nombre_ayuda'))}</p>
            <p class="cu-disp" id="cu-r-nombre-disp" aria-live="polite"></p>
            <p class="cu-err" id="cu-r-nombre-err"></p>
          </div>
          <p class="cu-alerta cu-ancho" id="cu-r-alerta" role="alert"></p>
          <button type="submit" class="btn gold wide cu-ancho" id="cu-r-ir">${esc(t('crear'))}</button>
        </form>
      </div>
    </div>
  </div>`;
}

function marcadoPerfil() {
  return `
  <div class="panel cu-dialogo" role="dialog" aria-modal="true" aria-labelledby="cu-p-t">
    <h2 class="cu-t" id="cu-p-t">${esc(t('perfil_t'))}</h2>
    <form class="cu-form" id="cu-f-nombre" novalidate>
      <div class="cu-campo">
        <label for="cu-p-nombre">${esc(t('nombre'))}</label>
        <div class="cu-fila">
          <input id="cu-p-nombre" name="nombre" type="text" autocomplete="nickname" required maxlength="14" autocapitalize="off" autocorrect="off" spellcheck="false" aria-describedby="cu-p-nombre-ayuda cu-p-nombre-disp cu-p-nombre-err">
          <button type="submit" class="btn gold" id="cu-p-guardar">${esc(t('guardar'))}</button>
        </div>
        <p class="cu-ayuda" id="cu-p-nombre-ayuda">${esc(t('nombre_ayuda'))}</p>
        <p class="cu-disp" id="cu-p-nombre-disp" aria-live="polite"></p>
        <p class="cu-err" id="cu-p-nombre-err" role="alert"></p>
        <p class="cu-alerta ok" id="cu-p-ok" role="status"></p>
      </div>
    </form>
    <div class="cu-dato">
      <span class="cu-lbl" id="cu-p-email-l">${esc(t('email'))}</span>
      <b id="cu-p-email" aria-labelledby="cu-p-email-l"></b>
      <p class="cu-ayuda">${esc(t('email_privado'))}</p>
    </div>
    <p class="cu-alerta" id="cu-p-alerta" role="alert"></p>
    <div class="cu-acciones">
      <button type="button" class="btn" id="cu-p-salir">${esc(t('cerrar_sesion'))}</button>
      <button type="button" class="btn small" id="cu-p-cerrar">${esc(t('cerrar'))}</button>
    </div>
  </div>`;
}

// ------------------------------------------------------------ utilidades de interfaz
function ocupado(boton, si, textoOcupado) {
  if (!boton) return;
  if (si) {
    if (!boton.dataset.txt) boton.dataset.txt = boton.textContent;
    boton.disabled = true;
    boton.setAttribute('aria-busy', 'true');
    boton.textContent = textoOcupado;
  } else {
    boton.disabled = false;
    boton.removeAttribute('aria-busy');
    if (boton.dataset.txt) { boton.textContent = boton.dataset.txt; delete boton.dataset.txt; }
  }
}
function errorCampo(input, mensaje) {
  const p = $(input.id + '-err');
  if (p) p.textContent = mensaje || '';
  if (mensaje) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  // Con un error a la vista, el aviso de disponibilidad sobra (diría lo mismo).
  const disp = $(input.id + '-disp');
  if (mensaje && disp) disp.textContent = '';
}
function limpiarForm(form) {
  for (const i of form.querySelectorAll('input')) errorCampo(i, '');
  for (const a of form.querySelectorAll('.cu-alerta')) a.textContent = '';
}
// Campo al que corresponde cada código de error (el resto va al aviso general).
const CAMPO_DE = { email_invalido: 'email', email_en_uso: 'email', clave_debil: 'password', nombre_invalido: 'nombre', nombre_tomado: 'nombre' };

// ------------------------------------------------------------ estado
let ov = null;           // #scr-cuenta
let perfilOv = null;     // ventana de Perfil
let cuenta = null;
let emailCuenta = '';    // email de la sesión, capturado al entrar: Perfil lo muestra sin pedir nada a la red
let pendiente = null;    // acción que espera a que el menú vuelva a estar a la vista
let intento = 0;         // cada arranque invalida el resultado de los anteriores
let renovando = null;    // último estado aplicado a la renovación del token

// Arranque con un límite: un token vencido con el servidor colgado puede tardar ~40 s
// en fallar dentro de supabase-js (reintentos de la renovación). Pasado este plazo
// se muestra "Servidor no disponible" con Reintentar.
const LIMITE_ARRANQUE_MS = 8000;

// Ejecuta fn ahora si el menú está a la vista; si no, cuando vuelva (nunca encima de una partida).
function alMenu(fn) { if (homeVisible()) fn(); else pendiente = fn; }

// La renovación del token solo corre con sesión, el menú a la vista y la pestaña visible.
// startAutoRefresh() quita el control de visibilidad propio de supabase-js, por eso
// este módulo escucha visibilitychange (ver iniciar()).
function actualizarRenovacion() {
  const si = !!cuenta && homeVisible() && document.visibilityState === 'visible';
  if (si === renovando) return;
  renovando = si;
  if (si) reanudarRenovacion(); else pausarRenovacion();
}

const homeVisible = () => { const h = $('scr-home'); return !!h && !h.classList.contains('hidden'); };

// Mientras la capa o la ventana de Perfil están abiertas, el resto de la página es inerte.
function inerte(si) {
  const app = $('app');
  if (!app) return;
  for (const el of app.children) {
    if (el === ov || el.id === 'toast') continue;
    if (si) el.setAttribute('inert', ''); else el.removeAttribute('inert');
  }
}

function vista(nombre) {
  for (const v of ov.querySelectorAll('[data-vista]')) v.hidden = v.dataset.vista !== nombre;
  ov.setAttribute('aria-busy', nombre === 'cargando' ? 'true' : 'false');
  // Los avisos role="alert" se escriben DESPUÉS de mostrarse la vista, para que el
  // lector de pantalla los anuncie (un texto que ya estaba no se anuncia).
  for (const a of ov.querySelectorAll('[data-alerta]')) {
    a.textContent = '';
    if (!a.closest('[data-vista]').hidden) setTimeout(() => { a.textContent = a.dataset.alerta; }, 50);
  }
}

function mostrarCapa() {
  cerrarPerfil(false);
  ov.classList.remove('hidden');
  inerte(true);
}
function ocultarCapa() {
  ov.classList.add('hidden');
  inerte(false);
}

function enfocar(el) { if (el) setTimeout(() => { try { el.focus({ preventScroll: false }); } catch (e) { /* nada */ } }, 30); }

// ------------------------------------------------------------ menú del juego
function aplicarNombreMenu() {
  const inp = $('in-name');
  if (!inp) return;
  if (cuenta) {
    inp.value = cuenta.nombre;
    inp.readOnly = true;
    inp.setAttribute('aria-readonly', 'true');
    inp.classList.add('cu-fijo');
    inp.title = t('nombre_bloqueado');
  } else {
    inp.value = '';
    inp.readOnly = false;
    inp.removeAttribute('aria-readonly');
    inp.classList.remove('cu-fijo');
    inp.removeAttribute('title');
  }
}

// Formularios en blanco: sin errores, contraseñas ocultas y "Ver" sin pulsar.
function reiniciarForms() {
  for (const f of ov.querySelectorAll('form')) { limpiarForm(f); f.reset(); }
  for (const b of ov.querySelectorAll('[data-ver]')) { b.setAttribute('aria-pressed', 'false'); $(b.dataset.ver).type = 'password'; }
  $('cu-r-nombre-disp').textContent = '';
}

// `foco`: tras enviar un formulario el foco quedaría en la capa oculta; se lleva al menú.
// Al arrancar con sesión no se mueve (sería un resaltado sin motivo).
function entrar(c, foco = false) {
  cuenta = { id: c.id, nombre: c.nombre, heroes: c.heroes };
  emailCuenta = c.email || '';
  aplicarNombreMenu();
  publicar('lista', cuenta);
  reiniciarForms();
  ocultarCapa();
  actualizarRenovacion();
  if (foco) enfocar(document.querySelector('#puertas .puerta'));
}

function aLogin(codigoAviso) {
  cuenta = null;
  emailCuenta = '';
  aplicarNombreMenu();
  actualizarRenovacion();
  publicar('sin_sesion', null);
  mostrarCapa();
  vista('form');
  elegirTab('entrar', false);
  reiniciarForms();
  if (codigoAviso) $('cu-e-alerta').textContent = tError(codigoAviso);
  enfocar($('cu-e-email'));
}

function aServidor() {
  publicar('sin_servidor', cuenta);
  mostrarCapa();
  vista('servidor');
  enfocar($('cu-reintentar'));
}

// ------------------------------------------------------------ arranque
async function arrancar() {
  const yo = ++intento;
  if (!configurado) {
    publicar('sin_config', null);
    mostrarCapa();
    vista('config');
    return;
  }
  cuenta = null;
  actualizarRenovacion();
  publicar('cargando', null);
  mostrarCapa();
  vista('cargando');
  let reloj = 0;
  const plazo = new Promise((res) => { reloj = setTimeout(() => res({ tipo: 'plazo' }), LIMITE_ARRANQUE_MS); });
  const trabajo = (async () => {
    try {
      const sesion = await sesionActual();
      if (sesion) return { tipo: 'cuenta', c: await cargarCuenta() };
      if (!(await servidorDisponible())) return { tipo: 'servidor' };
      return { tipo: 'login' };
    } catch (e) {
      return { tipo: 'error', cod: codigoDeError(e) };
    }
  })();
  const r = await Promise.race([trabajo, plazo]);
  clearTimeout(reloj);
  if (yo !== intento) return;   // un arranque posterior (Reintentar) ya manda
  if (r.tipo === 'plazo' || r.tipo === 'servidor') { aServidor(); return; }
  if (r.tipo === 'cuenta') { entrar(r.c); return; }
  if (r.tipo === 'login') { aLogin(); return; }
  if (r.cod === 'servidor_no_disponible') { aServidor(); return; }
  // Sesión vencida o cuenta que ya no existe: se limpia y se pide entrar de nuevo.
  if (r.cod === 'sin_sesion' || r.cod === 'perfil_inexistente') {
    await cerrarSesion();
    if (yo === intento) aLogin(r.cod);
    return;
  }
  aLogin('desconocido');
}

// true si quedó una sesión guardada (por ejemplo, el alta funcionó pero cargar la cuenta falló).
async function haySesion() {
  try { return !!(await sesionActual()); } catch (e) { return false; }
}

// ------------------------------------------------------------ pestañas
function elegirTab(cual, foco = true) {
  const tabs = { entrar: $('cu-tab-entrar'), crear: $('cu-tab-crear') };
  const forms = { entrar: $('cu-f-entrar'), crear: $('cu-f-crear') };
  for (const k of Object.keys(tabs)) {
    const on = k === cual;
    tabs[k].classList.toggle('on', on);
    tabs[k].setAttribute('aria-selected', on ? 'true' : 'false');
    tabs[k].tabIndex = on ? 0 : -1;
    forms[k].hidden = !on;
  }
  // El email escrito en una pestaña pasa a la otra.
  const de = cual === 'crear' ? $('cu-e-email') : $('cu-r-email');
  const a = cual === 'crear' ? $('cu-r-email') : $('cu-e-email');
  if (de.value && !a.value) a.value = de.value;
  if (foco) tabs[cual].focus();
}

// ------------------------------------------------------------ disponibilidad del nombre (con espera)
function vigilarNombre(input, disp, { propio } = {}) {
  let reloj = 0, turno = 0;
  const pintar = (estado, texto) => { disp.dataset.estado = estado; disp.textContent = texto; };
  const comprobar = () => {
    clearTimeout(reloj);
    const n = input.value.trim();
    const yo = ++turno;
    if (!n) { pintar('', ''); return; }
    if (!NOMBRE_RE.test(n)) { pintar('formato', t('disp_formato')); return; }
    if (propio && propio() === n) { pintar('propio', t('disp_propio')); return; }
    pintar('comprobando', t('disp_comprobando'));
    reloj = setTimeout(async () => {
      try {
        const ok = await nombreDisponible(n);
        if (yo !== turno) return;
        pintar(ok ? 'si' : 'no', ok ? t('disp_si') : t('disp_no'));
      } catch (e) {
        if (yo === turno) pintar('error', t('disp_error'));
      }
    }, 450);
  };
  input.addEventListener('input', () => { errorCampo(input, ''); comprobar(); });
  return { comprobar, limpiar: () => { clearTimeout(reloj); turno++; pintar('', ''); } };
}

// ------------------------------------------------------------ formularios
function validarCliente(form, { registro }) {
  const email = form.elements.email, clave = form.elements.password, nombre = form.elements.nombre;
  const errores = [];
  const e = email.value.trim();
  if (!e) errores.push([email, t('req_email')]);
  else if (!EMAIL_RE.test(e)) errores.push([email, tError('email_invalido')]);
  if (!clave.value) errores.push([clave, t('req_clave')]);
  else if (registro && clave.value.length < CLAVE_MIN) errores.push([clave, tError('clave_debil')]);
  if (registro) {
    const n = nombre.value.trim();
    if (!n) errores.push([nombre, t('req_nombre')]);
    else if (!NOMBRE_RE.test(n)) errores.push([nombre, tError('nombre_invalido')]);
  }
  for (const [i, m] of errores) errorCampo(i, m);
  if (errores.length) errores[0][0].focus();
  return errores.length === 0;
}

function mostrarErrorForm(form, alerta, codigo) {
  const campo = CAMPO_DE[codigo];
  const input = campo && form.elements[campo];
  if (input) { errorCampo(input, tError(codigo)); input.focus(); }
  else alerta.textContent = tError(codigo);
}

function conectarForms() {
  const fE = $('cu-f-entrar'), fR = $('cu-f-crear');
  const disp = vigilarNombre($('cu-r-nombre'), $('cu-r-nombre-disp'));

  for (const f of [fE, fR]) {
    for (const i of f.querySelectorAll('input')) if (i.name !== 'nombre') i.addEventListener('input', () => errorCampo(i, ''));
  }

  fE.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (fE.getAttribute('aria-busy') === 'true') return;
    limpiarForm(fE);
    if (!validarCliente(fE, { registro: false })) return;
    const boton = $('cu-e-ir');
    fE.setAttribute('aria-busy', 'true'); ocupado(boton, true, t('entrando'));
    try {
      entrar(await iniciarSesion(fE.elements.email.value, fE.elements.password.value), true);
    } catch (e) {
      if (await haySesion()) { arrancar(); return; }   // entró, pero no se pudo cargar la cuenta
      const cod = codigoDeError(e);
      if (cod === 'credenciales') { $('cu-e-alerta').textContent = tError(cod); fE.elements.password.select(); fE.elements.password.focus(); }
      else mostrarErrorForm(fE, $('cu-e-alerta'), cod);
    } finally {
      fE.removeAttribute('aria-busy'); ocupado(boton, false);
    }
  });

  fR.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (fR.getAttribute('aria-busy') === 'true') return;
    limpiarForm(fR);
    if (!validarCliente(fR, { registro: true })) return;
    const boton = $('cu-r-ir');
    fR.setAttribute('aria-busy', 'true'); ocupado(boton, true, t('creando'));
    try {
      entrar(await registrar(fR.elements.email.value, fR.elements.password.value, fR.elements.nombre.value), true);
      disp.limpiar();
    } catch (e) {
      // El alta pudo funcionar y fallar solo la carga de la cuenta: con la sesión ya
      // guardada, reintentar el formulario daría email_en_uso. Se arranca como al abrir el juego.
      if (await haySesion()) { arrancar(); return; }
      const cod = codigoDeError(e);
      if (cod === 'nombre_tomado') disp.limpiar();
      mostrarErrorForm(fR, $('cu-r-alerta'), cod);
    } finally {
      fR.removeAttribute('aria-busy'); ocupado(boton, false);
    }
  });

  // Pestañas: clic y flechas (patrón de pestañas de ARIA).
  $('cu-tab-entrar').addEventListener('click', () => elegirTab('entrar'));
  $('cu-tab-crear').addEventListener('click', () => elegirTab('crear'));
  ov.querySelector('.cu-tabs').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const actual = $('cu-tab-entrar').getAttribute('aria-selected') === 'true' ? 'entrar' : 'crear';
      const sig = e.key === 'Home' ? 'entrar' : e.key === 'End' ? 'crear' : actual === 'entrar' ? 'crear' : 'entrar';
      elegirTab(sig);
    }
  });

  // Ver u ocultar la contraseña: botón de alternancia (aria-pressed) con etiqueta fija.
  ov.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ver]');
    if (!b) return;
    const inp = $(b.dataset.ver);
    const ver = inp.type === 'password';
    inp.type = ver ? 'text' : 'password';
    b.setAttribute('aria-pressed', ver ? 'true' : 'false');
  });

  $('cu-olvide-b').addEventListener('click', () => {
    const nota = $('cu-olvide'), b = $('cu-olvide-b');
    nota.hidden = !nota.hidden;
    b.setAttribute('aria-expanded', nota.hidden ? 'false' : 'true');
  });

  $('cu-reintentar').addEventListener('click', async () => {
    const b = $('cu-reintentar');
    ocupado(b, true, t('reintentando'));
    try { await arrancar(); } finally { ocupado(b, false); }
  });
}

// ------------------------------------------------------------ Perfil
let vigiaPerfil = null;
let focoPrevio = null;

function crearPerfil() {
  perfilOv = document.createElement('div');
  perfilOv.className = 'cu-ov hidden';
  perfilOv.id = 'cu-perfil';
  perfilOv.innerHTML = marcadoPerfil();
  document.body.appendChild(perfilOv);

  const inp = $('cu-p-nombre');
  vigiaPerfil = vigilarNombre(inp, $('cu-p-nombre-disp'), { propio: () => cuenta && cuenta.nombre });
  inp.addEventListener('input', () => { $('cu-p-ok').textContent = ''; });

  perfilOv.addEventListener('click', (e) => { if (e.target === perfilOv) cerrarPerfil(); });
  $('cu-p-cerrar').addEventListener('click', () => cerrarPerfil());
  perfilOv.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); cerrarPerfil(); return; }
    if (e.key === 'Tab') {   // el foco no sale de la ventana
      const foc = [...perfilOv.querySelectorAll('input, button')].filter((x) => !x.disabled && x.offsetParent !== null);
      if (!foc.length) return;
      const pri = foc[0], ult = foc[foc.length - 1];
      if (e.shiftKey && document.activeElement === pri) { e.preventDefault(); ult.focus(); }
      else if (!e.shiftKey && document.activeElement === ult) { e.preventDefault(); pri.focus(); }
    }
  });

  $('cu-f-nombre').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = $('cu-f-nombre');
    if (f.getAttribute('aria-busy') === 'true' || !cuenta) return;
    errorCampo(inp, ''); $('cu-p-ok').textContent = ''; $('cu-p-alerta').textContent = '';
    const n = inp.value.trim();
    if (!n) { errorCampo(inp, t('req_nombre')); inp.focus(); return; }
    if (!NOMBRE_RE.test(n)) { errorCampo(inp, tError('nombre_invalido')); inp.focus(); return; }
    if (n === cuenta.nombre) { vigiaPerfil.comprobar(); return; }
    const b = $('cu-p-guardar');
    f.setAttribute('aria-busy', 'true'); ocupado(b, true, t('guardando'));
    try {
      const nuevo = await cambiarNombre(n);
      if (!cuenta) return;
      // El nombre cambió en el servidor: el menú se actualiza siempre (las salas lo usan).
      cuenta = { ...cuenta, nombre: nuevo };
      aplicarNombreMenu();
      publicar('lista', cuenta);
      if (!homeVisible()) return;
      inp.value = nuevo;
      vigiaPerfil.limpiar();
      $('cu-p-ok').textContent = t('nombre_guardado');
    } catch (e) {
      const cod = codigoDeError(e);
      if (!cuenta) return;
      if (cod === 'sin_sesion' || cod === 'perfil_inexistente') { cuenta = null; await cerrarSesion(); alMenu(() => aLogin(cod)); return; }
      if (!homeVisible()) return;
      if (cod === 'nombre_tomado' || cod === 'nombre_invalido') { vigiaPerfil.limpiar(); errorCampo(inp, tError(cod)); inp.focus(); }
      else $('cu-p-alerta').textContent = tError(cod);
    } finally {
      f.removeAttribute('aria-busy'); ocupado(b, false);
    }
  });

  $('cu-p-salir').addEventListener('click', async () => {
    const b = $('cu-p-salir');
    ocupado(b, true, t('cerrando'));
    cuenta = null;   // antes de cerrar: el aviso SIGNED_OUT de esta acción no es una sesión vencida
    try { await cerrarSesion(); } finally { ocupado(b, false); }
    alMenu(() => aLogin());
  });
}

// Sin esperas ni red: todo lo que muestra ya está en memoria (nombre y email capturados al entrar).
function abrirPerfil() {
  if (!cuenta || !homeVisible()) return;
  if (!perfilOv) crearPerfil();
  focoPrevio = document.activeElement;
  const inp = $('cu-p-nombre');
  inp.value = cuenta.nombre;
  errorCampo(inp, ''); vigiaPerfil.limpiar();
  $('cu-p-ok').textContent = ''; $('cu-p-alerta').textContent = '';
  $('cu-p-email').textContent = emailCuenta || '-';
  perfilOv.classList.remove('hidden');
  $('app')?.setAttribute('inert', '');
  enfocar(inp);
}

function cerrarPerfil(devolverFoco = true) {
  if (!perfilOv || perfilOv.classList.contains('hidden')) return;
  perfilOv.classList.add('hidden');
  vigiaPerfil && vigiaPerfil.limpiar();
  $('app')?.removeAttribute('inert');
  if (devolverFoco && focoPrevio && document.contains(focoPrevio)) enfocar(focoPrevio);
}

// ------------------------------------------------------------ inicio
function iniciar() {
  ov = $('scr-cuenta');
  if (!ov) {   // por si el marcado de index.html falta: se crea igual
    ov = document.createElement('section');
    ov.className = 'screen';
    ov.id = 'scr-cuenta';
    ($('app') || document.body).appendChild(ov);
  }
  ov.setAttribute('aria-labelledby', 'cu-titulo');
  ov.innerHTML = marcadoCuenta();
  vista('cargando');
  mostrarCapa();
  conectarForms();

  const bPerfil = $('b-perfil');
  if (bPerfil) { bPerfil.textContent = t('perfil'); bPerfil.addEventListener('click', abrirPerfil); }
  const inName = $('in-name');
  if (inName) inName.addEventListener('click', () => { if (cuenta && inName.readOnly) abrirPerfil(); });

  // Renovación del token solo con el menú a la vista: en sala, selección y combate
  // no sale ninguna petición a Supabase (PRD J1).
  const home = $('scr-home');
  if (home) {
    new MutationObserver(() => {
      if (homeVisible()) {
        if (pendiente) { const fn = pendiente; pendiente = null; fn(); }
      } else {
        cerrarPerfil(false);
      }
      actualizarRenovacion();
    }).observe(home, { attributes: true, attributeFilter: ['class'] });
  }
  document.addEventListener('visibilitychange', actualizarRenovacion);
  actualizarRenovacion();   // sin cuenta todavía: queda pausada desde el inicio

  // Sesión cerrada en otra pestaña, token revocado o cambio de usuario en otra pestaña:
  // se vuelve al login o se recarga la cuenta, siempre al pasar por el menú.
  alCambiarSesion((evento, sesion) => {
    if (!cuenta) return;
    const otroUsuario = (evento === 'SIGNED_IN' || evento === 'TOKEN_REFRESHED') && sesion && sesion.user && sesion.user.id !== cuenta.id;
    if (evento !== 'SIGNED_OUT' && !otroUsuario) return;
    setTimeout(() => {
      if (!cuenta) return;
      alMenu(evento === 'SIGNED_OUT' ? () => aLogin('sin_sesion') : () => arrancar());
    }, 0);
  });

  arrancar();
}

iniciar();

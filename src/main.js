// =====================================================================
//  LOLA — MAIN: pantallas, simulación local contra bots, dibujo y controles.
// =====================================================================

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NOMBRES_BOT = ['Bot Hierro', 'Bot Brasa', 'Bot Niebla', 'Bot Trueno'];
const fmt = (v) => Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10).replace('.', ',');

const S = {
  mode: null, myId: null, meta: null, metaById: new Map(),
  game: null, host: null, client: null, code: null, buf: new StateBuffer(),
  tickTimer: null, tickCount: 0, phase: null, lastCount: null, hudT: 0, botN: 0,
  netEvents: [], seq: 0, hist: [], base: null, off: { x: 0, y: 0 }, lastSnap: null, lastInputSend: 0, ultEnvio: null,
};
const isAuth = () => S.mode === 'host' || S.mode === 'local';

// Mi jugador visto desde este celular: en el anfitrión sale de la simulación; en un invitado, de la última foto + meta
function miJugador() {
  if (S.game) return S.game.players.get(S.myId) || null;
  const latest = S.buf.latest(), meta = S.metaById.get(S.myId);
  if (!latest || !meta || !latest.p) return null;
  const r = latest.p.find(p => p[0] === S.myId);
  if (!r) return null;
  const pos = S.predPos || { x: r[1], y: r[2] };
  return { x: pos.x, y: pos.y, alive: !!(r[6] & 1), st: meta.st, build: meta.build, lev: !!(r[23] & 67108864), om: r[51] ? { x: r[52], y: r[53] } : null };   // om: marca de la ola de Ora   // lev: Lei levitando (online)
}

const renderer = new Renderer($('cv'));
const BTN_HAB = [0, 1, 2, 3].map(i => $('b-h' + i));
const controls = new Controls($('zone'), $('joy'), $('knob'), $('b-atk'), BTN_HAB);
// Pantalla -> mundo, para apuntar con el mouse
controls.aimFn = (sx, sy) => {
  const p = miJugador();
  if (!p || renderer.ox === undefined) return null;
  const wx = (sx / renderer.S - renderer.ox) / ESC, wy = (sy / renderer.S - renderer.oy) / ESC + 8;
  return { a: Math.atan2(wy - p.y, wx - p.x), d: Math.hypot(wx - p.x, wy - p.y) };
};

// Qué guía de apuntado dibujar este cuadro
function guiaActual() {
  if (S.phase !== 'combat') return null;
  const p = miJugador();
  if (!p || !p.alive || !p.build || !p.build.heroe || !p.st) return null;
  const ap = controls.apuntando;
  const at = p.st.ataque;
  const basica = (a, debil, d = 1) => at.tipo === 'melee'
    ? { x: p.x, y: p.y, tipo: 'cono', a, alcance: at.rango + 10, arco: at.arco, debil }
    : at.tipo === 'escopeta'
      ? { x: p.x, y: p.y, tipo: 'cono', a, alcance: at.alcance, arco: Math.round(at.abre * (at.perdigones - 1) * 180 / Math.PI) + 8, debil }
    : at.tipo === 'parabola'
      ? { x: p.x, y: p.y, tipo: 'punto', a, alcance: at.alcance, r: at.area, d: d > 1 ? Math.min(d, at.alcance) : at.alcance * Math.max(0.15, d), debil }
      : { x: p.x, y: p.y, tipo: 'linea', a, alcance: at.alcance, ancho: 0, debil };
  if (ap) {
    if (ap.slot < 0) return ap.a === null ? null : basica(ap.a, false, ap.frac);
    if (ap.slot === 3) return p.build.heroe === 'henrik' ? { ...GUIAS.portalHenrik, x: p.x, y: p.y, a: ap.a, d: GUIAS.portalHenrik.alcance * Math.max(0.1, ap.frac || 0) } : null;   // Henrik: portales
    const k = habilidadesDe(p.build)[ap.slot];
    if (!k || p.build.niv[ap.slot] < 1) return null;
    const lev = p.fx ? !!p.fx.vendaval : !!p.lev;   // Lei levitando: la guía pasa a ser el punto de la rueda dentro del radio
    const om = k === 'olaOra' ? (p.fx ? p.fx.olaMarca : p.om) : null;   // Ora: con la marca puesta, la guía es la ola que sale desde ella
    if (om) return { ...GUIAS.olaOraLinea, x: om.x, y: om.y, a: ap.a, d: GUIAS.olaOraLinea.alcance };
    const G = (k === 'ojoVendaval' && lev ? GUIAS.ojoVendavalRueda : GUIAS[k]) || { tipo: 'linea', alcance: 400 };
    if (k === 'impactoRunico' && ap.a === null) return { tipo: 'propio', r: G.r, x: p.x, y: p.y };   // Seba (05-11): tocar sin apuntar = sello bajo Æthar
    return { ...G, x: p.x, y: p.y, a: ap.a, d: (G.alcance || 0) * Math.max(0.1, ap.frac || 0) };
  }
  if (controls.usaMouse) {
    // Seba (09-11): en PC no se ve el cono de alcance falso. Cuerpo a cuerpo: solo una flecha chica hacia donde mira.
    // De rango: la línea de alcance aparece al atacar y se borra a los 0,6 s.
    const am = controls.apunteMouse(); if (!am) return null;
    const rango = at.tipo !== 'melee' && at.tipo !== 'escopeta';
    if (rango && performance.now() - (controls.ultimoDisparo || -1e9) < 600) return basica(am.a, true, am.d);
    return { x: p.x, y: p.y, tipo: 'mira', a: am.a };
  }
  return null;
}

// ------------------------------------------------------------ imágenes pixel (cacheadas como URL)
const urls = new Map();
function url(key, fn, escala = 2) {
  if (!urls.has(key)) urls.set(key, aURL(fn(), escala));
  return urls.get(key);
}
const imgIcono = (glifo, fondo, escala = 2) => url(`i:${glifo}:${fondo}:${escala}`, () => icono(glifo, fondo), escala);
const imgArma = (key, escala = 2) => url(`a:${key}:${escala}`, () => iconoArma(key), escala);
const imgCara = (heroe, color = 0, escala = 2) => url(`c:${heroe}:${color}:${escala}`, () => caraHeroe(heroe, color), escala);
const imgRetrato = (look, arma, escala = 3) => url(`r:${JSON.stringify(look)}:${arma}:${escala}`, () => retrato(look, arma), escala);
const retratoDe = (p, escala = 3) => imgRetrato(lookDe(p.build, p.colorIdx), armaSprite(p.build), escala);
const retratoHeroe = (k, color, escala = 3, skin) => imgRetrato(lookDe({ heroe: k, niv: [1, 1, 1], skin }, color), HEROES[k].arma, escala);
const nombreHeroe = (b) => b.heroe ? HEROES[b.heroe].nombre : 'Sin héroe';

// ------------------------------------------------------------ utilidades UI
let toastT = null;
function toast(text, ok = false) {
  const t = $('toast');
  t.textContent = text;
  t.classList.toggle('ok', ok);
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 2400);
}
const SCREENS = ['scr-home', 'scr-coleccion', 'scr-patch', 'scr-lobby', 'scr-draft', 'scr-shop', 'scr-results', 'scr-over'];
function showScreen(id) { for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id); }
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } }

// ------------------------------------------------------------ estado general
function applyMeta(m) {
  S.meta = m;
  usarMapa(m.mapa);   // Seba (13-11): Claro o Volcán
  renderer.mapa = m.modo === 'pve' && m.pve ? m.pve.mapa : m.mapa === 'volcan' || m.mapa === 'cumbre' || m.mapa === 'santuario' || esAsedio(m.mapa) ? m.mapa : 'bosque';
  renderer.equipos = m.modo === 'equipos' ? m.equipos : null;
  S.metaById = new Map(m.players.map(p => [p.id, p]));
  if (m.phase !== S.phase) onPhase(m.phase);
  refreshScreen();
  pintarPausa();
}

// ------------------------------------------------------------ pausa (Seba 29-10)
// Contra bots pausa tu partida; online solo el anfitrión puede pausar (se detiene para todos) y reiniciar.
function pintarPausa() {
  const enJuego = S.phase === 'combat' || S.phase === 'countdown';
  const pausado = !!(S.meta && S.meta.pausa) && enJuego;
  $('b-pausa').classList.toggle('hidden', !enJuego || !isAuth());
  $('scr-pausa').classList.toggle('hidden', !pausado);
  $('b-seguir').classList.toggle('hidden', !isAuth());
  $('b-reiniciar').classList.toggle('hidden', !isAuth());
  const cog = $('b-ajustes-j'); if (cog) cog.classList.toggle('hidden', !enJuego || isAuth());   // el anfitrión llega a los ajustes desde la pausa
  $('pausa-msg').textContent = isAuth() ? (S.mode === 'host' ? 'La partida está detenida para todos.' : 'La partida está detenida.') : 'El anfitrión pausó la partida.';
}
function pausar(v) {
  const g = S.game;
  if (!g || !isAuth() || !(g.phase === 'combat' || g.phase === 'countdown')) return;
  g.pausa = v; g.metaDirty = true;
}
function reiniciarPartida() {
  const g = S.game;
  if (!g || !isAuth()) return;
  g.pausa = false;
  if (S.meta && S.meta.modo === 'pve') { leave(); return; }
  const modo = g.modo, eq = g.equipos ? { ...g.equipos } : null;
  g.resetToLobby();
  if (modo === 'equipos' && eq) g.startEquipos(eq, g.mapa); else g.start();
}

function onPhase(ph) {
  S.phase = ph;
  const combate = ph === 'countdown' || ph === 'combat';
  $('zone').classList.toggle('hidden', !combate);
  controls.setEnabled(ph === 'combat');
  if (ph === 'countdown') { S.lastCount = null; sonido.reiniciar(); renderer.reiniciarEfectos(); }
  if (ph === 'results' || ph === 'gameover') sonido.fin = true; else sonido.fin = false;
  if (ph === 'lobby') showScreen('scr-lobby');
  else if (ph === 'draft') { cerrarDrModal(); S.casaDraft = null; S.verDraft = null; S.verDraftPick = null; $('dr-card').dataset.h = ''; S.ultFirmaDraft = undefined; S.ultPicks = {}; S.ultNBans = 0; S.ordenCompPend = true; showScreen('scr-draft'); }
  if (ph !== 'draft' && fichaAbierta) cerrarFicha();
  else if (ph === 'mejoras') showScreen('scr-shop');
  else if (combate) showScreen(null);
  else if (ph === 'results') showScreen('scr-results');
  else if (ph === 'gameover') showScreen('scr-over');
}

function refreshScreen() {
  switch (S.phase) {
    case 'lobby': renderLobby(); break;
    case 'draft': renderDraft(); break;
    case 'mejoras': renderMejoras(); break;
    case 'countdown': case 'combat': setupActionButtons(); break;
    case 'results': renderResults(); break;
    case 'gameover': renderOver(); break;
  }
}

// ------------------------------------------------------------ simulación local
function startAuthority() {
  const STEP = 1 / 30;
  let last = performance.now(), acc = 0;
  clearInterval(S.tickTimer);
  S.tickTimer = setInterval(() => {
    const now = performance.now();
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (acc >= STEP) { acc -= STEP; tick(STEP); }
  }, 1000 / 60);
}

function tick(dt) {
  const g = S.game;
  if (g.phase === 'combat') g.setInput(S.myId, controls.read());
  g.update(dt);
  const evs = g.flushEvents();
  S.tickCount++;
  S.buf.push(g.snapshot(evs), performance.now());
  if (S.mode === 'host') {
    for (const e of evs) S.netEvents.push(e);
    const rapido = g.phase === 'combat' || g.phase === 'countdown';
    if (S.tickCount % (rapido ? 2 : 6) === 0) { S.host.broadcast(g.snapshot(S.netEvents)); S.netEvents = []; }
  }
  if (g.metaDirty) {
    const m = g.meta();
    if (S.mode === 'host') S.host.broadcast(m);
    applyMeta(m);
  }
}

// Mensajes de los invitados (solo en el anfitrión)
function handleRemote(peerId, msg) {
  const g = S.game;
  let err = null;
  switch (msg.t) {
    case 'in': if (g.phase === 'combat' || g.phase === 'countdown') g.setInput(peerId, msg); break;
    case 'pick': err = g.pick(peerId, msg.key, msg.skin); break;
    case 'ban': err = g.ban(peerId, msg.key); break;
    case 'subir': err = g.subir(peerId, msg.slot); break;
    case 'ready': g.setReady(peerId, msg.v); break;
    case 'rol': err = ponerRol(peerId, msg.v); break;
  }
  if (err) S.host.sendTo(peerId, { t: 'err', text: err });
}

function act(msg) {
  if (!isAuth()) { if (S.client) S.client.send(msg); return; }
  const g = S.game;
  let err = null;
  if (msg.t === 'pick') err = g.pick(S.myId, msg.key, msg.skin);
  if (msg.t === 'ban') err = g.ban(S.myId, msg.key);
  if (msg.t === 'subir') err = g.subir(S.myId, msg.slot);
  if (msg.t === 'ready') g.setReady(S.myId, msg.v);
  if (msg.t === 'rol') err = ponerRol(S.myId, msg.v);
  if (err) toast(err);
}


let bannerT = null;
// Marcador compacto 1v1 / 2v2: kills de cada equipo con barra hacia 10, reloj, círculos y The Cucko
// Seba (05-12, rendimiento): el HUD se escribe solo si cambia (antes se reescribía en cada cuadro)
const _hudCache = new Map();
function txt(id, v) { v = String(v); if (_hudCache.get(id) !== v) { _hudCache.set(id, v); $(id).textContent = v; } }
function ancho(id, v) { v = String(v); const k = id + '@w'; if (_hudCache.get(k) !== v) { _hudCache.set(k, v); $(id).style.width = v; } }
function actualizarMarcador(latest) {
  const K = S.meta.killsMeta || CONFIG.OBJETIVOS.killsParaGanar, mk = S.meta.marcador, miEq = S.meta.equipos ? S.meta.equipos[S.myId] : null;
  txt('mc-a', mk.A); txt('mc-b', mk.B);
  const bd = latest.bd || latest.sa || latest.as;   // Seba (17-12): y en el Asedio, la vida de las cajas   // Seba (05-12): Cumbre — las barras son los medidores de la bandera   // Seba (13-12): y en el Santuario, los de los altares
  ancho('mc-ab', (bd ? bd.m[0] * 100 : Math.min(100, mk.A / K * 100)) + '%');
  ancho('mc-bb', (bd ? bd.m[1] * 100 : Math.min(100, mk.B / K * 100)) + '%');
  $('mc-eqa').classList.toggle('mio', miEq === 'A'); $('mc-eqb').classList.toggle('mio', miEq === 'B');
  const s = latest.ph === 'combat' ? Math.ceil(latest.tm) : bd ? CONFIG.CUMBRE.duracion : CONFIG.OBJETIVOS.duracionRonda;
  txt('mc-t', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
  const zo = latest.zo;
  let html = '';
  // Seba (22-12): sin mensajes bajo el reloj; los contadores van en el piso de cada mapa. En muerte súbita el reloj se pone rojo
  $('marcador').classList.toggle('subita', !!((latest.sa && latest.sa.ms) || (latest.as && latest.as.ms)));
  $('marcador').classList.toggle('cm', !!bd);   // Seba (05-12): Cumbre — el avance de la bandera manda; las kills van chicas
  if (bd) {
    txt('mc-pa', Math.floor(bd.m[0] * 100) + '%'); txt('mc-pb', Math.floor(bd.m[1] * 100) + '%');
    $('mc-eqa').classList.toggle('carga', bd.cg === 'A'); $('mc-eqb').classList.toggle('carga', bd.cg === 'B');
    $('mc-fla').classList.toggle('on', bd.e === 2 && bd.eq === 'A'); $('mc-flb').classList.toggle('on', bd.e === 2 && bd.eq === 'B');   // banderita en quien la tiene
  }
  $('marcador').classList.toggle('sa', !!latest.sa);
  if (latest.sa) {   // Seba (13-12): Santuario — un cuadrito por altar con el color del dueño; muerte súbita al tope
    const sa = latest.sa;
    if (!sa.ms && !(sa.ab > 0)) for (const a of sa.a) html += `<span class="mc-c ${a[0] ? 'tomado ' + (a[0] === 'A' ? 'a' : 'b') : 'libre'}${a[1] && a[2] > 0 ? ' flash' : ''}"></span>`;   // Seba (13-12): el borde flashea en dorado mientras alguien lo captura
  }
  $('marcador').classList.toggle('fo', !!latest.as);
  if (zo) {
    if (!(zo.ab > 0)) for (const o of zo.o) {
      // o = [x, y, colDueño, colCaptura, progreso, disputado, dueño, lado]
      const cls = o[6] ? 'tomado ' + (o[6] === 'A' ? 'a' : 'b') : (o[4] > 0 ? 'capt' : 'libre');
      html += `<span class="mc-c ${cls}" title="Círculo ${o[7] === 'N' ? 'norte' : 'sur'}"></span>`;
    }
    html += zo.ck > 0 ? `<span class="mc-ck">${zo.ck}</span>` : zo.ck < 0 ? '<span class="mc-ck vivo">!</span>' : '';
  }
  if ($('mc-obj').innerHTML !== html) $('mc-obj').innerHTML = html;
}

// Boletín: avisos de la partida en el centro, semitransparentes, se apilan y se borran solos
// Seba (05-12): en 5v5 no hay mensajes al medio de la pantalla (ultis, muertes, rachas, mapa); quedan los avisos de kill arriba a la izquierda
function es5v5() {
  const eq = S.meta && S.meta.modo === 'equipos' && S.meta.equipos;
  if (!eq) return false;
  const v = Object.values(eq);
  return Math.max(v.filter(x => x === 'A').length, v.filter(x => x === 'B').length) >= 5;
}
function boletin(text, tipo = '') {
  const f = $('feed');
  const el = document.createElement('div');
  el.className = 'fi ' + tipo;
  el.textContent = text;
  f.prepend(el);
  while (f.children.length > 4) f.lastChild.remove();
  const cel = matchMedia('(hover: none) and (pointer: coarse)').matches;   // Seba (31-10): en celular dura 10% menos
  setTimeout(() => el.classList.add('fuera'), cel ? 2880 : 3200);
  setTimeout(() => el.remove(), cel ? 3420 : 3800);
}

// Seba (18-11, V9.8): aviso de kill chico arriba a la izquierda — retrato del que mata, espada y retrato del que muere (en gris)
const ESPADA_KF = `<svg class="kf-esp" viewBox="0 0 11 11" shape-rendering="crispEdges" aria-hidden="true"><path fill="#1a1424" d="M7 0h4v4h-1v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h1v-1h1v-1h1v-1h1zM1 6h2v1h1v1h1v1h-1v1h-1v1h-2v-2h-1v-1h1z"/><path fill="#e8e0c8" d="M8 1h2v2h-1v1h-1v1h-1v1h-1v-1h1v-1h1z"/><path fill="#c89a3a" d="M2 7h1v1h1v1h-1v1h-1v-1h-1v-1h1z"/></svg>`;
function avisoKill(ev) {
  const a = S.metaById.get(ev.ka), b = S.metaById.get(ev.kb);
  if (!a || !b || !a.build.heroe || !b.build.heroe) return;   // Seba (07-12): sin mensajes al centro
  const eqs = S.meta && S.meta.modo === 'equipos' ? S.meta.equipos : null;
  const colJ = (m) => eqs ? (eqs[m.id] === 'A' ? 'az' : 'ro') : 'c' + (m.colorIdx % 4);
  const caraC = (m) => eqs ? (eqs[m.id] === 'A' ? 1 : 0) : m.colorIdx;
  const pj = (m, muere) => `<img class="kf-cara ${colJ(m)}${muere ? ' muere' : ''}${m.id === S.myId ? ' yo' : ''}" alt="${esc(HEROES[m.build.heroe].nombre)}" title="${esc(m.name)} · ${esc(HEROES[m.build.heroe].nombre)}" src="${imgCara(m.build.heroe, caraC(m), 2)}">`;
  const f = $('killfeed'), el = document.createElement('div');
  el.className = 'kf2' + (ev.ka === S.myId ? ' mia' : ev.kb === S.myId ? ' yo' : '');
  el.innerHTML = `${pj(a)}${ESPADA_KF}${pj(b, true)}`;
  f.prepend(el);
  while (f.children.length > 5) f.lastChild.remove();
  setTimeout(() => el.classList.add('fuera'), 4200);
  setTimeout(() => el.remove(), 4800);
}

function banner(text, chico = false) {
  const b = $('banner');
  b.textContent = text;
  b.classList.toggle('chico', !!chico);
  b.classList.remove('hidden', 'pop'); void b.offsetWidth; b.classList.add('pop');
  clearTimeout(bannerT);
  bannerT = setTimeout(() => b.classList.add('hidden'), 1800);
}

// Seba (07-12): retrato del héroe en las tablas finales
function caraTabla(p, color) {
  if (!p.build || !p.build.heroe || !HEROES[p.build.heroe]) return '';
  try { return `<img class="tb-cara" alt="" src="${imgCara(p.build.heroe, color || 0, 2)}">`; } catch (e) { return ''; }
}
// Tabla final 1v1 / 2v2 (Seba 28-10): daño, kills, muertes y curación por jugador
function tablaPvp(list) {
  if (!list || !list.length) return '';
  const filas = list.map(x => {
    const p = S.metaById.get(x.id);
    if (!p) return '';
    return `<tr class="${x.id === S.myId ? 'me' : ''}"><td class="nm"><span class="eqm ${x.equipo === 'A' ? 'az' : 'ro'}"></span>${caraTabla(p, x.equipo ? (x.equipo === 'A' ? 1 : 0) : p.colorIdx)}${esc(p.name)} <small>${esc(nombreHeroe(p.build))}</small></td>
      <td>${x.dmg || 0}</td><td>${x.kills || 0}</td><td>${x.muertes || 0}</td><td>${x.cura || 0}</td></tr>`;
  }).join('');
  return `<div class="tabla-wrap"><table class="desglose"><tr><th>Jugador</th><th>Daño</th><th>Kills</th><th>Muertes</th><th>Curación</th></tr>${filas}</table></div>`;
}

// Tabla de resumen por jugador (PvE): kills, daño, curación propia y a aliados
function tablaResumen(clave) {
  const filas = S.meta.players.map(p => {
    const st = p[clave] || { kills: 0, dano: 0, curaPropia: 0, curaAliados: 0 };
    return `<tr class="${p.id === S.myId ? 'me' : ''}"><td class="nm">${caraTabla(p, p.colorIdx)}${esc(p.name)}</td><td>${esc(nombreHeroe(p.build))}</td><td>${p.build.nivelH || 1}</td>
      <td>${st.kills}</td><td>${Math.round(st.dano)}</td><td>${Math.round(st.curaPropia)}</td><td>${Math.round(st.curaAliados)}</td></tr>`;
  }).join('');
  return `<div class="tabla-wrap"><table class="desglose"><thead><tr><th>Jugador</th><th>Héroe</th><th>Nv</th><th>Kills</th><th>Daño</th><th>Cura propia</th><th>Cura a aliados</th></tr></thead><tbody>${filas}</tbody></table></div>`;
}


function startPractice() {
  const name = ($('in-name').value.trim() || 'Jugador');
  lsSet('lola-nombre', name);
  S.mode = 'local';
  S.game = new Game(); S.game.hostId = 'host'; S.myId = 'host';
  S.game.addPlayer('host', name);
  for (let i = 0; i < 3; i++) S.game.addPlayer('bot-' + (++S.botN), NOMBRES_BOT[i], true);
  S.phase = null;
  S.game.start();
  startAuthority();
}

// 1v1: tú contra un bot · 2v2: tú + un bot aliado contra dos bots
// Seba (09-11): Arena de entrenamiento en solitario — eliges héroe y practicas con 6 muñecos
function startEntreno() {
  const name = ($('in-name').value.trim() || 'Jugador');
  lsSet('lola-nombre', name);
  S.mode = 'local';
  S.game = new Game(); S.game.hostId = 'host'; S.myId = 'host';
  S.game.addPlayer('host', name);
  S.phase = null;
  S.game.modo = 'entreno'; S.game.draftModo = 'libre';
  S.game.players.get('host').colorIdx = 1;
  S.game.start();
  startAuthority();
}
function startEquipos(tam) {
  const name = ($('in-name').value.trim() || 'Jugador');
  lsSet('lola-nombre', name);
  S.mode = 'local';
  S.game = new Game(); S.game.hostId = 'host'; S.myId = 'host';
  S.game.addPlayer('host', name);
  const eq = { host: 'A' };
  const nombres = tam === 1 ? ['Bot Rival'] : tam === 2 ? ['Bot Aliado', 'Bot Rival 1', 'Bot Rival 2'] : [...Array.from({ length: tam - 1 }, (_, i) => 'Bot Aliado ' + (i + 1)), ...Array.from({ length: tam }, (_, i) => 'Bot Rival ' + (i + 1))];   // Seba (05-12): hasta 5v5
  nombres.forEach((nm, i) => {
    const id = 'bot-' + (++S.botN);
    S.game.addPlayer(id, nm, true);
    eq[id] = i < tam - 1 ? 'A' : 'B';
  });
  S.phase = null;
  S.game.draftModo = S.draftModo;   // Seba (29-10): draft libre o con baneos
  S.game.competitivo = S.compBots === 'comp'; S.game.rolesSala = null;   // Seba (12-12): Casual o Competitivo (salas y Jugar con bots)
  S.game.startEquipos(eq, ['volcan', 'cumbre', 'santuario', 'fortaleza', 'mina'].includes(S.mapaArena) ? S.mapaArena : null);   // Seba (13-11): mapa elegido en el menú
  startAuthority();
}

function leave() {
  clearInterval(S.tickTimer);
  S.host?.close();
  S.client?.close();
  Object.assign(S, { mode: null, game: null, host: null, client: null, code: null, meta: null, myId: null, phase: null, predPos: null });
  S.metaById = new Map();
  S.buf.clear();
  controls.setEnabled(false);
  $('zone').classList.add('hidden');
  showScreen('scr-home');
}

// ------------------------------------------------------------ online: crear sala / unirse
function loading(on, txt) {
  $('loading').classList.toggle('hidden', !on);
  if (txt) $('loading-txt').textContent = txt;
}
function getName() {
  const n = $('in-name').value.trim() || 'Jugador';
  lsSet('lola-nombre', n);
  return n;
}

async function createRoom() {
  const name = getName();
  loading(true, 'Creando sala…');
  const host = new HostSession({
    onJoin: (peerId, nm) => { const err = S.game.addPlayer(peerId, nm); if (!err) asignarEquipos(); return err; },
    onMessage: handleRemote,
    onLeave: (peerId) => {
      const p = S.game.players.get(peerId);
      S.game.removePlayer(peerId);
      asignarEquipos();
      if (p) toast(`${p.name} salió de la sala`);
    },
    onError: (txt) => toast(txt),
  });
  try { await host.open(); } catch (e) { loading(false); toast(e.message); return; }
  loading(false);
  S.mode = 'host'; S.host = host; S.code = host.code;
  S.game = new Game(); S.game.hostId = 'host'; S.myId = 'host';
  S.game.sala = { modo: '2v2', equipos: {}, draft: S.draftModo, mapa: S.mapaArena };
  S.game.addPlayer('host', name);
  asignarEquipos();
  S.phase = null;
  startAuthority();
  keepAwake();
}

async function joinRoom() {
  const code = $('in-code').value.trim().toUpperCase();
  if (code.length !== 4) { toast('El código tiene 4 letras'); return; }
  const name = getName();
  loading(true, 'Entrando a la sala…');
  const client = new ClientSession({
    onMessage: (msg) => {
      if (msg.t === 's') S.buf.push(msg, performance.now());
      else if (msg.t === 'm') applyMeta(msg);
      else if (msg.t === 'err') toast(msg.text);
    },
    onClose: (txt) => { leave(); toast(txt); },
  });
  try {
    const w = await client.connect(code, name);
    S.mode = 'client'; S.client = client; S.myId = w.id; S.code = code; S.phase = null;
    keepAwake();
  } catch (e) { toast(e.message); }
  loading(false);
}

// Sala: el anfitrión elige el modo y reparte equipos (azul / rojo)
function asignarEquipos() {
  const g = S.game;
  if (!g || !g.sala) return;
  const eq = g.sala.equipos;
  for (const id of Object.keys(eq)) if (!g.players.has(id)) delete eq[id];
  for (const p of g.players.values()) {
    if (eq[p.id]) continue;
    const a = Object.values(eq).filter(x => x === 'A').length, b = Object.values(eq).filter(x => x === 'B').length;
    eq[p.id] = a <= b ? 'A' : 'B';
  }
  g.metaDirty = true;
}

function addBot() {
  const g = S.game;
  const id = 'bot-' + (++S.botN);
  const usados = new Set([...g.players.values()].map(p => p.name));
  const nombre = NOMBRES_BOT.find(n => !usados.has(n)) || ('Bot ' + S.botN);
  const err = g.addPlayer(id, nombre, true);
  if (err) toast(err);
  asignarEquipos();
}

const NOMBRE_MODO = { '1v1': '1v1', '2v2': '2v2', '3v3': '3v3', '5v5': '5v5', ffa: 'Todos contra todos', entreno: 'Arena de entrenamiento' };
// Seba (05-12): miniatura del mapa (global: la usan el panel de bots y la sala)
const MINIATURAS = {};
function miniatura(m) {   // mapa en chico, hecho una sola vez con el mismo generador del juego
  if (!MINIATURAS[m]) {
    try {
      usarMapa(['volcan', 'cumbre', 'santuario', 'fortaleza', 'mina'].includes(m) ? m : null);
      const A = m === 'volcan' ? generarVolcan() : m === 'cumbre' ? generarCumbre() : m === 'santuario' ? generarSantuario() : m === 'fortaleza' ? generarFortaleza() : m === 'mina' ? generarMina() : generarArena(), c = document.createElement('canvas'); c.width = c.height = 76;
      const R = (CONFIG.RADIO_ARENA * ESC + 30) * 2, cg = c.getContext('2d'); cg.imageSmoothingEnabled = true;
      cg.drawImage(A.canvas, A.C - R / 2, A.C - R / 2, R, R, 0, 0, 76, 76);
      MINIATURAS[m] = c;
    } catch (e) { MINIATURAS[m] = document.createElement('canvas'); }
    finally { usarMapa(S.meta && S.meta.mapa ? S.meta.mapa : null); }
  }
  const c = document.createElement('canvas'); c.width = c.height = 76; c.getContext('2d').drawImage(MINIATURAS[m], 0, 0);
  return c;
}
// Seba (05-12): selector por pasos. Primero el modo de juego (Duelo o Captura la bandera; en la sala también la Arena),
// después los mapas de ese modo, los equipos y el draft. st = { modo: '1v1'…'5v5' | 'ffa' | 'entreno', mapa, draft }.
const JUEGOS = {
  duelo: { nom: 'Duelo', mapas: ['claro', 'volcan'], equipos: ['1v1', '2v2', '3v3', '5v5', 'ffa'] },
  bandera: { nom: 'Captura la bandera', mapas: ['cumbre', 'santuario'], equipos: ['3v3', '5v5'] },   // Seba (13-12): Santuario (altares) es otro mapa de este modo
  asedio: { nom: 'Asedio', mapas: ['fortaleza', 'mina'], equipos: ['3v3', '5v5'] },   // Seba (17-12): romper la caja rival (reemplaza a Atraco)
  entreno: { nom: 'Arena', mapas: [], equipos: [] },
};
const juegoDe = (st) => st.modo === 'entreno' ? 'entreno' : st.mapa === 'cumbre' || st.mapa === 'santuario' ? 'bandera' : esAsedio(st.mapa) ? 'asedio' : 'duelo';
// Lleva un estado a uno válido (al cambiar de modo de juego o de mapa)
function normalizarSel(st, juego) {
  const J = JUEGOS[juego];
  if (juego === 'entreno') return { ...st, modo: 'entreno' };
  let { modo, mapa, draft } = st;
  if (!J.mapas.includes(mapa)) mapa = J.mapas[0];
  if (!J.equipos.includes(modo)) modo = juego === 'bandera' || juego === 'asedio' ? '3v3' : '2v2';
  if (modo === 'ffa' && mapa !== 'claro') modo = '2v2';   // todos contra todos se juega en el Claro
  return { modo, mapa, draft: draft || 'libre', ...(st.comp !== undefined ? { comp: st.comp } : {}) };
}
function pintarSelector(cont, st, editable, conArena, cambiar) {
  const juego = juegoDe(st), J = JUEGOS[juego];
  const op = (cls, on, txt, dato, dis) => `<button class="sel-op ${cls}${on ? ' on' : ''}" data-k="${dato}" aria-pressed="${on}"${!editable || dis ? ' disabled' : ''}>${txt}</button>`;
  const paso = (n, t, html) => `<div class="sel-paso sp-p${n}"><div class="sel-t"><i>${n}</i>${t}</div><div class="sel-fila">${html}</div></div>`;
  let html = paso(1, 'Modo de juego', Object.entries(JUEGOS).filter(([k]) => k !== 'entreno' || conArena).map(([k, v]) => op('juego', k === juego, v.nom, 'j:' + k)).join(''));
  if (juego !== 'entreno') {
    html += paso(2, 'Mapa', J.mapas.map(m => op('mapa', m === st.mapa, `<span class="mm" data-m="${m}"></span>${NOMBRE_MAPA[m]}`, 'm:' + m)).join(''));
    html += paso(3, 'Equipos', J.equipos.map(e => op('chico', e === st.modo, e === 'ffa' ? 'Todos' : e, 'e:' + e, e === 'ffa' && st.mapa !== 'claro')).join(''));
    if (st.modo !== 'ffa') html += paso(4, 'Draft', op('chico', st.draft !== 'ban', 'Libre', 'd:libre') + op('chico', st.draft === 'ban', 'Con baneos', 'd:ban'));
    if (st.modo !== 'ffa' && st.comp !== undefined) html += paso(5, 'Partida', op('chico', st.comp !== 'comp', 'Casual', 'c:casual') + op('chico', st.comp === 'comp', 'Competitivo', 'c:comp'));   // Seba (12-12): salas y Jugar con bots
  }
  cont.innerHTML = html;
  cont.querySelectorAll('.mm').forEach(sp => sp.replaceWith(miniatura(sp.dataset.m)));
  cont.querySelectorAll('.sel-op').forEach(b => { b.onclick = () => {
    const [k, v] = b.dataset.k.split(':');
    let n = { ...st };
    if (k === 'j') n = normalizarSel(v === 'entreno' ? n : { ...n, modo: n.modo === 'entreno' ? '' : n.modo, mapa: v === 'bandera' ? 'cumbre' : v === 'asedio' ? 'fortaleza' : (n.mapa === 'cumbre' || n.mapa === 'santuario' || esAsedio(n.mapa) ? 'claro' : n.mapa) }, v);
    if (k === 'm') n = normalizarSel({ ...n, mapa: v }, juegoDe({ ...n, mapa: v }));
    if (k === 'e') n.modo = v;
    if (k === 'd') n.draft = v;
    if (k === 'c') n.comp = v;
    cambiar(n);
  }; });
}

function faltaParaEmpezar(m) {
  const n = m.players.length, sala = m.sala || { modo: 'ffa', equipos: {} };
  if (sala.modo === 'entreno') return n > CONFIG.MAX_FFA ? `Sobran ${n - CONFIG.MAX_FFA} para la arena (máximo ${CONFIG.MAX_FFA})` : null;   // Seba (09-11): la arena se puede abrir solo
  if (sala.modo === 'ffa') return n < 2 ? 'Faltan jugadores (mínimo 2)' : n > CONFIG.MAX_FFA ? `Sobran ${n - CONFIG.MAX_FFA} para todos contra todos (máximo ${CONFIG.MAX_FFA})` : null;
  const tam = sala.modo === '1v1' ? 1 : sala.modo === '3v3' ? 3 : sala.modo === '5v5' ? 5 : 2;
  const a = m.players.filter(p => sala.equipos[p.id] === 'A').length, b = m.players.filter(p => sala.equipos[p.id] === 'B').length;
  if (n < tam * 2) return `Faltan ${tam * 2 - n} jugador${tam * 2 - n > 1 ? 'es' : ''} o bots`;
  if (n > tam * 2) return `Sobran ${n - tam * 2} para ${sala.modo}`;
  if (a !== tam || b !== tam) return 'Equipos disparejos: toca a un jugador para cambiarlo de equipo';
  if (ROLES_EN_SALA && sala.comp === 'comp') {   // Seba (12-12): en competitivo cada uno define sus roles y el equipo tiene que poder cubrir uno distinto por jugador
    const roles = sala.roles || {}, sin = m.players.find(p => !p.bot && !(roles[p.id] && roles[p.id].length === 2));
    if (sin) return `Falta que ${sin.id === S.myId ? 'elijas tus roles' : sin.name + ' elija sus roles'}`;
    for (const eq of ['A', 'B']) {
      const l = m.players.filter(p => sala.equipos[p.id] === eq).map(p => roles[p.id] || ROLES_CAT);
      if (!hayAsignacionRoles(l, [])) return `Equipo ${eq === 'A' ? 'Azul' : 'Rojo'}: faltan roles distintos`;
    }
  }
  return null;
}
// Seba (12-12): rol principal y secundario de un jugador en la sala competitiva (lo guarda el anfitrión)
function ponerRol(id, v) {
  const g = S.game;
  if (!g || !g.sala || g.phase !== 'lobby') return null;
  if (!Array.isArray(v) || v.length !== 2 || v[0] === v[1] || !v.every(r => ROLES_CAT.includes(r))) return 'Elige un rol principal y uno secundario distintos';
  g.sala.roles = { ...(g.sala.roles || {}), [id]: [v[0], v[1]] };
  g.metaDirty = true;
  return null;
}
// Los bots completan los roles que les faltan a sus equipos (solo el anfitrión)
function rolesBots() {
  const g = S.game, sala = g && g.sala;
  if (!sala || sala.comp !== 'comp') return;
  const roles = { ...(sala.roles || {}) }; let cambio = false;
  for (const eq of ['A', 'B']) {
    const js = [...g.players.values()].filter(p => sala.equipos[p.id] === eq), bots = js.filter(p => p.bot);
    if (!bots.length) continue;
    const ok = hayAsignacionRoles(js.map(p => roles[p.id] || ROLES_CAT), []) && bots.every(b => roles[b.id]);
    if (ok) continue;
    const cub = new Set(js.filter(p => !p.bot).flatMap(p => roles[p.id] ? [roles[p.id][0]] : []));
    const libres = ROLES_CAT.filter(r => !cub.has(r));
    bots.forEach((b, i) => { const r1 = libres[i % libres.length] || ROLES_CAT[i % 5], r2 = libres[(i + 1) % libres.length] !== r1 ? libres[(i + 1) % libres.length] : ROLES_CAT.find(r => r !== r1); roles[b.id] = [r1, r2]; });
    cambio = true;
  }
  if (cambio) { sala.roles = roles; g.metaDirty = true; }
}
const ICONOS_ROL = {   // íconos de los roles (se dibujan una vez y quedan como imagen)
  dano:    ['......4', '.....43', '....43.', '.O.43..', '..O3...', '.wO.O..', 'w......'],
  tanque:  ['.kkkkk.', 'k33433k', 'k34443k', 'k33433k', '.k343k.', '..k3k..', '...k...'],
  soporte: ['..kkk..', '..kGk..', 'kkkGkkk', 'kGGGGGk', 'kkkGkkk', '..kGk..', '..kkk..'],
  zona:    ['..kkk..', '.kJJJk.', 'kJkkkJk', 'kJkukJk', 'kJkkkJk', '.kJJJk.', '..kkk..'],
  combate: ['3.....3', '.3...3.', '..3.3..', '...3...', '..O.O..', '.w...w.', 'w.....w'],
};
const _iconoRol = {};
function iconoRol(r) { return _iconoRol[r] || (_iconoRol[r] = aURL(spriteSimple(ICONOS_ROL[r]), 2)); }
function abrirRoles(actual) {   // selector de rol principal y secundario
  let v = actual ? [...actual] : [null, null];
  let caja = $('rol-pick');
  if (!caja) { caja = document.createElement('div'); caja.id = 'rol-pick'; document.body.appendChild(caja); }
  const pinta = () => {
    const fila = (i, t) => `<div class="rp-t">${t}</div><div class="rp-f">` + ROLES_CAT.map(r => `<button class="btn rp-o${v[i] === r ? ' on' : ''}" data-i="${i}" data-r="${r}"${i === 1 && v[0] === r ? ' disabled' : ''}><img alt="" src="${iconoRol(r)}">${NOM_CATEGORIA[r]}</button>`).join('') + '</div>';
    caja.innerHTML = `<div class="rp-caja">${fila(0, 'Rol principal')}${fila(1, 'Rol secundario')}<div class="rp-acc"><button class="btn rp-x">Cancelar</button><button class="btn rp-ok gold"${v[0] && v[1] ? '' : ' disabled'}>Listo</button></div></div>`;
    caja.querySelectorAll('.rp-o').forEach(b => { b.onclick = () => { const i = +b.dataset.i; v[i] = b.dataset.r; if (i === 0 && v[1] === v[0]) v[1] = null; pinta(); }; });
    caja.querySelector('.rp-x').onclick = () => caja.remove();
    caja.querySelector('.rp-ok').onclick = () => { act({ t: 'rol', v }); caja.remove(); };
  };
  pinta();
}

function renderLobby() {
  const m = S.meta;
  if (!m) return;
  const sala = m.sala || { modo: 'ffa', equipos: {} };
  $('lobby-lbl').textContent = 'Código de sala';
  $('lobby-code').textContent = S.code || '····';
  $('b-share').classList.remove('hidden');
  const conEquipos = sala.modo !== 'ffa' && sala.modo !== 'entreno';
  const ul = $('lobby-list');
  ul.innerHTML = '';
  const cupos = Math.max(m.players.length, conEquipos ? parseInt(sala.modo, 10) * 2 || 4 : sala.modo === 'ffa' || sala.modo === 'entreno' ? CONFIG.MAX_FFA : CONFIG.MAX_JUGADORES);
  for (let i = 0; i < cupos; i++) {
    const p = m.players[i];
    const li = document.createElement('li');
    if (!p) { li.className = 'empty'; li.textContent = 'Libre'; ul.appendChild(li); continue; }
    const eq = sala.equipos[p.id];
    const tag = p.id === m.hostId ? 'Anfitrión' : p.bot ? 'Bot' : '';
    if (conEquipos) li.style.gridColumn = eq === 'A' ? 1 : 2;   // azules a la izquierda, rojos a la derecha
    li.className = conEquipos ? (eq === 'A' ? 'eq-a' : 'eq-b') : '';
    li.innerHTML = `${conEquipos ? `<span class="eqtag">${eq === 'A' ? 'AZUL' : 'ROJO'}</span>` : ''}<span class="lnom">${esc(p.name)}${p.id === S.myId ? ' (tú)' : ''}</span><span class="tagc${p.bot && isAuth() ? ' hidden' : ''}">${tag}</span>`;
    if (isAuth() && conEquipos) {
      li.style.cursor = 'pointer';
      li.title = 'Cambiar de equipo';
      li.onclick = () => { S.game.sala.equipos[p.id] = eq === 'A' ? 'B' : 'A'; S.game.metaDirty = true; };
    }
    if (ROLES_EN_SALA && sala.comp === 'comp' && conEquipos) {   // Seba (12-12): botón café de roles a la derecha del nombre
      const r = (sala.roles || {})[p.id], b = document.createElement('button');
      b.className = 'rolbtn' + (r ? '' : ' falta');
      b.innerHTML = r ? `<img alt="" src="${iconoRol(r[0])}"><img class="sec" alt="" src="${iconoRol(r[1])}">` : '?';
      b.title = r ? `Roles: ${NOM_CATEGORIA[r[0]]} y ${NOM_CATEGORIA[r[1]]}` : 'Elegir roles';
      b.disabled = p.id !== S.myId;
      b.onclick = (e) => { e.stopPropagation(); abrirRoles(r); };
      li.appendChild(b);
    }
    if (isAuth() && p.bot) {
      const x = document.createElement('button');
      x.className = 'x'; x.textContent = 'X'; x.title = 'Quitar bot';
      x.onclick = (e) => { e.stopPropagation(); S.game.removePlayer(p.id); asignarEquipos(); };
      li.appendChild(x);
    }
    ul.appendChild(li);
  }
  // Seba (05-12): desplegables (solo el anfitrión los cambia)
  const clave = [sala.modo, sala.mapa, sala.draft, sala.comp, isAuth()].join();
  if ($('sel-sala').dataset.k !== clave) {   // se repinta solo si cambió algo
    $('sel-sala').dataset.k = clave;
    pintarSelector($('sel-sala'), { modo: sala.modo, mapa: sala.mapa || 'claro', draft: sala.draft || 'libre', comp: sala.comp || 'casual' }, isAuth(), true, (n) => {
      if (!isAuth() || !S.game.sala) return;
      S.game.sala.modo = n.modo; S.game.sala.mapa = n.mapa; S.game.sala.draft = n.draft; S.game.sala.comp = n.comp || 'casual'; S.game.metaDirty = true;
    });
  }
  $('lobby-host').classList.toggle('hidden', !isAuth());
  $('lobby-wait').classList.toggle('hidden', isAuth());
  $('b-addbot').disabled = m.players.length >= CONFIG.MAX_JUGADORES;
  if (ROLES_EN_SALA && isAuth()) rolesBots();
  const falta = faltaParaEmpezar(m);
  $('b-start').disabled = !!falta;
  $('b-start').textContent = falta || 'Empezar partida';
}

function empezarSala() {
  const g = S.game;
  if (!g || !isAuth()) return;
  const falta = faltaParaEmpezar(g.meta());
  g.metaDirty = true;
  if (falta) { toast(falta); return; }
  if (g.sala.modo === 'entreno') { g.modo = 'entreno'; g.equipos = null; [...g.players.values()].forEach((p, i) => { p.colorIdx = i; }); g.start(); }
  else if (g.sala.modo === 'ffa') { g.modo = 'pvp'; g.equipos = null; [...g.players.values()].forEach((p, i) => { p.colorIdx = i; }); g.start(); }
  g.competitivo = g.sala.modo !== 'entreno' && g.sala.modo !== 'ffa' && g.sala.comp === 'comp';   // Seba (12-12)
  g.rolesSala = ROLES_EN_SALA && g.competitivo ? { ...(g.sala.roles || {}) } : null;   // Seba (12-12): roles de cada jugador
  if (g.sala.modo !== 'entreno' && g.sala.modo !== 'ffa') { g.draftModo = g.sala.draft || 'libre'; g.startEquipos({ ...g.sala.equipos }, ['volcan', 'cumbre', 'santuario', 'fortaleza', 'mina'].includes(g.sala.mapa) ? g.sala.mapa : null); }
}

async function share() {
  const q = new URLSearchParams(location.search);
  q.set('sala', S.code);
  const link = location.origin + location.pathname + '?' + q.toString();
  const text = `¡Únete a mi sala de TREELINE! Código: ${S.code}`;
  try { if (navigator.share) { await navigator.share({ title: 'TREELINE', text, url: link }); return; } }
  catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(link); toast('Enlace copiado', true); }
  catch (e) { toast('Código: ' + S.code, true); }
}

// Pantalla encendida mientras juegas (celular)
let wakeLock = null;
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } }
  catch (e) { /* no disponible */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.mode) keepAwake(); });

// Predicción del propio movimiento en el invitado (para que moverse no se sienta con retraso)
function predictClient(dt, latest) {
  const me = latest.p.find(p => p[0] === S.myId);
  if (!me || !(me[6] & 1) || latest.ph !== 'combat') { S.base = null; S.hist = []; return null; }
  const st = S.metaById.get(S.myId)?.st;
  if (!st) return null;
  const inp = controls.read();
  let v = st.velocidad;
  if (me[6] & 2048) v = 0;                 // aturdido
  if (me[6] & 32) v *= 0.5;                // lento
  if (me[6] & 4096) v *= 1.3;              // Mayhem
  const dx = inp.mx * v * dt, dy = inp.my * v * dt;
  S.hist.push({ q: S.seq + 1, dx, dy });
  if (S.hist.length > 240) S.hist.splice(0, S.hist.length - 240);
  const clampWall = (p) => {
    const d = Math.hypot(p.x, p.y), wall = CONFIG.RADIO_ARENA - CONFIG.RADIO_JUGADOR;
    if (d > wall) { p.x *= wall / d; p.y *= wall / d; }
  };
  const shown = S.base ? { x: S.base.x + S.off.x, y: S.base.y + S.off.y } : null;
  if (latest !== S.lastSnap || !S.base) {
    S.lastSnap = latest;
    S.hist = S.hist.filter(h => h.q > me[12]);
    const nb = { x: me[1], y: me[2] };
    for (const h of S.hist) { nb.x += h.dx; nb.y += h.dy; }
    clampWall(nb);
    S.base = nb;
    S.off = shown ? { x: shown.x - nb.x, y: shown.y - nb.y } : { x: 0, y: 0 };
  } else {
    S.base.x += dx; S.base.y += dy;
    clampWall(S.base);
  }
  const decay = Math.exp(-dt * 10);
  S.off.x *= decay; S.off.y *= decay;
  if (Math.hypot(S.off.x, S.off.y) > 160) S.off = { x: 0, y: 0 };
  return { x: S.base.x + S.off.x, y: S.base.y + S.off.y };
}

// Envío de controles del invitado: 20 veces por segundo, y al instante si disparó o lanzó algo
function enviarInput(now) {
  const st = controls.read();
  const firma = st.d + ',' + st.s.join(',') + ',' + st.cx;
  if (now - S.lastInputSend < 50 && firma === S.ultEnvio) return;
  S.seq++;
  S.client.send({ t: 'in', mx: st.mx, my: st.my, atk: false, s: st.s.slice(), sa: st.sa.slice(), sd: st.sd.slice(),
    d: st.d, da: st.da, dd: st.dd, a: st.a, cx: st.cx, q: S.seq });
  S.lastInputSend = now; S.ultEnvio = firma;
}

// ------------------------------------------------------------ inicio
function renderParade() {
  const RD = CONFIG.RENDIMIENTO || {};
  const flecha = (k) => RD.sube?.includes(k) ? ['sube', 'Mejorado en ' + RD.parche] : RD.baja?.includes(k) ? ['baja', 'Debilitado en ' + RD.parche] : RD.igual?.includes(k) ? ['igual', 'Cambios en ' + RD.parche + ' (sin subir ni bajar)'] : null;
  $('parade').innerHTML = Object.keys(HEROES).map((k, i) => { const f = flecha(k);   // Seba (09-11): flecha de rendimiento según el último parche
    return `<span class="pr-h" title="${HEROES[k].nombre}${f ? ' · ' + f[1] : ''}"><img alt="${HEROES[k].nombre}" src="${retratoHeroe(k, i, 2)}">${f ? `<i class="rend ${f[0]}"></i>` : ''}</span>`; }).join('');
}

// ------------------------------------------------------------ fichas de héroe (draft y mejoras)
// Seba (10-12, desde lola_123): íconos en la ficha para que se entienda cada número (se dibujan una vez y quedan como imagen)
const ICONOS_STAT = {
  vida:      ['.RR.RR.', 'ReRRRRR', 'RRRRRRR', 'RRRRRRr', '.RRRRr.', '..RRr..', '...r...'],
  dano:      ['......4', '.....43', '....43.', '.O.43..', '..O3...', '.wO.O..', 'w......'],
  recarga:   ['wwwwwww', '.qyyyq.', '..qyq..', '...y...', '..qyq..', '.qyyyq.', 'wwwwwww'],
  velocidad: ['...WW..', '...WW..', '...WW..', 'F..WWW.', '.F.WWWW', 'F..mmmm', '.......'],
  melee:     ['3.....3', '.3...3.', '..3.3..', '...3...', '..O.O..', '.w...w.', 'w.....w'],
  distancia: ['....ww...', '...4..w..', '...4...w.', 'OOOOOOOOy', '...4...w.', '...4..w..', '....ww...'],   // arco con flecha
};
const _iconoStat = {};
function iconoStat(k) { return _iconoStat[k] || (_iconoStat[k] = aURL(spriteSimple(ICONOS_STAT[k]), 2)); }
function statsHtml(h) {
  const c = (ic, v, n, cls = '') => `<div class="${cls}"><img alt="" src="${iconoStat(ic)}"><span><b>${v}</b><small>${n}</small></span></div>`;
  const melee = h.ataque.tipo === 'melee';
  return `<div class="hst">${c('vida', h.vida, 'Vida')}${c('dano', h.dano, 'Daño')}${c('recarga', fmt(h.recarga) + ' s', 'Recarga')}
    ${c('velocidad', h.velocidad, 'Velocidad')}${c(melee ? 'melee' : 'distancia', melee ? 'Melee' : 'Distancia', 'Rango', 'rango')}</div>`;
}

// Seba (29-10): draft con baneos — turno actual, cuál es mi equipo y qué puedo hacer
function estadoBan() {
  const d = S.meta && S.meta.draft;
  if (!d) return null;
  const miEq = S.meta.equipos ? S.meta.equipos[S.myId] : null;
  const t = d.turnos[d.paso];
  const me = S.metaById.get(S.myId);
  const tr = t ? { eq: t[0], acc: t[1] } : null;
  return { d, miEq, tr, puedoBanear: !!tr && tr.acc === 'ban' && tr.eq === miEq, puedoElegir: !!tr && tr.acc === 'pick' && tr.eq === miEq && !!me && !me.build.heroe };
}
const NOM_EQ = { A: 'AZUL', B: 'ROJO' };

function renderDraft() {
  const me = S.metaById.get(S.myId);
  if (!me) return;
  if (S.ordenCompPend) { S.ordenCompPend = false; if (S.meta.comp) { S.ordenHeroes = 'cat'; const bo = $('b-orden'); if (bo) bo.textContent = textoOrden(); } }   // Seba (13-12): en Competitivo los picks parten ordenados por categoría
  const duenos = new Map(S.meta.players.filter(p => p.build.heroe).map(p => [p.build.heroe, p]));
  const EB = estadoBan();
  const baneados = new Map((S.meta.bans || []).map(b => [b.heroe, b.eq]));
  $('dr-turnos').classList.toggle('hidden', !EB);
  $('dr-bans').classList.toggle('hidden', !baneados.size || !!S.meta.equipos);   // V9.8: con equipos, los bans van en la columna de cada equipo
  document.querySelector('#scr-draft .draft-head h2').textContent = EB && EB.tr ? (EB.tr.eq === EB.miEq ? (EB.tr.acc === 'ban' ? '¡Tu equipo banea!' : EB.puedoElegir ? '¡Elige tu héroe!' : 'Tu aliado elige') : `${NOM_EQ[EB.tr.eq]} ${EB.tr.acc === 'ban' ? 'banea' : 'elige'}…`) : 'Elige tu héroe';
  if (EB) {   // V9.8: fichas de turno; un ban hecho muestra el retrato baneado, un pick hecho un ✓
    const nB = { A: 0, B: 0 }, bansEq = { A: (S.meta.bans || []).filter(b => b.eq === 'A'), B: (S.meta.bans || []).filter(b => b.eq === 'B') };
    $('dr-turnos').innerHTML = EB.d.turnos.map(([eq, acc], i) => {
      const hecho = i < EB.d.paso, ahora = i === EB.d.paso, bn = acc === 'ban' ? bansEq[eq][nB[eq]++] : null;
      const dentro = hecho && bn ? `<img alt="" src="${retratoHeroe(bn.heroe, 0, 2)}">` : `<b>${acc === 'ban' ? '✕' : hecho ? '✓' : i + 1}</b>`;
      return `<span class="dt ${eq === 'A' ? 'az' : 'ro'} ${acc}${ahora ? ' ahora' : hecho ? ' hecho' : ''}" title="${NOM_EQ[eq]} ${acc === 'ban' ? 'banea' : 'elige'}">${dentro}<small>${acc === 'ban' ? 'BAN' : 'PICK'}</small></span>`;
    }).join('');
  }
  // Seba (07-12): todos eligieron — se muestran los picks unos segundos y se preparan los sprites
  $('scr-draft').classList.toggle('listo', !!S.meta.listo);
  if (S.meta.listo) {
    document.querySelector('#scr-draft .draft-head h2').textContent = '¡Todos eligieron! La partida empieza…';
    cerrarDrModal();
    if (!S.precargado) {
      S.precargado = true;
      for (const p of S.meta.players) {
        if (!p.build.heroe || !HEROES[p.build.heroe]) continue;
        try { const lk = lookDe(p.build, p.colorIdx); personaje(lk, 0); personaje(lk, 1); } catch (e) {}
        const eq = S.meta.equipos ? (S.meta.equipos[p.id] === 'A' ? 1 : 0) : p.colorIdx;
        try { imgCara(p.build.heroe, eq, 2); imgCara(p.build.heroe, p.colorIdx, 2); } catch (e) {}
      }
    }
  } else S.precargado = false;
  // Seba (29-10): lo elegido, bien visible — dos columnas (Azul / Rojo) con un casillero por jugador
  const eqs = S.meta.equipos;
  $('dr-picks').classList.remove('hidden');
  if (!eqs) $('dr-picks').innerHTML = '<div class="dp-col todos"><div class="dp-t">Jugadores</div><div class="dp-fila">' + S.meta.players.map(p => { const h = p.build.heroe ? HEROES[p.build.heroe] : null; return `<div ${h ? `data-h="${p.build.heroe}" role="button" tabindex="0" ` : ''}class="dp-slot${h ? ' lleno' : ''}${p.id === S.myId ? ' yo' : ''}">${h ? `<img alt="" src="${retratoHeroe(p.build.heroe, p.colorIdx, 3)}">` : '<span class="dp-q">?</span>'}<div class="dp-n"><b>${h ? esc(h.nombre) : 'Sin elegir'}</b><small>${esc(p.name)}${p.id === S.myId ? ' (tú)' : ''}</small></div></div>`; }).join('') + '</div></div>';
  if (eqs) {
    const col = (eq) => {
      const js = S.meta.players.filter(p => eqs[p.id] === eq);
      const turnoAqui = EB && EB.tr && EB.tr.acc === 'pick' && EB.tr.eq === eq;
      let marcado = false;
      return `<div class="dp-col ${eq === 'A' ? 'az' : 'ro'}"><div class="dp-t">${NOM_EQ[eq]}${eq === EB?.miEq || (!EB && eqs[S.myId] === eq) ? ' · tu equipo' : ''}</div><div class="dp-fila">` + js.map(p => {
        const h = p.build.heroe ? HEROES[p.build.heroe] : null;
        const toca = !h && turnoAqui && !marcado; if (toca) marcado = true;
        return `<div ${h ? `data-h="${p.build.heroe}" role="button" tabindex="0" title="Ver ficha de ${esc(h.nombre)}" ` : ''}class="dp-slot${h ? ' lleno' : ''}${toca ? ' toca' : ''}${p.id === S.myId ? ' yo' : ''}">${h ? `<img alt="" src="${retratoHeroe(p.build.heroe, p.colorIdx, 3)}">` : '<span class="dp-q">?</span>'}<div class="dp-n"><b>${h ? esc(h.nombre) : toca ? 'Eligiendo…' : 'Sin elegir'}</b><small>${esc(p.name)}${p.id === S.myId ? ' (tú)' : ''}</small></div></div>`;
      }).join('') + '</div>' + ((S.meta.bans || []).some(b => b.eq === eq) ? '<div class="dp-bans"><span>BANS</span>' + S.meta.bans.filter(b => b.eq === eq).map(b => `<span data-h="${b.heroe}" role="button" tabindex="0" class="db" title="${esc(HEROES[b.heroe]?.nombre || b.heroe)}"><img alt="${esc(HEROES[b.heroe]?.nombre || b.heroe)}" src="${retratoHeroe(b.heroe, 0, 2)}"></span>`).join('') + '</div>' : '') + '</div>';
    };
    $('dr-picks').innerHTML = col('A') + '<div class="dp-vs">VS</div>' + col('B');
  }
  // Aviso grande cuando alguien elige o banea
  const firma = S.meta.players.map(p => p.build.heroe || '').join(',') + '|' + (S.meta.bans || []).length;
  if (S.ultFirmaDraft !== undefined && firma !== S.ultFirmaDraft) {
    const nuevo = S.meta.players.find(p => p.build.heroe && !(S.ultPicks || {})[p.id]);
    const nb = (S.meta.bans || []).length > (S.ultNBans || 0) ? S.meta.bans[S.meta.bans.length - 1] : null;
    const txt = nuevo ? `${esc(nuevo.name)} elige <b>${esc(HEROES[nuevo.build.heroe].nombre)}</b>` : nb ? `${NOM_EQ[nb.eq]} banea <b>${esc(HEROES[nb.heroe].nombre)}</b>` : '';
    const img = nuevo ? retratoHeroe(nuevo.build.heroe, nuevo.colorIdx, 4) : nb ? retratoHeroe(nb.heroe, 0, 4) : null;
    if (txt) {
      const f = $('dr-flash');
      const eq = nuevo ? (eqs ? eqs[nuevo.id] : null) : nb.eq;
      f.className = 'dr-flash ' + (nb && !nuevo ? 'ban ' : '') + (eq === 'A' ? 'az' : eq === 'B' ? 'ro' : '');
      f.innerHTML = `<img alt="" src="${img}"><span>${txt}</span>`;
      clearTimeout(S.flashT); S.flashT = setTimeout(() => f.classList.add('hidden'), 1800);
    }
  }
  S.ultFirmaDraft = firma; S.ultPicks = Object.fromEntries(S.meta.players.filter(p => p.build.heroe).map(p => [p.id, 1])); S.ultNBans = (S.meta.bans || []).length;
  if (baneados.size) $('dr-bans').innerHTML = '<span class="db-t">Baneados</span>' + [...baneados].map(([k, eq]) => `<span data-h="${k}" role="button" tabindex="0" class="db ${eq === 'A' ? 'az' : 'ro'}" title="${esc(HEROES[k]?.nombre || k)}"><img alt="${esc(HEROES[k]?.nombre || k)}" src="${retratoHeroe(k, 0, 2)}"></span>`).join('');
  // Seba (30-10): una sola pantalla. Izquierda: retratos por casa (como el roster de Dota 2). Derecha: la ficha del héroe tocado
  // y el botón para fijar el pick (o banear). Abajo: los jugadores.
  const ac0 = (k) => accionDraft(HEROES[k]);
  if (!S.verDraft || !HEROES[S.verDraft]) S.verDraft = me.build.heroe || Object.keys(HEROES).find(k => !duenos.has(k) && !baneados.has(k)) || Object.keys(HEROES)[0];
  if (me.build.heroe && S.verDraftPick !== me.build.heroe) { S.verDraft = me.build.heroe; S.verDraftPick = me.build.heroe; }
  $('dr-roster').innerHTML = gruposHeroes().map(gr => {   // Seba (12-12): por casa o por categoría
    const hs = gr.hs;
    return `<div class="ro-casa ${gr.cls}" style="--n:${hs.length}"><div class="ro-t">${gr.icono ? `<img alt="" src="${gr.icono}">` : ''}${esc(gr.nombre)}</div><div class="ro-fila">` + hs.map(k => {
      const d = duenos.get(k), bn = baneados.get(k);
      const cls = (k === S.verDraft ? ' ver' : '') + (d ? (d.id === S.myId ? ' mio' : ' tomado') : bn ? ' baneado' : '') + (!d && !bn && ac0(k).off && motivoCompetitivo(k, ac0(k).ban ? 'ban' : 'pick') ? ' bloq' : '');
      const marca = d ? `<i class="ro-m ${eqs ? (eqs[d.id] === 'A' ? 'az' : 'ro') : ''}">${d.id === S.myId ? 'TÚ' : esc(d.name.slice(0, 6))}</i>` : '';
      return `<button class="ro-h${cls}" data-h="${k}" title="${esc(HEROES[k].nombre)}" aria-label="${esc(HEROES[k].nombre)}" aria-pressed="${k === S.verDraft}"><img alt="" src="${retratoHeroe(k, d ? d.colorIdx : me.colorIdx, 2)}">${marca}</button>`;   // V9.8: solo el retrato
    }).join('') + '</div></div>';
  }).join('');
  // Ficha (solo se reconstruye si cambia el héroe que miras: así no se pierde lo que estabas leyendo)
  const kv = S.verDraft;
  const dkv = duenos.get(kv), skinVer = (dkv ? dkv.build.skin : skinElegida(kv)) || 'base';   // Seba (07-12): skin que se está mirando
  if ($('dr-card').dataset.h !== kv || $('dr-card').dataset.c !== String(me.colorIdx) || $('dr-card').dataset.s !== skinVer) {
    const mismo = $('dr-card').dataset.h === kv, sc = $('dr-card').scrollTop;
    $('dr-card').innerHTML = fichaHtml(kv, me.colorIdx, false, skinVer);
    $('dr-card').dataset.h = kv; $('dr-card').dataset.c = String(me.colorIdx); $('dr-card').dataset.s = skinVer; $('dr-card').scrollTop = mismo ? sc : 0;
    if (SKINS[kv] && !dkv) botonSkins($('dr-card'), kv, me.colorIdx);   // botoncito «Skins» al lado del retrato
  }
  const dk = duenos.get(kv), bk = baneados.get(kv), ak = ac0(kv);
  for (const lock of [$('dr-lock'), $('drm-lock')]) {
    lock.disabled = !!dk || !!bk || ak.off || !!S.meta.listo;
    lock.classList.toggle('ban', !dk && !bk && ak.ban);
    lock.classList.toggle('gold', !(!dk && !bk && ak.ban));
    lock.dataset.ban = ak.ban ? '1' : '';
    lock.textContent = dk ? (dk.id === S.myId ? `${HEROES[kv].nombre} · Tu héroe` : `Tomado por ${dk.name}`) : bk ? `Baneado por ${NOM_EQ[bk]}` : ak.ban ? `Banear ${HEROES[kv].nombre}` : ak.off ? ak.texto : `Fijar ${HEROES[kv].nombre}`;
  }
  // V9.8: ventana del celular — misma ficha y mismo botón
  if (!$('dr-modal').classList.contains('hidden') && ($('drm-cuerpo').dataset.h !== kv || $('drm-cuerpo').dataset.c !== String(me.colorIdx) || $('drm-cuerpo').dataset.s !== skinVer)) {
    const mismo = $('drm-cuerpo').dataset.h === kv, sc = $('drm-cuerpo').scrollTop;
    $('drm-cuerpo').innerHTML = fichaHtml(kv, me.colorIdx, false, skinVer); $('drm-cuerpo').dataset.h = kv; $('drm-cuerpo').dataset.c = String(me.colorIdx); $('drm-cuerpo').dataset.s = skinVer; $('drm-cuerpo').scrollTop = mismo ? sc : 0;
    if (SKINS[kv] && !dkv) botonSkins($('drm-cuerpo'), kv, me.colorIdx);   // Seba (07-12): también en la ventana del celular
  }
}
const selVentana = () => matchMedia('(max-width: 899px), (hover: none) and (pointer: coarse)').matches;   // V9.8: en celular la ficha va en una ventana
function cerrarDrModal() { $('dr-modal').classList.add('hidden'); $('drm-cuerpo').dataset.h = ''; }

function botonSkins(cont, k, colorIdx, alElegir) {
  const top = cont.querySelector('.fi-top'); if (!top) return;
  const bt = document.createElement('button');
  bt.className = 'btn small fi-skins'; bt.textContent = 'Skins'; bt.onclick = () => abrirSkins(k, colorIdx, alElegir);
  top.appendChild(bt);
}
// Seba (07-12): ventana de skins — muestra las disponibles; al tocar una se elige y se cierra
function abrirSkins(k, colorIdx, alElegir) {
  let ov = $('skin-ov');
  if (!ov) { ov = document.createElement('div'); ov.id = 'skin-ov'; ov.className = 'skin-ov'; document.body.appendChild(ov); ov.onclick = (e) => { if (e.target === ov) ov.hidden = true; }; }
  const sel = skinElegida(k) || 'base';
  ov.innerHTML = `<div class="skin-caja panel"><div class="skin-t">Skins · ${esc(HEROES[k].nombre)}</div><div class="skin-lista">` +
    SKINS[k].map(s => skinLibre(k, s.k) ? `<button class="skin-op${s.k === sel ? ' sel' : ''}" data-sk="${s.k}"><img alt="" src="${retratoHeroe(k, colorIdx, 4, s.k)}"><span>${esc(s.nombre)}</span></button>`
      : `<div class="skin-op bloq"><img alt="" src="${retratoHeroe(k, colorIdx, 4, s.k)}"><span>${esc(s.nombre)}</span><span class="sk-bl">Bloqueada</span></div>`).join('') +
    `</div><button class="btn small skin-x">Cerrar</button></div>`;
  ov.querySelectorAll('.skin-op[data-sk]').forEach(b => { b.onclick = () => { S.skinDraft = Object.assign({}, S.skinDraft, { [k]: b.dataset.sk }); ov.hidden = true; if (alElegir) alElegir(b.dataset.sk); else renderDraft(); }; });
  ov.querySelector('.skin-x').onclick = () => { ov.hidden = true; };
  ov.hidden = false;
}

// ------------------------------------------------------------ ficha detallada y matchups
function textoAtaque(h) {
  const a = h.ataque, carga = `${h.cargas || CONFIG.CARGAS} cargas; cada una se recupera en ${fmt(h.recarga)} s.`;
  if (a.tipo === 'rafaga') return `Ráfaga de ${a.tiros} proyectiles seguidos a distancia ${DIST(a.alcance)}: ${h.dano} de daño cada uno. Si mueves el apuntado durante la ráfaga, se abren en abanico. ${carga}`;
  if (a.tipo === 'escopeta') return `Escopetazo a distancia ${DIST(a.alcance)}: ${a.perdigones} perdigones en abanico, ${fmt(h.dano / a.perdigones)} de daño cada uno (${h.dano} si dan todos). ${carga}`;
  if (a.tipo === 'melee') return `Golpe cuerpo a cuerpo en abanico frente a ti: ${h.dano} de daño. ${carga}`;
  if (a.tipo === 'parabola') return `Bomba que cae donde apuntas, a distancia ${DIST(a.alcance)} (pasa por encima de todo), y explota en un radio pequeño: ${h.dano} de daño. ${carga}`;
  return `Disparo a distancia ${DIST(a.alcance)}: ${h.dano} de daño por impacto. ${carga}`;
}

// Botón de la carta / ficha: banear, elegir o esperar el turno
function motivoCompetitivo(k, acc) {   // Seba (12-12): por qué mi equipo no puede tomar/banear este héroe en competitivo (o null)
  if (!S.meta || !S.meta.comp || !S.meta.equipos) return null;
  const eq = S.meta.equipos[S.myId];
  const al = S.meta.players.filter(p => p.id !== S.myId && S.meta.equipos[p.id] === eq);
  const picks = al.filter(p => p.build.heroe).map(p => p.build.heroe);
  const bans = (S.meta.bans || []).filter(b => b.eq === eq).map(b => b.heroe);
  const rival = S.meta.players.filter(p => S.meta.equipos[p.id] && S.meta.equipos[p.id] !== eq && p.build.heroe).map(p => p.build.heroe);   // Seba (13-12)
  const m = reglaCompetitiva(acc, k, picks, bans, rival);
  if (m || acc !== 'pick' || !S.meta.roles || !S.meta.roles[S.myId]) return m;
  const R = S.meta.roles;
  return reglaRol(k, R[S.myId], al.filter(p => !p.build.heroe && R[p.id]).map(p => R[p.id]), picks.map(h => CATEGORIAS[h]).filter(Boolean));
}
function accionDraft(h) {
  const me = S.metaById.get(S.myId), EB = estadoBan();
  const k = Object.keys(HEROES).find(x => HEROES[x] === h), mc = (acc) => k ? motivoCompetitivo(k, acc) : null;
  if (!EB) { const m = mc('pick'); if (m && !(me && me.build.heroe)) return { ban: false, texto: m, off: true }; }
  else if (EB.puedoBanear) { const m = mc('ban'); if (m) return { ban: true, texto: m, off: true }; }
  else if (EB.puedoElegir) { const m = mc('pick'); if (m) return { ban: false, texto: m, off: true }; }
  if (!EB) return { ban: false, texto: `Elegir ${h.nombre}`, off: !!(me && me.build.heroe) };
  if (EB.puedoBanear) return { ban: true, texto: `Banear ${h.nombre}`, off: false };
  if (EB.puedoElegir) return { ban: false, texto: `Elegir ${h.nombre}`, off: false };
  if (!(me && me.build.heroe)) {   // Seba (13-12): fuera de mi turno igual veo bloqueado lo que mi equipo ya no puede tomar (o banear, si viene un ban nuestro)
    const acc = EB.tr && EB.tr.eq === EB.miEq && EB.tr.acc === 'ban' ? 'ban' : 'pick', m = mc(acc);
    if (m) return { ban: acc === 'ban', texto: m, off: true };
  }
  return { ban: false, texto: me && me.build.heroe ? 'Ya elegiste' : EB.tr ? `Turno de ${NOM_EQ[EB.tr.eq]}` : 'Esperando', off: true };
}

// ------------------------------------------------------------ espectar al morir (Seba 30-10)
// Muerto en combate: la cámara sigue a un aliado vivo (◀ ▶ para cambiar) o se arrastra libre por el mapa.
S.spec = null;
function aliadosVivos(view) {
  const eqs = S.meta && S.meta.modo === 'equipos' ? S.meta.equipos : null;
  return view.players.filter(p => p.id !== S.myId && (p.flags & 1) && (!eqs || eqs[p.id] === eqs[S.myId])).map(p => p.id);
}
function espectar(view, latest) {
  const muerto = !!(view && latest && latest.ph === 'combat' && !view.players.some(p => p.id === S.myId && (p.flags & (1 | 32768))));
  $('spec').classList.toggle('hidden', !muerto);
  if (!muerto) { S.spec = null; renderer.spec = null; return; }
  const al = aliadosVivos(view); S.ultAliados = al;
  if (!S.spec || (S.spec.id && !al.includes(S.spec.id))) S.spec = al.length ? { id: al[0] } : { libre: true, x: renderer.cam.x, y: renderer.cam.y };
  renderer.spec = S.spec;
  $('spec-ant').disabled = $('spec-sig').disabled = !al.length;
  const nom = S.spec.id ? `Mirando a ${S.metaById.get(S.spec.id)?.name || ''}` : 'Cámara libre';
  if ($('spec-n').textContent !== nom) $('spec-n').textContent = nom;
}
function cambiarSpec(paso) {
  const al = S.ultAliados || [];
  if (!al.length) return;
  const i = S.spec && S.spec.id ? al.indexOf(S.spec.id) : -1;
  S.spec = { id: al[(i + paso + al.length) % al.length] };
}
{
  const capa = $('spec-capa');
  let arr = null;
  capa.addEventListener('pointerdown', (e) => { e.stopPropagation(); arr = { x: e.clientX, y: e.clientY, cx: renderer.cam.x, cy: renderer.cam.y, id: e.pointerId }; capa.setPointerCapture(e.pointerId); });
  capa.addEventListener('pointermove', (e) => {
    if (!arr || e.pointerId !== arr.id) return;
    const cv = $('cv'), f = (cv.width / cv.clientWidth) / ESC, lim = CONFIG.RADIO_ARENA + 60;
    const x = arr.cx - (e.clientX - arr.x) * f, y = arr.cy - (e.clientY - arr.y) * f;
    if (Math.hypot(e.clientX - arr.x, e.clientY - arr.y) < 6 && !(S.spec && S.spec.libre)) return;
    const d = Math.hypot(x, y), s = d > lim ? lim / d : 1;
    S.spec = { libre: true, x: x * s, y: y * s };
  });
  const fin = () => { arr = null; };
  capa.addEventListener('pointerup', fin); capa.addEventListener('pointercancel', fin);
  $('spec-ant').onclick = () => cambiarSpec(-1);
  $('spec-sig').onclick = () => cambiarSpec(1);
}

let fichaAbierta = null;
// Seba (30-10): tocar un héroe ya elegido (o baneado) abre su ficha
for (const id of ['dr-picks', 'dr-bans']) {
  const el = $(id);
  el.addEventListener('click', (e) => { const s = e.target.closest('[data-h]'); if (s) abrirFicha(s.dataset.h); });
  el.addEventListener('keydown', (e) => { const s = e.target.closest('[data-h]'); if (s && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); abrirFicha(s.dataset.h); } });
}
// Contenido de la ficha de un héroe (ventana de la ficha y panel derecho de la selección)
function fichaHtml(k, colorIdx = 0, conId = true, skin) {
  const h = HEROES[k];
  const P = PASIVAS[h.pasiva];
  const habs = h.habs.map((hk, i) => {
    const H = HABILIDADES[hk];
    const meta = H.ulti ? `Ulti · recarga ${fmt(H.cd)} s y se llena con ${h.ultiCarga} de daño${h.pasiva === 'eco' ? ' (o curación a aliados)' : ''} · la primera, a los ${CONFIG.ULTI_INICIO} s` : `Habilidad ${i + 1} · recarga ${fmt(H.cd)} s`;
    return `<div class="fi-hab"><img alt="" src="${imgIcono(H.glifo, k, 3)}"><div><div class="fi-hn">${i + 1}. ${esc(H.nombre)}</div><div class="fi-meta">${meta}</div><p>${esc(H.desc(H.n1))}</p></div></div>`;
  }).join('');
  // Seba (05-11): dos columnas (en el celular apaisado se ven lado a lado: datos a la izquierda, habilidades a la derecha)
  return `<div class="fi-cols"><div class="fi-izq"><div class="fi-top"><img alt="" src="${retratoHeroe(k, colorIdx, 4, skin)}">
      <div><h3 ${conId ? 'id="fi-nombre"' : ''}>${esc(h.nombre)}</h3><div class="hr">${esc(CATEGORIAS[k] ? NOM_CATEGORIA[CATEGORIAS[k]] : h.rol)}</div>${MOSTRAR_DESC_HEROE ? `<p class="fi-desc">${esc(h.desc)}</p>` : ''}</div></div>
    <div class="heroe fi-stats">${statsHtml(h)}</div>
    <div class="fi-sec">Ataque básico</div><p class="fi-at">${esc(textoAtaque(h))}</p>
    <div class="fi-sec">Pasiva</div>
    ${P ? `<div class="fi-hab"><img alt="" src="${imgIcono(P.glifo, k, 3)}"><div><div class="fi-hn">${esc(P.nombre)}</div><p>${esc(P.desc)}</p></div></div>` : '<p class="fi-at">Sin pasiva.</p>'}
    </div><div class="fi-der"><div class="fi-sec">Habilidades</div>${habs}</div></div>`;
}

function abrirFicha(k) {
  const h = HEROES[k], me = S.metaById.get(S.myId) || { colorIdx: 0 };   // Seba (30-10): también desde la Colección (sin partida)
  if (!h) return;
  fichaAbierta = k;
  if (S.mode === 'local' && S.game) S.game.draftPausa = true;   // contra bots, el reloj del draft se detiene mientras lees
  $('fi-cuerpo').innerHTML = fichaHtml(k, me.colorIdx);
  // Seba (07-12): en la Colección también se ven las skins
  if (S.phase !== 'draft' && SKINS[k]) {
    const verSkin = (sk) => { $('fi-cuerpo').innerHTML = fichaHtml(k, me.colorIdx, true, sk); botonSkins($('fi-cuerpo'), k, me.colorIdx, verSkin); };
    verSkin(skinElegida(k));
  }
  const tomado = S.meta ? S.meta.players.find(p => p.build.heroe === k) : null;
  const baneo = S.meta ? (S.meta.bans || []).find(b => b.heroe === k) : null;
  const be = $('fi-elegir'), ac = accionDraft(h);
  be.classList.toggle('hidden', S.phase !== 'draft');
  be.disabled = !!tomado || !!baneo || ac.off;
  be.classList.toggle('ban', !tomado && !baneo && ac.ban);
  be.dataset.ban = ac.ban ? '1' : '';
  be.textContent = tomado ? (tomado.id === S.myId ? 'Tu héroe' : `Tomado por ${tomado.name}`) : baneo ? `Baneado por ${NOM_EQ[baneo.eq]}` : ac.texto;
  $('ficha').classList.remove('hidden');
  $('fi-cerrar').focus();
}

function cerrarFicha() {
  fichaAbierta = null;
  if (S.mode === 'local' && S.game) S.game.draftPausa = false;
  $('ficha').classList.add('hidden');
}

// Seba (12-12): se quitó la tabla de matchups (ahora se ordena por casa o por categoría)

function renderMejoras() {
  const m = S.meta;
  const me = S.metaById.get(S.myId);
  if (!me || !me.build.heroe) return;
  const h = HEROES[me.build.heroe];
  const out = me.lives <= 0;
  const pve = m.modo === 'pve' && m.pve;
  $('sh-round').textContent = pve ? `Nivel ${m.pve.nivel + 1} completado` : `Ronda ${m.round}`;
  $('sh-gold').innerHTML = `<span class="puntos">Puntos: ${me.puntos}</span>`;
  $('sh-lives').innerHTML = pve ? `Héroe nivel ${me.build.nivelH || 1}` : `<img alt="" src="${imgIcono('corazon', 'stat', 1)}">${me.lives}`;
  $('sh-special').classList.add('hidden');

  const P = PASIVAS[h.pasiva] || { glifo: 'candado', nombre: 'Sin pasiva', desc: '' };
  $('sh-hoja').innerHTML = `<div class="hoja-top"><img class="retrato" alt="" src="${retratoDe(me, 4)}">
      <div class="ht"><div class="hn1">${esc(me.name)}</div><div class="hc">${esc(h.nombre)} · ${esc(NOM_CATEGORIA[CATEGORIAS[me.build.heroe]] || h.rol)}</div>${MOSTRAR_DESC_HEROE ? `<div class="hd">${esc(h.desc)}</div>` : ''}</div></div>
    <div class="heroe" style="padding:6px">${statsHtml(h)}
      <div class="hab"><img alt="" src="${imgIcono(P.glifo, me.build.heroe)}"><div><b>Pasiva: ${esc(P.nombre)}</b><br>${esc(P.desc)}</div></div></div>`;

  if (pve) {
    const sig = m.pve.niveles[m.pve.nivel + 1];
    $('sh-rivals').innerHTML = `<div class="panel" style="grid-column:1/-1"><div class="hs" style="margin:0 0 6px">Resumen del nivel: ${esc(m.pve.nombreNivel)}</div>${tablaResumen('stN')}
      <p class="seed">Siguiente: ${esc(sig || '')} · seed ${m.pve.seed}</p></div>`;
    $('sh-rivals').style.gridTemplateColumns = '1fr';
  } else $('sh-rivals').innerHTML = m.players.filter(p => p.id !== S.myId).map(p =>
    `<div class="rival ${p.ready ? 'ready' : ''} ${p.lives <= 0 || !p.connected ? 'out' : ''}" title="${esc(nombreHeroe(p.build))}">
       <img alt="" src="${retratoDe(p, 3)}">
       <div class="ri"><span class="rn">${esc(p.name)}</span>
       <span class="rs">${p.lives > 0 ? `${p.lives} vidas` : 'Eliminado'}</span></div>
     </div>`).join('');

  $('sh-tabs').innerHTML = '<button class="tab on">Habilidades</button>';
  const body = $('sh-body');
  body.innerHTML = `<div class="guia">Tu ataque tiene <b>3 cargas</b> que se recuperan solas. Las habilidades 1 y 2 solo tienen recarga. La <b>ulti</b> se llena haciendo daño${me.build.heroe === 'monh' ? ' y curando a tus aliados' : ''}.${pve ? ' Matar bandidos da experiencia: cada nivel de héroe sube tu vida y tu daño.' : ''}</div>`;
  const lista = document.createElement('div');
  lista.className = 'habs3';
  h.habs.forEach((k, i) => {
    const H = HABILIDADES[k];
    const niv = me.build.niv[i];
    const el = document.createElement('div');
    const ultiBloq = i === 2 && niv === 0 && (me.build.niv[0] < 1 || me.build.niv[1] < 1);
    el.className = 'mej' + (niv >= 2 ? ' n2' : niv === 0 ? ' n0' : '');
    el.innerHTML = `<img alt="" src="${imgIcono(niv === 0 ? 'candado' : H.glifo, niv === 0 ? 'bloqueado' : me.build.heroe, 3)}">
      <div><div class="nm">${i + 1}. ${esc(H.nombre)}${H.ulti ? ' · ULTI' : ''}</div>
      <div class="lv">${H.ulti ? `recarga ${H.cd} s y ${h.ultiCarga} de daño` : `recarga ${H.cd} s`} · tecla ${nombreTecla(AJUSTES.teclas['h' + i])}</div>
      <div class="ds">${esc(H.desc(niv >= 2 ? H.n2 : H.n1))}</div>

      ${ultiBloq ? '<div class="req">Se aprende cuando ya tienes las habilidades 1 y 2.</div>' : ''}</div>`;
    if (CONFIG.PUNTOS_POR_RONDA && niv < 2) {
      const b = document.createElement('button');
      b.className = 'btn gold';
      b.textContent = niv === 0 ? 'Aprender · 1 punto' : 'Subir a nivel 2 · 1 punto';
      b.disabled = out || me.puntos < 1 || ultiBloq;
      b.onclick = () => act({ t: 'subir', slot: i });
      el.appendChild(b);
    }
    lista.appendChild(el);
  });
  body.appendChild(lista);

  const rb = $('b-ready');
  rb.classList.toggle('hidden', out);
  rb.classList.toggle('ok', me.ready);
  rb.classList.toggle('gold', !me.ready);
  rb.textContent = me.ready ? 'Listo — esperando a los demás' : (pve ? 'Siguiente nivel' : '¡A pelear!');
  $('sh-out').classList.toggle('hidden', !out);
}

// ------------------------------------------------------------ resultados / fin
function renderResults() {
  const r = S.meta.results;
  if (!r) return;
  if (S.meta.modo === 'equipos' && r.marcador) {
    const miEq = S.meta.equipos[S.myId];
    $('rs-title').textContent = r.ganador ? (r.ganador === miEq ? '¡Ganó tu equipo!' : 'Ganaron los rivales') : 'Empate';
    if (S.sonoFin !== r) { S.sonoFin = r; sonido.play(r.ganador === miEq ? 'victoria' : 'derrota'); }
    $('rs-mult').classList.remove('hidden');
    if (S.meta && esAsedio(S.meta.mapa)) { $('rs-mult').textContent = `${r.ganador ? ({ caja: 'Caja rota', tiempo: 'Se acabó el tiempo: más caja', subita: 'Muerte súbita: 1% de ventaja', barrida: 'Muerte súbita: rivales barridos' }[r.motivo] || 'Caja rota') : 'Empate'} · Kills: Azul ${r.marcador.A} – ${r.marcador.B} Rojo`; $('rs-list').innerHTML = ''; $('rs-list').insertAdjacentHTML('beforeend', `<li class="tabla-li">${tablaPvp(r.list)}</li>`); return; }   // Seba (17-12): Asedio
    if (S.meta && S.meta.mapa === 'santuario') { $('rs-mult').textContent = `${r.ganador ? ({ lleno: 'Medidor lleno', tiempo: 'Se acabó el tiempo: más medidor', subita: 'Muerte súbita: 1% de ventaja', barrida: 'Muerte súbita: rivales barridos' }[r.motivo] || 'Medidor lleno') : 'Empate'} · Kills: Azul ${r.marcador.A} – ${r.marcador.B} Rojo`; $('rs-list').innerHTML = ''; $('rs-list').insertAdjacentHTML('beforeend', `<li class="tabla-li">${tablaPvp(r.list)}</li>`); return; }   // Seba (13-12): Santuario
    $('rs-mult').textContent = S.meta && S.meta.mapa === 'cumbre' ? `${r.ganador ? (r.porObjetivos ? 'Medidor lleno' : 'Se acabó el tiempo: más medidor') : 'Tiempo agotado, igualados'} · Kills: Azul ${r.marcador.A} – ${r.marcador.B} Rojo` : `${r.ganador ? (r.porObjetivos ? `Los dos círculos y ${r.meta} kills` : 'Se acabó el tiempo: más kills') + ' · ' : 'Tiempo agotado, igualados · '}Kills: Azul ${r.marcador.A} – ${r.marcador.B} Rojo`;
    $('rs-list').innerHTML = '';
    $('rs-list').insertAdjacentHTML('beforeend', `<li class="tabla-li">${tablaPvp(r.list)}</li>`);
    return;
  }
  $('rs-title').textContent = `Ronda ${r.round}`;
  { const yo = r.list.find(x => x.id === S.myId); if (S.sonoFin !== r && yo) { S.sonoFin = r; sonido.play(yo.place === 1 ? 'victoria' : 'derrota'); } }
  $('rs-mult').classList.add('hidden');
  const cab = `<li class="cab"><span class="pl">#</span><span class="nm">Jugador</span><span class="k">Kills</span><span class="d">Daño</span><span class="g">Héroe</span><span class="l">Vidas</span></li>`;
  $('rs-list').innerHTML = cab + r.list.map(x => {
    const p = S.metaById.get(x.id);
    if (!p) return '';
    return `<li class="${x.id === S.myId ? 'me' : ''}">
      <span class="pl">${x.place}°</span>
      <span class="nm"><img class="pt" alt="" src="${retratoDe(p, 2)}">${esc(p.name)}</span>
      <span class="k">${x.kills || 0}</span>
      <span class="d${x.top ? ' top' : ''}">${x.dmg || 0}</span>
      <span class="g" style="font-size:10px">${esc(nombreHeroe(p.build))}</span>
      <span class="l">${x.lost ? '-' + x.lost : ''}<small>${p.lives}</small></span>
    </li>`;
  }).join('') + `<li class="pie">Pierden 1 vida el 3° y el 4° de cada ronda · todos ganan 1 punto de mejora</li>`;
}

function renderOver() {
  if (S.meta.modo === 'pve' && S.meta.pve) {
    const me = S.metaById.get(S.myId);
    $('ov-portrait').classList.remove('hidden');
    if (me) $('ov-portrait').src = retratoDe(me, 4);
    $('ov-name').textContent = '¡Mundo completado!';
    $('ov-sub').textContent = `${S.meta.pve.mundo} · el Caudillo cayó. Reinicios de nivel: ${S.meta.pve.reinicios}. Seed ${S.meta.pve.seed} (escríbela al empezar para repetir esta partida).`;
    $('ov-tabla').innerHTML = tablaResumen('stT');
    $('b-rematch').classList.add('hidden');
    return;
  }
  $('ov-tabla').innerHTML = '';
  $('b-rematch').classList.remove('hidden');
  if (S.meta.modo === 'equipos') {
    const miEq = S.meta.equipos[S.myId], gano = S.meta.equipoGanador === miEq;
    const me = S.metaById.get(S.myId);
    $('ov-portrait').classList.remove('hidden');
    if (me) $('ov-portrait').src = retratoDe(me, 4);
    $('ov-name').textContent = S.meta.equipoGanador === 'empate' ? 'Empate' : gano ? '¡Ganó tu equipo!' : 'Ganaron los rivales';
    $('ov-sub').textContent = `Kills: Azul ${S.meta.marcador.A} – ${S.meta.marcador.B} Rojo`;
    $('ov-tabla').innerHTML = S.meta.results ? tablaPvp(S.meta.results.list) : '';
    $('b-rematch').textContent = 'Revancha';
    return;
  }
  const w = S.meta.winner ? S.metaById.get(S.meta.winner) : null;
  $('ov-portrait').classList.toggle('hidden', !w);
  if (w) $('ov-portrait').src = retratoDe(w, 4);
  $('ov-name').textContent = w ? (w.id === S.myId ? '¡Ganaste!' : `¡Ganó ${w.name}!`) : 'Sin ganador';
  $('ov-sub').textContent = w ? `${nombreHeroe(w.build)} · terminó con ${w.lives} ${w.lives === 1 ? 'vida' : 'vidas'} en la ronda ${S.meta.round}.` : '';
  $('b-rematch').textContent = 'Jugar otra vez';
}

// ------------------------------------------------------------ combate: botones y HUD
function setupActionButtons() {
  const me = S.metaById.get(S.myId);
  if (!me || !me.build.heroe) return;
  $('b-atk').querySelector('.ic').src = imgArma('sable', 3);   // Seba (06-12): el mismo ícono para todos — una espada = ataque básico
  BTN_HAB[3].classList.add('hidden');
  if (me.build.heroe === 'henrik') {   // Henrik: 4.º botón, los portales (una vez por partida)
    const b3 = BTN_HAB[3]; b3.classList.remove('hidden', 'ulti', 'bloq', 'auto');
    b3.querySelector('.key').textContent = nombreTecla(AJUSTES.teclas.h3); b3.querySelector('.ic').src = imgIcono('portalHenrik', 'henrik', 3);
  }
  habilidadesDe(me.build).forEach((k, i) => {
    const btn = BTN_HAB[i];
    const H = HABILIDADES[k];
    const aprendida = me.build.niv[i] >= 1;
    btn.classList.remove('hidden', 'auto');
    btn.classList.toggle('ulti', !!H.ulti);
    btn.classList.toggle('bloq', !aprendida);
    btn.querySelector('.key').textContent = nombreTecla(AJUSTES.teclas['h' + i]);
    btn.querySelector('.ic').src = aprendida ? imgIcono(H.glifo, me.build.heroe, 3) : imgIcono('candado', 'bloqueado', 3);
    if (!btn.querySelector('.cdn')) { const s = document.createElement('span'); s.className = 'cdn'; btn.appendChild(s); }
    if (!btn.querySelector('.mn')) { const s = document.createElement('span'); s.className = 'mn'; btn.appendChild(s); }
    if (!btn.querySelector('.lvl')) { const s = document.createElement('span'); s.className = 'lvl'; btn.appendChild(s); }
    btn.querySelector('.mn').textContent = '';
    btn.querySelector('.lvl').textContent = CONFIG.PUNTOS_POR_RONDA ? ['', 'I', 'II'][me.build.niv[i]] : '';
    btn.querySelector('.mn').textContent = '';
    let up = btn.querySelector('.up');
    if (!up) {
      up = document.createElement('span'); up.className = 'up'; up.textContent = '+';
      up.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); act({ t: 'subir', slot: i }); });
      btn.appendChild(up);
    }
    const niv = me.build.niv;
    const puede = S.meta.modo === 'pve' && me.puntos > 0 && niv[i] < 2 && !(i === 2 && niv[2] === 0 && (niv[0] < 1 || niv[1] < 1));
    up.classList.toggle('hidden', !puede);
  });
  $('me-n').textContent = `${me.name} · ${HEROES[me.build.heroe].nombre}`;
}

function updateHud(latest, now) {
  if (!latest || (latest.ph !== 'combat' && latest.ph !== 'countdown')) return;
  const cdEl = $('countdown');
  if (latest.ph === 'countdown') {
    const n = Math.max(1, Math.ceil(latest.tm));
    cdEl.classList.remove('hidden');
    if (S.lastCount !== n) {
      S.lastCount = n;
      sonido.play('cuenta');
      cdEl.textContent = n;
      cdEl.classList.remove('pop'); void cdEl.offsetWidth; cdEl.classList.add('pop');
    }
  } else if (S.lastCount !== 0 && S.lastCount !== null) {
    S.lastCount = 0;
    sonido.play('pelear');
    cdEl.textContent = '¡A pelear!';
    cdEl.classList.remove('pop'); void cdEl.offsetWidth; cdEl.classList.add('pop');
    setTimeout(() => { if (S.lastCount === 0) cdEl.classList.add('hidden'); }, 700);
  }
  if (now - S.hudT < 100) return;
  S.hudT = now;
  const pv = latest.pv;
  if (pv) {
    txt('hud-round', `Nivel ${pv.nv} · ${pv.nn}`);
    txt('hud-timer', `${pv.et}/${pv.ne}`);
    const st = $('hud-storm');
    st.classList.remove('hidden');
    st.textContent = pv.est === 'respiro' ? `Respiro ${pv.esp}` : pv.est !== 'oleada' ? `Reintento en ${pv.esp}`
      : `${NOMBRE_ETAPA[pv.tipo]} · quedan ${pv.q}${pv.reloj ? ` · llegan más en ${pv.reloj}` : ''}${pv.fallos ? ` · intento ${pv.fallos + 1}/${PVE.INTENTOS}` : ''}`;
    $('hud-jefe').classList.toggle('hidden', !pv.jefe);
    if (pv.jefe) { txt('jefe-n', `${pv.jefe[2]} · ${Math.max(0, Math.ceil(pv.jefe[0]))} / ${pv.jefe[1]}`); ancho('jefe-hp', Math.max(0, pv.jefe[0] / pv.jefe[1] * 100) + '%'); }
  } else {
    $('hud-jefe').classList.add('hidden');
    const eqs = S.meta && S.meta.modo === 'equipos' && S.meta.marcador;
    $('marcador').classList.toggle('hidden', !eqs);
    $('hud-top').classList.toggle('hidden', !!eqs);
    if (eqs) actualizarMarcador(latest);
    txt('hud-round', eqs ? `Azul ${S.meta.marcador.A} – ${S.meta.marcador.B} Rojo /${S.meta.killsMeta || CONFIG.OBJETIVOS.killsParaGanar}` : `Ronda ${S.meta ? S.meta.round : ''}`);
    const reloj = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    txt('hud-timer', latest.ph === 'combat' ? (eqs ? reloj(Math.ceil(latest.tm)) : Math.ceil(latest.tm)) : (eqs ? reloj(CONFIG.OBJETIVOS.duracionRonda) : CONFIG.TIEMPO_COMBATE));
    if (latest.zo) {
      // o[6] = quién lo tiene capturado (null = libre), o[7] = lado al que pertenece
      const est = (o) => `${o[7] === 'N' ? 'Norte' : 'Sur'} ${o[6] ? (o[6] === 'A' ? 'de AZUL' : 'de ROJO') : 'libre'}`;
      const ck = latest.zo.ck > 0 ? ` · Cucko ${latest.zo.ck}` : latest.zo.ck < 0 ? ' · ¡Cucko!' : '';
      txt('hud-storm', latest.zo.ab > 0 ? `Círculos en ${latest.zo.ab}${ck}` : `${est(latest.zo.o[0])} · ${est(latest.zo.o[1])}${ck}`);
      $('hud-storm').classList.remove('hidden');
    } else {
      txt('hud-storm', 'Tormenta');
      $('hud-storm').classList.toggle('hidden', !(latest.ar < CONFIG.RADIO_ARENA - 1));
    }
  }
  const hpHtml = latest.p.map(p => {
    const meta = S.metaById.get(p[0]);
    if (!meta) return '';
    const vivo = p[6] & 1;
    const pct = Math.max(0, Math.min(100, p[3] / p[4] * 100));
    const col = CHAR[COLOR_JUGADOR[meta.colorIdx % 4].X];
    const extra = pv ? ` nv${meta.build.nivelH || 1}` : '';
    const caido = p[6] & 32768;
    const vuelve = !vivo && p[11] < 0 ? `vuelve en ${Math.ceil(-p[11])}` : '';
    return `<div class="hp-row ${vivo ? '' : 'dead'}"><span class="dot" style="background:${col}"></span><span class="bar"><i style="width:${pct}%"></i></span>${esc(meta.name)}${extra} ${vivo ? Math.ceil(Math.max(0, p[3])) : caido ? 'CAÍDO' : vuelve}</div>`;
  }).join('');
  if (hpHtml !== S._hpHtml) { S._hpHtml = hpHtml; $('hud-players').innerHTML = hpHtml; }   // Seba (05-12, rendimiento): solo se rehace la lista si cambió algo (con 10 jugadores se rehacía en cada cuadro)
  const me = latest.p.find(p => p[0] === S.myId);
  const vivo = me && (me[6] & 1);
  // Seba (28-10): cuenta grande al centro para el que espera reaparecer (1v1 / 2v2)
  const esperando = !vivo && latest.ph === 'combat' && !pv && me && me[11] < 0;
  $('reaparece').classList.toggle('hidden', !esperando);
  if (esperando) { const n = String(Math.ceil(-me[11])); if ($('re-n').textContent !== n) { $('re-n').textContent = n; $('re-n').classList.remove('pop'); void $('re-n').offsetWidth; $('re-n').classList.add('pop'); } }
  // Fichitas bajo el marcador: quién está muerto y en cuánto vuelve (todos las ven)
  const eqsM = S.meta && S.meta.modo === 'equipos' ? S.meta.equipos : null;
  const fichas = !eqsM || latest.ph !== 'combat' ? '' : latest.p.filter(p => !(p[6] & 1) && p[11] < 0).map(p => {
    const m = S.metaById.get(p[0]); if (!m) return '';
    const h = HEROES[m.build.heroe];
    return `<span class="mu ${eqsM[p[0]] === 'A' ? 'az' : 'ro'}${p[0] === S.myId ? ' yo' : ''}">${esc(h ? h.nombre : m.name)} <b>${Math.ceil(-p[11])}</b></span>`;
  }).join('');
  if ($('muertos').innerHTML !== fichas) $('muertos').innerHTML = fichas;
  $('hud-spect').classList.toggle('hidden', !!vivo || latest.ph !== 'combat' || esperando);
  $('hud-spect').textContent = pv ? 'Caído · un aliado puede revivirte quedándose a tu lado 3 s'
    : me && me[11] < 0 ? `Reapareces en ${Math.ceil(-me[11])}` : 'Eliminado · mirando la pelea';
  $('actions').classList.toggle('hidden', !vivo);
  $('hud-me').classList.toggle('hidden', !vivo); $('hud-vida').classList.toggle('hidden', !vivo);
  if (!me) return;
  $('me-hp').style.width = Math.max(0, Math.min(100, me[3] / me[4] * 100)) + '%';
  $('me-hpt').textContent = `${Math.ceil(Math.max(0, me[3]))} / ${me[4]}` + (me[15] > 0 ? ` +${me[15]}` : '');
  if (AJUSTES.estado) vidaArriba(me);
  // Barra de ulti y cargas del ataque
  $('me-mn').style.width = Math.max(0, Math.min(100, me[14] * 100)) + '%';
  const ultiCd = me[10] || 0, ultiOk = me[14] >= 1 && ultiCd <= 0;   // ulti: carga Y recarga
  $('me-mnt').textContent = ultiOk ? '¡ULTI LISTA!' : `Ulti ${Math.floor(Math.min(1, me[14]) * 100)}%` + (ultiCd > 0 ? ` · ${Math.ceil(ultiCd)} s` : '');
  $('hud-me').classList.toggle('ulti-lista', ultiOk);
  // Status activos: cuadritos con ícono a la izquierda (Seba 28-10: menos recuadros, más combate)
  const miH = S.metaById.get(S.myId)?.build?.heroe, gp = PASIVAS[HEROES[miH]?.pasiva]?.glifo;
  const st = casillaPasiva(miH, me[me.length - 1] || 0) + ESTADOS.filter((e) => e.glifo !== gp || !e.bueno).filter((e) => tieneEstado(me, e)).map((e) => `<div class="est ${e.bueno ? 'bueno' : 'malo'}" title="${e.nombre}"><img alt="${e.nombre}" src="${imgIcono(e.glifo, e.bueno ? 'estBueno' : 'estMalo', 2)}"><span>${e.nombre}</span></div>`).join('') + estadosNuevosHtml(me[me.length - 2] || 0);
  if (S.ultSt !== st) { $('hud-status').innerHTML = st; S.ultSt = st; }
  { const cn = !!((me[23] || 0) & 8388608); if (S.canalUI !== cn) { S.canalUI = cn; $('b-cancel').classList.toggle('canal', cn); } }   // Seba (05-11): X para cancelar la canalización
  // Driiar (Seba 31-10): en forma Nephilim la 1ra habilidad muestra el Orbe y el Tótem queda sellado
  if (S.metaById.get(S.myId)?.build?.heroe === 'driiar') {
    const n = !!(me[18] & 65536);
    if (S.nephUI !== n) { S.nephUI = n; BTN_HAB[0].querySelector('.ic').src = imgIcono(n ? 'orbeNeph' : 'embate', 'driiar', 3); BTN_HAB[1].classList.toggle('bloq', n); }
  }
  const ca = $('b-atk');
  ca.style.setProperty('--carga', Math.floor(me[13]));
  const maxC = HEROES[S.metaById.get(S.myId)?.build?.heroe]?.cargas || CONFIG.CARGAS;   // Gaia: 2 cargas
  ca.querySelector('.key').textContent = '●'.repeat(Math.floor(me[13])) + '○'.repeat(Math.max(0, maxC - Math.floor(me[13])));
  ca.classList.toggle('vacio', me[13] < 1);
  const meta = S.metaById.get(S.myId);
  $('me-xpb').classList.toggle('hidden', !pv);
  if (pv && meta) {
    $('me-xp').style.width = Math.min(100, (meta.xp / Math.max(1, meta.xpSig)) * 100) + '%';
    $('me-xpt').textContent = `Nivel ${meta.build.nivelH || 1}${meta.puntos ? ` · ${meta.puntos} punto${meta.puntos > 1 ? 's' : ''}` : ''}`;
  }
  const habs = habilidadesDe(meta?.build || {});
  if (meta && meta.build.heroe === 'henrik') {   // Henrik: puntos de portales que quedan; sin portales, el botón queda apagado
    const b3 = BTN_HAB[3], q = ((me[106] || 0) >> 2) & 3;
    let cg = b3.querySelector('.cg'); if (!cg) { cg = document.createElement('span'); cg.className = 'cg'; b3.appendChild(cg); }
    const txt = '●'.repeat(q) + '○'.repeat(2 - q); if (cg.textContent !== txt) cg.textContent = txt;
    b3.classList.toggle('hidden', q <= 0);   // Seba (r5): con los dos portales puestos, el botón desaparece
  }
  for (let i = 0; i < 3; i++) {
    BTN_HAB[i].classList.toggle('silenciado', !!(me[6] & 64));   // Seba (28-10): silenciado = nube negra sobre las habilidades
    const k = habs[i];
    if (!k || meta.build.niv[i] < 1) continue;
    const H = HABILIDADES[k];
    const btn = BTN_HAB[i];
    // Seba (28-10): habilidad con cargas (Torreta de Lire): puntos arriba a la izquierda
    if (H.cargas) {
      let cg = btn.querySelector('.cg');
      if (!cg) { cg = document.createElement('span'); cg.className = 'cg'; btn.appendChild(cg); }
      const c = Math.max(0, me[16] ?? H.cargas), txt = '●'.repeat(c) + '○'.repeat(Math.max(0, H.cargas - c));
      if (cg.textContent !== txt) cg.textContent = txt;
    }
    const restante = me[8 + i];
    const cd = btn.querySelector('.cd'), cdn = btn.querySelector('.cdn');
    // Hazak (Seba 27-11): barrita de furia (150 de daño) justo encima del botón de la 2.ª habilidad; brilla al llenarse
    if (i === 1) {
      let fb = btn.querySelector('.furiaHazak');
      if (meta.build.heroe === 'hazak') {
        if (!fb) { fb = document.createElement('div'); fb.className = 'furiaHazak'; fb.style.cssText = 'position:absolute;left:-3px;right:-3px;top:-11px;height:6px;z-index:5;background:#1a1424;border:1px solid #000;border-radius:2px;overflow:hidden;pointer-events:none'; fb.innerHTML = '<div style="height:100%;width:0;background:linear-gradient(#ff8a9a,#a8233a);transition:width .1s"></div>'; if (getComputedStyle(btn).position === 'static') btn.style.position = 'relative'; btn.appendChild(fb); }
        const med = (me[80] || 0) >> 2, Hf = HABILIDADES.furiaHazak, lleno = med >= Hf.medidor;
        fb.firstChild.style.width = Math.round(Math.min(1, med / Hf.medidor) * 100) + '%';
        fb.style.boxShadow = lleno ? '0 0 6px 2px #ffd34d' : 'none';
        btn.classList.toggle('bloq', !lleno && !((me[80] || 0) & 1));
      } else if (fb) fb.remove();
    }
    // Argus (Seba 26-11): barrita de maná justo encima del botón de la ulti (mismo largo); el botón muestra solo su recarga real
    if (i === 2) {
      let mb = btn.querySelector('.manaArgus');
      if (meta.build.heroe === 'argus') {
        if (!mb) { mb = document.createElement('div'); mb.className = 'manaArgus'; mb.style.cssText = 'position:absolute;left:-3px;right:-3px;top:-11px;height:6px;z-index:5;background:#10131c;border:1px solid #000;border-radius:2px;overflow:hidden;pointer-events:none'; mb.innerHTML = '<div style="height:100%;width:0;background:linear-gradient(#bfefff,#3fa9e6);transition:width .1s"></div>'; if (getComputedStyle(btn).position === 'static') btn.style.position = 'relative'; btn.appendChild(mb); }
        const mana = ((me[76] || 0) >> 2) & 255, Hm = HABILIDADES.bolaArgus;
        mb.firstChild.style.width = Math.round(Math.min(1, mana / Hm.mana) * 100) + '%';
        mb.firstChild.style.opacity = mana >= Hm.minimo ? '1' : '0.5';
      } else if (mb) mb.remove();
    }
    // Bipper (Seba 23-11): a pie, las habilidades 1 y 2 quedan bloqueadas y la ulti muestra los golpes que faltan para recuperar el robot (9)
    if (meta.build.heroe === 'bipper') {
      const mago = !!((me[73] || 0) & 1);
      if (i < 2) btn.classList.toggle('bloq', mago);
      if (mago && i === 2 && !((me[69] || 0) & 4)) {
        const n = ((me[73] || 0) >> 9) & 31, Hn = HABILIDADES.robotBipper.golpesVolver;
        btn.classList.remove('recast', 'lista'); cd.style.setProperty('--p', Math.round((1 - n / Hn) * 100) + '%'); if (cdn) cdn.textContent = n + '/' + Hn;
        continue;
      }
    }
    // Seba (22-11): se puede volver a apretar (halcón de Zinro, trampas, Smok hundido, etc.): sin recarga a la vista y con brillo ↻
    const recast = !!((me[69] || 0) & (1 << i));
    btn.classList.toggle('recast', recast);
    if (recast) {
      cd.style.setProperty('--p', '0%');
      if (cdn) cdn.textContent = k === 'trampasZinro' ? '×' + (((me[68] || 0) >> 5) & 3) : '↻';
      if (H.ulti) btn.classList.remove('lista');
      continue;
    }
    if (H.ulti) {
      // La ulti se llena desde abajo a medida que haces daño
      // y además tiene recarga propia: mientras corre, se muestran los segundos
      const falta = 1 - Math.min(1, me[14]);
      cd.style.setProperty('--p', Math.round(Math.max(falta, restante > 0 ? 1 : 0) * 16) / 16 * 100 + '%');
      btn.classList.toggle('lista', me[14] >= 1 && !(restante > 0));
      if (cdn) cdn.textContent = restante > 0 ? Math.ceil(restante) + ' s' : me[14] >= 1 ? '' : Math.floor(me[14] * 100) + '%';
      continue;
    }
    // Ora: con la marca de la ola puesta, el botón queda listo para el 2.º arrastre (hacia dónde corre)
    const ola2 = k === 'olaOra' && !!me[51];   // Ora: marca de la ola (snapshot 51)
    btn.classList.toggle('lista', ola2);
    if (ola2) { cd.style.setProperty('--p', '0%'); if (cdn) cdn.textContent = '➜'; continue; }
    if (restante > 0) {
      cd.style.setProperty('--p', Math.round(restante / H.cd * 8) / 8 * 100 + '%');
      if (cdn) cdn.textContent = Math.ceil(restante);
    } else {
      cd.style.setProperty('--p', '0%');
      if (cdn) cdn.textContent = (me[6] & 64) ? '...' : '';
    }
  }
}

// ------------------------------------------------------------ bucle de dibujo
let lastFrame = performance.now();
function frame(now) {
  requestAnimationFrame(frame);   // primero: si un dibujo falla, se pierde ese cuadro y no la partida entera (Seba 22-12)
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const latest = S.buf.latest();
  renderer.myId = S.myId;
  const view = S.buf.sample(now - (isAuth() ? 40 : 110), (ev) => { if (ev.k === 'anuncio') { /* Seba (07-12): sin mensajes al centro durante la partida (rachas, etc.); se mejorará más adelante */ sonido.anuncio(ev.s, ev.chico ? 'racha' : ''); } else if (ev.k === 'feedKill') { avisoKill(ev); sonido.anuncio(ev.s, 'kill'); } else { renderer.addEvent(ev); sonido.evento(ev); } });
  sonido.lx = renderer.cam.x; sonido.ly = renderer.cam.y;
  { const mm = S.metaById && S.metaById.get(S.myId); sonido.nombre = mm ? mm.name : ''; }
  if (view && latest && (latest.ph === 'combat' || latest.ph === 'countdown')) sonido.vista(view, S.myId);
  let pred = null;
  S.predPos = null;
  if (latest && (latest.ph === 'combat' || latest.ph === 'countdown')) {
    if (isAuth() && S.game) {
      const p = S.game.players.get(S.myId);
      if (p && p.alive) pred = { x: p.x, y: p.y };
    } else if (S.client) {
      pred = predictClient(dt, latest);
      S.predPos = pred;
      if (latest.ph === 'combat') enviarInput(now);
    }
  }
  const enCombate = latest && (latest.ph === 'combat' || latest.ph === 'countdown' || latest.ph === 'results');
  renderer.guia = guiaActual();
  espectar(view, latest);
  renderer.draw(S.mode && enCombate ? view : null, { metaById: S.metaById, myId: S.myId, pred }, dt);
  updateHud(latest, now);
  if (latest && S.phase === 'mejoras' && latest.ph === 'mejoras') {
    const t = Math.ceil(latest.tm);
    const el = $('sh-timer');
    if (el.textContent !== String(t)) { el.textContent = t; el.classList.toggle('low', t <= 5); }
  }
  if (latest && S.phase === 'draft' && latest.ph === 'draft') $('dr-timer').textContent = Math.max(0, Math.ceil(latest.tm));
  if (latest && S.phase === 'results' && latest.ph === 'results') $('rs-next').textContent = (S.meta && S.meta.modo === 'equipos' ? `Resumen final en ${Math.ceil(latest.tm)}…` : `Siguiente fase en ${Math.ceil(latest.tm)}…`);
}
requestAnimationFrame(frame);

// ------------------------------------------------------------ eventos
$('b-practice').onclick = startPractice;
$('fi-cerrar').onclick = cerrarFicha;
$('ficha').addEventListener('click', (e) => { if (e.target.id === 'ficha') cerrarFicha(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && fichaAbierta) cerrarFicha(); });
$('fi-elegir').onclick = () => { if (fichaAbierta && HEROES[fichaAbierta]) { act({ t: $('fi-elegir').dataset.ban ? 'ban' : 'pick', key: fichaAbierta, skin: skinElegida(fichaAbierta) }); cerrarFicha(); } };
// Seba (29-10): draft libre o con baneos (contra bots se recuerda; en la sala lo elige el anfitrión)
S.draftModo = lsGet('lola-draft') === 'ban' ? 'ban' : 'libre';
// Seba (12-12): se quitó la tabla de matchups; el botón ahora agrupa los héroes por casa o por categoría
S.ordenHeroes = lsGet('lola-orden') === 'cat' ? 'cat' : 'casa';
function gruposHeroes() {
  const ks = Object.keys(HEROES);
  if (S.ordenHeroes === 'cat') {
    const g = ROLES_CAT.map(c => ({ k: c, cls: 'cat-' + c, nombre: NOM_CATEGORIA[c], icono: iconoRol(c), hs: ks.filter(h => CATEGORIAS[h] === c) }));
    const otros = ks.filter(h => !CATEGORIAS[h]);
    if (otros.length) g.push({ k: 'otros', cls: 'cat-otros', nombre: 'Otros', icono: null, hs: otros });
    return g.filter(x => x.hs.length);
  }
  return Object.entries(CASAS).map(([ck, c]) => ({ k: ck, cls: ck, nombre: c.nombre, icono: imgIcono(c.glifo, c.fondo, 2), hs: ks.filter(h => HEROES[h].casa === ck) }));
}
function grupoDe(k) { return S.ordenHeroes === 'cat' ? (CATEGORIAS[k] || 'otros') : HEROES[k].casa; }
function textoOrden() { return S.ordenHeroes === 'cat' ? 'Ordenar por casa' : 'Ordenar por categoría'; }
function cambiarOrden() {
  S.ordenHeroes = S.ordenHeroes === 'cat' ? 'casa' : 'cat'; lsSet('lola-orden', S.ordenHeroes);
  for (const id of ['b-orden', 'b-col-orden']) { const b = $(id); if (b) b.textContent = textoOrden(); }
  if (S.phase === 'draft' && S.meta) renderDraft();
  if (!$('scr-coleccion').classList.contains('hidden')) repintarColeccion();
}
S.compBots = lsGet('lola-comp') === 'comp' ? 'comp' : 'casual';   // Seba (12-12)
const pintarDraftModo = () => { const b = $('b-draftmodo'); b.textContent = S.draftModo === 'ban' ? 'Draft: con baneos' : 'Draft: libre'; b.classList.toggle('gold', S.draftModo === 'ban'); b.setAttribute('aria-pressed', S.draftModo === 'ban'); };
pintarDraftModo();
// Seba (13-11): mapa de la arena para 1v1 / 2v2 / 3v3
S.mapaArena = ['volcan', 'cumbre', 'santuario', 'fortaleza', 'mina'].includes(lsGet('lola-mapa')) ? lsGet('lola-mapa') : 'claro';
const pintarMapa = () => { const b = $('b-mapa'); b.textContent = 'Mapa: ' + NOMBRE_MAPA[S.mapaArena]; b.classList.toggle('gold', S.mapaArena !== 'claro'); };
pintarMapa();
$('b-mapa').onclick = () => { S.mapaArena = { claro: 'volcan', volcan: 'cumbre', cumbre: 'santuario', santuario: 'fortaleza', fortaleza: 'mina', mina: 'claro' }[S.mapaArena] || 'claro'; lsSet('lola-mapa', S.mapaArena); pintarMapa(); };

$('b-draftmodo').onclick = () => { S.draftModo = S.draftModo === 'ban' ? 'libre' : 'ban'; lsSet('lola-draft', S.draftModo); pintarDraftModo(); };
// Seba (13-11, V7.2): menú inicial con puertas (online, bots, entrenamiento, aventura) y paneles con opciones
{
  S.modoBots = ['1v1', '2v2', '3v3', '5v5', 'ffa'].includes(lsGet('lola-modo')) ? lsGet('lola-modo') : '2v2';
  const abrir = (cual) => {
    $('puertas').classList.toggle('hidden', !!cual);
    for (const k of ['online', 'bots']) $('sp-' + k).classList.toggle('hidden', k !== cual);
    if (cual === 'bots') pintarBots();
  };
  document.querySelectorAll('#puertas [data-p]').forEach(b => { b.onclick = () => abrir(b.dataset.p); });
  document.querySelectorAll('.sp-volver').forEach(b => { b.onclick = () => abrir(null); });
  $('b-entreno-h').onclick = () => $('b-entreno').click();
  const pintarBots = () => {   // Seba (05-12): selector por pasos (modo de juego → mapa → equipos → draft)
    const st = normalizarSel({ modo: S.modoBots, mapa: S.modoBots === 'ffa' ? 'claro' : S.mapaArena, draft: S.draftModo, comp: S.compBots }, (S.mapaArena === 'cumbre' || S.mapaArena === 'santuario') && S.modoBots !== 'ffa' ? 'bandera' : esAsedio(S.mapaArena) && S.modoBots !== 'ffa' ? 'asedio' : 'duelo');
    pintarSelector($('sel-bots'), st, true, false, (n) => {
      S.modoBots = n.modo; S.mapaArena = n.mapa; S.draftModo = n.draft; S.compBots = n.comp || 'casual';
      lsSet('lola-modo', n.modo); lsSet('lola-mapa', n.mapa); lsSet('lola-draft', n.draft); lsSet('lola-comp', S.compBots);
      pintarMapa(); pintarDraftModo(); pintarBots();
    });
  };
  const ir = () => { const m = S.modoBots; $(m === 'ffa' ? 'b-practice' : 'b-' + m).click(); };
  $('b-bots-ir').onclick = ir;
}

$('b-orden').onclick = cambiarOrden; $('b-orden').textContent = textoOrden();
$('dr-roster').addEventListener('click', (e) => { const b = e.target.closest('[data-h]'); if (b) { S.verDraft = b.dataset.h; if (selVentana()) $('dr-modal').classList.remove('hidden'); renderDraft(); } });
$('drm-x').onclick = cerrarDrModal;
$('dr-modal').addEventListener('click', (e) => { if (e.target === $('dr-modal')) cerrarDrModal(); });
$('drm-lock').onclick = () => { const k = S.verDraft; if (k && HEROES[k]) { act({ t: $('drm-lock').dataset.ban ? 'ban' : 'pick', key: k, skin: skinElegida(k) }); cerrarDrModal(); } };
$('dr-lock').onclick = () => { const k = S.verDraft; if (k && HEROES[k]) act({ t: $('dr-lock').dataset.ban ? 'ban' : 'pick', key: k, skin: skinElegida(k) }); };
$('b-1v1').onclick = () => startEquipos(1);
$('b-2v2').onclick = () => startEquipos(2);
$('b-3v3').onclick = () => startEquipos(3);
$('b-5v5').onclick = () => startEquipos(5);
$('b-entreno').onclick = () => startEntreno();
// Shift + 1, 2, 3: aprender o subir habilidades en combate (PvE)
window.addEventListener('keydown', (e) => {
  if (!e.shiftKey || !S.mode || e.target.tagName === 'INPUT') return;
  const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
  if (i >= 0) { e.preventDefault(); act({ t: 'subir', slot: i }); }
});
$('b-ready').onclick = () => { const me = S.metaById.get(S.myId); act({ t: 'ready', v: !(me && me.ready) }); };
$('b-rematch').onclick = () => {
  if (S.meta && S.meta.modo === 'pve') { leave(); return; }
  if (S.mode === 'host') { S.game.resetToLobby(); asignarEquipos(); return; }   // online: volver a la sala
  if (S.mode === 'local' && S.game) { S.game.resetToLobby(); S.game.start(); }
};
$('b-pausa').addEventListener('pointerdown', (e) => e.stopPropagation());
$('b-pausa').onclick = () => pausar(true);
$('b-seguir').onclick = () => pausar(false);
$('b-reiniciar').onclick = reiniciarPartida;
// Seba (30-10): desde la pausa se puede volver al menú inicial
$('b-inicio').onclick = () => { if (S.game) S.game.pausa = false; $('scr-pausa').classList.add('hidden'); $('b-pausa').classList.add('hidden'); leave(); };
// Seba (30-10): Colección — botones chicos con el retrato de cada héroe, agrupados por casa; al tocar se abre su ficha
function repintarColeccion() {   // Seba (12-12): por casa o por categoría
  $('col-grid').innerHTML = gruposHeroes().map(gr => {
    return `<div class="col-casa ${gr.cls}"><div class="col-t">${esc(gr.nombre)}</div><div class="col-fila">` + gr.hs.map(k => `<button class="col-h" data-h="${k}" aria-label="Ficha de ${esc(HEROES[k].nombre)}"><img alt="" src="${retratoHeroe(k, HEROES[k].casa === 'aliados' ? 1 : 0, 3)}"><span>${esc(HEROES[k].nombre)}</span></button>`).join('') + '</div></div>';
  }).join('');
}
function abrirColeccion() {
  repintarColeccion();
  showScreen('scr-coleccion');
}
$('b-coleccion').onclick = abrirColeccion;
// Seba (30-10): Patch Notes — historial de cambios de cada versión oficial (la más nueva arriba).
// Al publicar una versión nueva en GitHub, agregar su entrada al principio de PATCH_NOTES.
// Seba (31-10): la descripción del héroe (HEROES.x.desc) se oculta en las fichas mientras la reescribe; queda en config.js
const MOSTRAR_DESC_HEROE = false;
const PATCH_NOTES = [
  { v: 'V22.1', f: '22-12-2026', n: [
    'Ash, Driiar (también como Nephilim), Monh, Biteroi, Parts y el Yeti de Anya: nuevos colores, con más sombra y detalle.',
  ] },
  { v: 'V22.0', f: '22-12-2026', n: [
    'Asedio: el cuerpo de la caja es 10% más chico, así puedes pisarle el borde. Se ve igual.',
    'Vario: el Polvo de estrellas ahora daña la caja.',
  ] },
  { v: 'V21.9', f: '22-12-2026', n: [
    'Salas en Competitivo: ya no se eligen roles. En el draft no puedes tomar una categoría que ya eligió un aliado.',
    'Mina: Takichi, Vatrius, Azka y Reuk ya no cruzan el barranco con sus embestidas; se frenan en el borde.',
  ] },
  { v: 'V21.8', f: '22-12-2026', n: [
    'Mina: ahora están los dos puentes colgantes, el del este y el del oeste.',
    'Mina: un contador en el piso, al centro, muestra cuánto falta para el siguiente carro.',
    'Mina: Parts cruza el barranco con el Gancho. El túnel de Ikik ya no lo cruza.',
    'Sin mensajes bajo el reloj de la partida.',
    'El juego dibuja con menos trabajo y no se pone más pesado en partidas largas.',
  ] },
  { v: 'V21.7', f: '22-12-2026', n: [
    'La mina: cuando el carro entra a la base enemiga ya nadie lo frena ni lo empuja; sigue solo hasta la caja.',
    'Parts, Gancho: al llegar aturde 0,75 s a los enemigos cercanos.',
    'Parts tiene una animación nueva de ataque básico.',
    'Ajustes: vida y estados de tu héroe arriba a la derecha.',
    'Ajustes: en PC puedes cambiar las teclas.',
  ] },
  { v: 'V21.6', f: '22-12-2026', n: [
    'Asedio: mapa nuevo, Mina. Un barranco la parte en dos: se cruza por el puente del centro o por los de los lados. Las balas pasan por encima.',
    'Mina: empuja el carro con dinamita hasta la caja rival y le quitarás 30% de su vida. Mientras más héroes lo empujan, más rápido va; un rival a su lado lo frena. Si nadie lo empuja por 5 segundos, vuelve al medio.',
  ] },
  { v: 'V21.5', f: '22-12-2026', n: [
    'Aturdir, silenciar o encantar varias veces seguidas al mismo héroe vuelve a durar completo.',
  ] },
  { v: 'V21.4', f: '22-12-2026', n: [
    'Biteroi tiene pasiva: cada 4.ª bomba de su ataque básico deja fuego por 2 s que quema 20 de daño.',
    'Parts desarmado e Ikik hecho ratas no capturan ni disputan, y si llevaban la bandera la botan.',
    'Un héroe tragado por Parts no captura ni disputa. Si lleva la bandera la conserva, pero no suma.',
    'La kill de Parts desarmado y de las ratas de Ikik es de quien remata.',
    'Al morir se pierde lo que llevabas juntado para tu pasiva.',
    'Confundido, dormido, congelado, atado, tragado y otros estados ahora tienen ícono.',
    'La selección de héroe se ve completa en horizontal, también en 5v5.',
    'La ficha del héroe muestra solo su categoría y ya no trae la tabla de duelos.',
  ] },
  { v: 'V21.3', f: '22-12-2026', n: [
    'Todos los héroes muestran su pasiva a un costado: cuánto llevas, si está lista o cuánto le falta.',
    'Parts: arreglado que corría muy rápido al llevar a alguien adentro.',
    'Parts: arreglado que la X cancelaba su Rearmado y que el héroe tragado podía salir con ella.',
    'Parts: modelo nuevo.',
    'Driiar: el Nephilim es más grande y tiene aura.',
    'Colección, fichas y sala online aprovechan toda la pantalla en horizontal.',
  ] },
  { v: 'V21.2', f: '22-12-2026', n: [
    'Maidas, Monh, Ash, Biteroi y Driiar vuelven al tamaño de los demás héroes.',
    'Maidas: ahora es un mago viejo, de barba y pelo blancos.',
    'Maidas: nuevo dragón, más grande.',
  ] },
  { v: 'V21.1', f: '22-12-2026', n: [
    'Asedio: la caja ya no tiene escudos. Con 33% de vida o menos resiste 25% del daño; si las dos cajas están así, ninguna resiste.',
    'El equipo que va perdiendo ya no reaparece antes.',
    "Modelos nuevos: Su'rulfar, Maidas, Monh, Biteroi, Ash, Driiar y su Nephilim, y el Yeti de Anya.",
    'Ajustes: volumen de la música y de los efectos, sensibilidad al apuntar, botones a la izquierda o a la derecha y su tamaño.',
    'Crear partida y la sala caben en una sola pantalla.',
  ] },
  { v: 'V21.0', f: '22-12-2026', n: [
    'Todos los héroes tienen 10% más de vida.',
    'Aturdir, silenciar o encantar otra vez al mismo héroe dentro de 5 segundos dura la mitad.',
    'El equipo que va perdiendo reaparece 25% antes.',
    'Asedio: sale un solo campamento de bandidos a la vez, alternando entre oeste y este. El primero a los 45 segundos; el siguiente, 75 segundos después de que lo toman.',
    'Asedio: la caja tiene 4500 de vida y se protege con un escudo al bajar de 66% y de 33%.',
    'Mapa nuevo del Claro.',
    'Música en el menú, la selección y el combate.',
  ] },
  { v: 'V20.5', f: '20-12-2026', n: [
    'Parts: sus escudos se ven en la barra de vida (verde contra básicos, morado contra habilidades).',
    'Parts: muestra el retrato del héroe que lleva adentro.',
  ] },
  { v: 'V20.4', f: '20-12-2026', n: [
    'Nuevo héroe: Parts (Renegados · Tanque). Se cubre con dos escudos que estallan al romperse, se arrastra con su gancho y se traga a un héroe para curarlo o exprimirlo. Al morir se desarma en 5 partes que intentan volver a juntarse.',
  ] },
  { v: 'V20.3', f: '20-12-2026', n: [
    'Fortaleza: sin piedras sueltas en el mapa.',
    'Asedio: los bots se acercan al alcance real de su básico para pegarle a los campamentos y a la caja.',
  ] },
  { v: 'V20.2', f: '20-12-2026', n: [
    'Asedio: la caja está 3% más atrás.',
    'Asedio: quienes atraviesan muros (ulti de Argus y otros) también atraviesan la caja.',
  ] },
  { v: 'V20.1', f: '19-12-2026', n: [
    'Asedio: la caja recibe daño de todo. Las habilidades, invocaciones y torretas le hacen 10% menos. Las habilidades de % de vida le hacen 90.',
    'Asedio: la caja toma quemaduras, venenos y marcas, pero no control.',
    'Asedio: el dardo de Juice envenena la caja; su nube daña y contagia a los rivales cerca de ella.',
    'Asedio: a la 1:30 aparecen campamentos de bandidos al oeste y al este (2 bandidos, 1 arquero y 1 catapulta). Quien los destruye se los gana y marchan contra la caja rival. Vuelven 2 minutos después.',
    'Fortaleza: sin la estatua del centro ni piedras dentro del castillo; portón, brechas y pasos de los costados 15% más anchos.',
    'Fortaleza: cámara 5% más lejos.',
  ] },
  { v: 'V20.0', f: '17-12-2026', n: [
    'Nuevo modo: Asedio, en el mapa Fortaleza (3v3 y 5v5). Rompe la caja del equipo rival.',
    'A la caja solo le hacen daño los ataques básicos y las invocaciones.',
    'Tope de 10 minutos: gana la caja con más vida. Si empatan, muerte súbita.',
  ] },
  { v: 'V19.9', f: '16-12-2026', n: [
    'Arreglo: las partidas largas ya no se ponen lentas con el tiempo.',
    'Clare: sus espíritus son 5 (antes 6), canalizarlos dura 1,2 s (antes 1) y salen solo contra enemigos más cerca (radio 50% menor).',
    'Mop deja de estar disponible por ahora.',
  ] },
  { v: 'V19.8', f: '16-12-2026', n: [
    'Nuevo héroe: Mop (Errantes · Daño). Muñeco de cabeza cosida que alterna katana y dos dagas: con la katana cruza de un corte que quita un cuarto de la vida actual; con las dagas salta a la espalda del rival y lo envenena. Su ulti lo descose: pierde toda su vida y hace el 75% como daño a su alrededor. Sus básicos ralentizan un poco más con cada golpe.',
  ] },
  { v: 'V19.7', f: '15-12-2026', n: [
    'Fichas de héroe con íconos: vida, daño, recarga, velocidad y rango (Melee o Distancia).',
  ] },
  { v: 'V19.6', f: '15-12-2026', n: [
    'Rendimiento: los rayos de Clare y de Henrik se dibujan más livianos.',
  ] },
  { v: 'V19.5', f: '15-12-2026', n: [
    'Clare: el radio en que salen sus espíritus es 10% menor.',
  ] },
  { v: 'V19.4', f: '15-12-2026', n: [
    'Clare: el estallido de la Esfera arcana queda 1,5 s; quien lo toque recibe el daño y el aturdimiento (una vez).',
    'Clare: la Esfera arcana atrae menos en su borde y más fuerte cerca del centro.',
    'Clare: sus espíritus salen 10% más lento.',
    'Anya: el primer hielo de los Picos sale 50% antes; las crecidas siguientes son 25% más lentas.',
    'Anya: el Mini Yeti ralentiza en un radio 15% menor.',
  ] },
  { v: 'V19.3', f: '15-12-2026', n: [
    'Clare: el estallido de la Esfera arcana es 5% más grande.',
  ] },
  { v: 'V19.2', f: '14-12-2026', n: [
    'Clare: el Rayo arcano hace 95 de daño (antes 80).',
    'Clare: la Esfera arcana hace 60 al arrastrar (antes 50) y 155 al estallar (antes 120).',
  ] },
  { v: 'V19.1', f: '14-12-2026', n: [
    'Nuevo héroe: Clare (Aliados · Daño). Maga del grimorio: libera espíritus que persiguen a los enemigos que se acercan, hace caer rayos mágicos que ralentizan y lanza una esfera que arrastra a todos hacia su centro antes de estallar y aturdir. Cuando una habilidad enemiga la daña, gana un espíritu.',
  ] },
  { v: 'V19.0', f: '14-12-2026', n: [
    'Anya: la Ventisca ahora se canaliza (Anya queda quieta). Los enemigos congelados siguen congelados hasta que termina.',
    'Anya: los Picos de hielo crecen 25% más lento.',
    'Anya: el Mini Yeti tiene 200 de vida (antes 220) y solo puede haber uno en la partida a la vez.',
  ] },
  { v: 'V18.9', f: '14-12-2026', n: [
    'Nuevo héroe: Anya (Errantes · Control de zonas). Maga del hielo: sus esquirlas marcan al rival y su básico las hace estallar; levanta picos de hielo que crecen y aturden; su ventisca congela a quien se quede dentro. Al acertar 10 habilidades aparece su Mini Yeti.',
  ] },
  { v: 'V18.8', f: '14-12-2026', n: [
    'Buki: su primera habilidad ahora es Ronda de hojas: giran 10 hojas a su alrededor por 5 s. Cada hoja que toca a un enemigo le hace 10 y lo ralentiza 25% por 2 s; a un aliado le cura 20 y le da +10% de velocidad por 2 s. La hoja se gasta al tocar. Ya no gana velocidad propia.',
    'Buki: los árboles duran toda la partida y botan manzanas sus primeros 10 s. Puede plantar 2 seguidos y luego tiene 30 s de recarga; si planta un tercero, desaparece el primero.',
    'Buki: las manzanas duran 4,5 s en el piso.',
    'Buki: lo que curan sus hojas y manzanas ahora cuenta en su resumen de partida.',
    'Bots: toman las manzanas y hojas de Buki de su equipo.',
    'Bots: a ratos salen libres a buscar pelea; cuando van a un objetivo, se quedan en él hasta tomarlo y no sueltan tan rápido una pelea.',
  ] },
  { v: 'V18.7', f: '13-12-2026', n: [
    'Nuevo mapa en Captura la bandera: Santuario (3v3 o 5v5). Santuario nocturno con tres altares, uno al norte y dos al sur. El equipo que domina 2 altares llena su medidor en 2 min; con los 3, en 1 min 30 s. Con 1 o ninguno no carga. Parado en tu base te curas 5 de vida por segundo.',
    'Santuario: un altar se toma quedándose 3 s dentro sin rivales (más rápido con aliados). Al tomarlo, cura 50 una sola vez a los aliados que estén dentro.',
    'Santuario: dos portales, uno al medio del camino de abajo y otro arriba del altar norte. Quédate 1,25 s en uno y apareces en el otro; lo pueden usar todos a la vez, aliados y enemigos.',
    'Nuevo héroe: Buki (Errantes · Soporte). Tanuki con sombrero de arroz: su remolino arrastra y frena a los enemigos, su árbol esconde a los aliados y bota manzanas que curan, y sus dardos de sueño duermen al rival. Deja hojas que curan a sus aliados.',
    'Nuevo héroe: Henrik (Aliados · Control de zonas). Inventor con brazo robótico y rayos amarillos: invoca a Butler, su robot ayudante; planta un dron que encadena a los rivales (+10% de daño recibido; si se alejan, 40 y aturdidos); su ulti es una tormenta que crece y lo acelera. Una vez por partida pone 2 portales para su equipo (botón 4).',
    'Competitivo: en los picks, los héroes parten ordenados por categoría.',
    'Competitivo: no se puede banear una categoría que el rival ya eligió (ya no puede repetirla).',
    'Santuario: tope de 10 min; gana el medidor más lleno. Si están iguales, muerte súbita: gana quien saque 1% de ventaja o deje sin héroes en pie al rival.',
  ] },
  { v: 'V18.6', f: '12-12-2026', n: [
    'Se quitó la tabla de matchups. En su lugar, un botón ordena los héroes por casa o por categoría (en el draft y en Héroes).',
  ] },
  { v: 'V18.5', f: '12-12-2026', n: [
    'Aracnida: nuevo aspecto (viuda negra con patas de araña, ojos rojos y el reloj de arena en el corsé).',
    'Aracnida · Tejer: telarañas nuevas, más detalladas.',
    'Aracnida · Mordida venenosa: ahora se ven unos colmillos gigantes que se cierran sobre la presa.',
  ] },
  { v: 'V18.4', f: '12-12-2026', n: [
    'Salas en Competitivo: cada jugador elige su rol principal y secundario (botón al lado de su nombre). La partida empieza cuando el equipo tiene roles distintos suficientes.',
    'Draft competitivo en salas: cada jugador solo puede elegir héroes de sus 2 roles, sin repetir categoría con su equipo.',
  ] },
  { v: 'V18.3', f: '12-12-2026', n: [
    'Jugar con bots: también se puede elegir Casual o Competitivo.',
  ] },
  { v: 'V18.2', f: '12-12-2026', n: [
    'Salas: nuevo paso «Partida», Casual o Competitivo (el draft sigue siendo Libre o Con baneos).',
    'Competitivo: un equipo no puede repetir categoría (Daño, Tanque, Soporte, Control de zonas, Combate).',
    'Competitivo con baneos: cada equipo puede banear como máximo 1 Tanque y 1 Soporte.',
    'La ficha de cada héroe muestra su categoría.',
  ] },
  { v: 'V18.1', f: '12-12-2026', n: [
    'Kazaro · Arena de la estepa: el enemigo que muere encerrado ya no reaparece dentro de la arena.',
    'Captura la bandera: el medidor ya no muestra 100% antes de ganar; al llegar al 100% el equipo gana de inmediato.',
    'Ronin: espada dentada y dibujo más nítido.',
    'Reuk: pelo con mechones plateados y pañuelo claro.',
  ] },
  { v: 'V18.0', f: '10-12-2026', n: [
    'Héroe nuevo: Ronin (Renegados), soldado infernal. Levanta púas del infierno que aturden, arrastra con su látigo y se lleva a un enemigo a su arena demoníaca para un duelo.',
    'Maya: velocidad de movimiento 132 (antes 160), igual a la del héroe más rápido.',
  ] },
  { v: 'V17.9', f: '10-12-2026', n: [
    'Maya · Copia fantasmal: dura 5 s (antes 5,5) y cura 25 por segundo (antes 30).',
    'Maya · Jarrones encantados: los fantasmas curan 45 (antes 75) y hacen 45 de daño (antes 50).',
    'Maya · Jarrones encantados: el héroe que no puede recibir otro fantasma por un momento muestra un fantasmita tachado sobre la cabeza.',
  ] },
  { v: 'V17.8', f: '10-12-2026', n: [
    'Maya · Copia fantasmal: si el héroe que cura ya tiene la vida llena, se va con otro herido de su radio (primero otro aliado; si no hay, Maya).',
  ] },
  { v: 'V17.7', f: '10-12-2026', n: [
    'Maya · Jarrones encantados: aparecen de a uno (cada 0,25 s). Al aparecer empujan fuera al héroe que quedó encima y solo se pueden romper desde los 0,5 s.',
    'Maya · Jarrones encantados: un héroe que recibe un fantasma no recibe otro por un momento (1 s los enemigos, 0,5 s los aliados). Un fantasma que no encuentra a quién ir en 2 s desaparece.',
    'Maya · Reserva de té: ahora se ve una taza al costado de Maya que se llena con las cargas.',
  ] },
  { v: 'V17.6', f: '10-12-2026', n: [
    'Héroe nuevo: Maya (Aliados), maga aventurera de apoyo. Ataca con vapor de té.',
    'Maya · Copia fantasmal: su copia sigue a un aliado (prefiere a otro antes que a Maya) y lo cura 30 por segundo durante 5,5 s. Nada la daña ni la frena.',
    'Maya · Tetera rota: tetera en parábola que hace 50 de daño y se rompe en 3 pedazos hacia adelante; cada uno aturde 0,75 s al primer enemigo que toca.',
    'Maya · Jarrones encantados (ulti): fila de jarrones hasta el borde del mapa. El enemigo que pasa por uno lo rompe y queda 33% más lento 2 s; de cada jarrón salen un fantasma que cura 75 a un aliado y otro que persigue a otro enemigo (50 de daño y el mismo lento).',
    'Maya · Reserva de té (pasiva): cada curación a un aliado le da 1 carga; con 10, un golpe que la mataría la deja con 100 de vida (10 s de recarga).',
  ] },
  { v: 'V16.9', f: '07-12-2026', n: [
    'Si un jugador sale de una partida online (en el draft o jugando), un bot toma su lugar con su héroe.',
  ] },
  { v: 'V16.2', f: '07-12-2026', n: [
    'Cumbre: las rocas del paso tiemblan 3,75 s antes de explotar (antes 5 s).',
  ] },
  { v: 'V16.1', f: '07-12-2026', n: [
    'Cumbre: las rocas del paso se derrumban a los 2:50 (antes 3:30).',
    'Cumbre: los dos puntos de Heleo se ven siempre; el apagado queda café hasta que se enciende.',
    'Cumbre: si quien lleva la bandera pasa 20 s fuera de su base, la bandera vuelve al centro.',
    'Bots en la Cumbre: rodean las rocas en vez de quedarse pegando a través de ellas, usan los caminos que abre el paso, persiguen al portador rival y defienden su base cuando tienen la bandera.',
  ] },
  { v: 'V15.7', f: '06-12-2026', n: [
    'Hamsa · Viento de aventura: durante la ulti sus habilidades se recargan en 0,3 s (antes 0,5 s).',
  ] },
  { v: 'V15.0', f: '05-12-2026', n: [
    'Hamsa · Orbe errante: dura 1 s en vuelo (viaja más lento, mismo alcance) y ya no atraviesa ningún muro (tampoco el de Maidas).',
  ] },
  { v: 'V14.9', f: '05-12-2026', n: [
    'Hamsa · Orbe errante: viaja 5% más lento.',
  ] },
  { v: 'V14.7', f: '05-12-2026', n: [
    'Zinro: la trampa ahora bloquea el Orbe de Hamsa (lanzarlo y saltar a él) y ya no bloquea la ulti de Reuk.',
  ] },
  { v: 'V14.6', f: '05-12-2026', n: [
    'Nuevo héroe: Reuk (Errantes), luchador · espadachín. Avanza dando tres golpes que dejan vulnerable al último alcanzado, abre a su alrededor un círculo que daña, ralentiza y silencia, y en su ulti encadena hasta tres cortes que cruzan el campo.',
    'Nuevo héroe: Hamsa (Errantes), mago · explorador. Lanza un orbe al que puede saltar, dispara un rayo que cruza todo el mapa y en su ulti recarga sus habilidades casi al instante.',
    'La trampa de Zinro también bloquea el Avance y la ulti de Reuk.',
  ] },
  { v: 'V14.5', f: '05-12-2026', n: [
    'Duelos por equipos: el tiempo para reaparecer sube de a 2,5 s por muerte (antes de a 3 s).',
  ] },
  { v: 'V14.4', f: '05-12-2026', n: [
    'Ton: vida 400 → 390.',
    'Ton · Ronda de la casa: las botellas siguen 20% menos al objetivo, y la poza de vino empieza a pegar 0,5 s después del golpe de la botella (antes pegaba al mismo tiempo).',
    'Ton · Resaca feliz: recupera 5 de vida (antes 10) cuando un héroe enemigo queda confundido, como máximo una vez cada 2 s.',
  ] },
  { v: 'V14.1', f: '05-12-2026', n: [
    'Nuevo modo: Captura la bandera, en el mapa nuevo Cumbre (3v3 o 5v5). La bandera aparece al centro y se puede tomar desde los 25 s; mantenerla en tu base llena tu medidor (90 s) y gana quien lo llena, o quien lo tenga más lleno a los 10 min.',
    'Cumbre: un punto de Heleo cura 30 de vida por segundo a quien esté encima (se enciende al norte o al sur, al azar); desde la 1:30 baja neblina que oculta a los que están lejos, y a los 3:30 se derrumban rocas que abren nuevas entradas.',
    'Nuevo: partidas 5v5 contra bots y online (en duelo, 50 kills para ganar).',
    'Nuevo menú para elegir partida: primero el modo de juego, después el mapa, los equipos y el draft.',
    'Se quitó el modo Aventura.',
  ] },
  { v: 'V14.0', f: '03-12-2026', n: [
    'Tenebris · Siega: rompe todos los escudos, también la Coraza del abismo de Arkion.',
  ] },
  { v: 'V13.9', f: '03-12-2026', n: [
    'Arkion · Tormenta contenida: los golpes de invocaciones (esqueletos, gólems, ratas, clones e ilusiones; no torretas) también pueden hacer caer el rayo, y el rayo puede caer sobre invocaciones enemigas cercanas.',
  ] },
  { v: 'V13.7', f: '03-12-2026', n: [
    'Ikik: velocidad 155 → 157 y recarga del básico 1,15 → 1,05.',
    'Ikik · Martillazo real: 15% más rápido y 15% más largo (200 → 230). El daño ahora cae justo cuando el bastón toca el piso.',
    'Ikik · Cetro saltarín: cada caída deja 1 marca de la pasiva.',
  ] },
  { v: 'V13.6', f: '03-12-2026', n: [
    'Ikik · Madriguera: ya no da velocidad extra y su alcance baja 10% (300 → 270). Bajo tierra avanza siempre (no puede quedarse quieto) y lo diriges con el movimiento. Pasa bajo los muros, salvo el muro de Nymora y la arena de Kazaro.',
  ] },
  { v: 'V13.5', f: '03-12-2026', n: [
    'Nuevo héroe: Ikik (Renegados), luchador · desgaste. Sus básicos marcan a los enemigos, aplasta en línea con un martillazo, escarba un túnel que deja ratas y en su ulti salta tres veces sobre su cetro. Al morir se deshace en ratas que pueden devolverle la vida.',
    'La trampa de Zinro también bloquea la Madriguera y el Cetro saltarín de Ikik.',
  ] },
  { v: 'V13.4', f: '03-12-2026', n: [
    'Ton: las botellas de su ulti siguen 10% menos al objetivo.',
  ] },
  { v: 'V13.3', f: '03-12-2026', n: [
    'Ton: las botellas de su ulti siguen un poco menos al objetivo (5% menos).',
  ] },
  { v: 'V13.1', f: '03-12-2026', n: [
    'Nuevo héroe: Arkion (Renegados), tanque · control. Se cubre con un escudo, enciende el piso a su alrededor (más daño y velocidad por cada enemigo dentro) y su ulti obliga a los enemigos que toca a ir a pegarle mientras recibe menos daño.',
    'Ton: cegado por el Ocaso de Smok, su ulti igual lanza botellas a los héroes en rango y ahora las ve salir.',
  ] },
  { v: 'V12.9', f: '02-12-2026', n: [
    'Nuevo héroe: Miller (Aliados), tirador · control. Rueda disparando a los enemigos cerca, lanza una granada que confunde o aturde y, en su ulti, se planta a apuntar tres tiros que hacen daño según la vida actual.',
    'Nuevo héroe: Ton (Errantes), pelea · apoyo. Bebe para curarse y correr antes de eructar un aturdimiento, rueda barriles que dejan vino y en su ulti lanza botellas que dañan a enemigos y curan a aliados.',
    'La trampa de Zinro también bloquea la Rodada de Miller.',
  ] },
  { v: 'V12.8', f: '01-12-2026', n: [
    'Nymora: la Unión de savia cura 35 por segundo a un aliado (antes 20); el daño a enemigos sigue en 20 por segundo.',
    'Nymora: el Muro de los antiguos se ve mucho más (más alto, más brillante y con la base marcada).',
  ] },
  { v: 'V12.7', f: '01-12-2026', n: [
    'Nymora: Muro de los antiguos rehecho — durante 4 s dejas el muro detrás de ti mientras caminas, con la forma que quieras, hasta un largo 50% mayor que el muro anterior (vuelve a apretar para terminarlo antes).',
    'Nymora: arreglado que la Unión de savia hacía correr muy rápido al héroe unido.',
  ] },
  { v: 'V12.6', f: '01-12-2026', n: [
    'Zinro: las trampas también bloquean la Unión de savia de Nymora mientras dura el efecto.',
  ] },
  { v: 'V12.5', f: '01-12-2026', n: [
    'Héroe nuevo: Nymora (Errantes), hada del bosque que cura con sus mariposas: Trueque del bosque (cambia de lugar con un héroe), Unión de savia (se une a un héroe y lo cura o lo daña sin poder ser dañada) y Muro de los antiguos (ulti: muro que nada cruza, ni proyectiles de ulti).',
  ] },
  { v: 'V12.4', f: '01-12-2026', n: [
    'Zinro: la Bola rúnica de Argus pasa por encima de las trampas sin activarlas; si Argus ya está atrapado, no puede usarla.',
  ] },
  { v: 'V12.3', f: '01-12-2026', n: [
    'Argus: el Rayo rúnico llega 15% más lejos (400 → 460) y atraviesa a los enemigos (los muros lo siguen cortando): 20 de daño por segundo a cada uno, y 10 al tocar a cada enemigo (una vez por activación, cada 5 s como mucho por enemigo).',
    'Zinro: las trampas de la ulti dejan a tierra al atrapado mientras dura el efecto (3 s): no puede usar saltos, cargas, embestidas ni teletransportes, y si estaba en medio de uno se corta.',
  ] },
  { v: 'V12.2', f: '01-12-2026', n: [
    'Héroes nuevos: Juice (Renegados), envenenador con nube de gas, frascos y un dardo que contagia; y Zeek (Renegados), payaso que rueda en fuego, levanta columnas y respira llamas.',
  ] },
  { v: 'V12.0', f: '28-11-2026', n: [
    'Azka: los pétalos del Campo de pétalos ahora son pétalos de sakura que vuelan con el viento (giran, se dan vuelta y se mueven en remolino); el campo dura 7 s (antes 6).',
  ] },
  { v: 'V11.9', f: '28-11-2026', n: [
    'Héroe nuevo: Azka (Errantes), espadachina que corre con la katana envainada: Iai (corte en línea con un 2.º corte), Sombras de sakura (2 copias) y Campo de pétalos (ulti).',
  ] },
  { v: 'V11.7', f: '28-11-2026', n: [
    'Kaio: Gancho K.O. canaliza 1 s (antes 1,25).',
    'Gaia: Disco 40/80/120 de daño (antes 50/100/125) y aturde 0,75/1/1,25 s (antes 1/1,5/2).',
    'Argus: Salto rúnico con 1 sola carga.',
    'Beast: la pasiva regenera 7 por segundo (antes 10).',
    'Pippin: Bolsa recarga 9 s (antes 8).',
    'Bipper: si los dos misiles aciertan, la recarga baja a 1,5 s (antes 1); ya no cura al matar.',
    'Smok: Hundido dura hasta 2,5 s (antes 4). Ocaso: solo daña a los enemigos cerca de Smok (50 por segundo); lejos, nada.',
    'Vario: Caja mágica recarga 66 s (antes 71) y dura 4,5 s (antes 4).',
    'Vatrius: básico +1. Sed de sangre: +6% de la vida máxima del enemigo (antes 5% de la actual); el 3.º golpe sigue curando lo que hace.',
    'Tenebris: si el Alma errante maldice a un enemigo, durante 2 s puedes volver a apretar para aparecer a su espalda.',
    'Shai: Salto del juicio 90 de daño (antes 85).',
    'Arácnida: Tejer con 2 cargas que vuelven de a una; hasta 2 telas a la vez, separadas entre sí.',
    'Kazaro: mientras gira (Decimar) puede usar sus otras habilidades; el círculo del giro se ve mucho más.',
    'Trelgon: pasiva +5% de velocidad por enemigo cerca (antes 3%); la ulti atrapa con raíces a los 1,5 s (antes 2).',
    'Aldor: cada eco de la ulti aturde 1 s (aparte del choque contra un muro).',
    'Eliza: Lluvia de estrellas recarga 11 s (antes 9).',
    'Celular: se quitó el recuadro de vida y ulti de arriba a la derecha.',
  ] },
  { v: 'V11.6', f: '28-11-2026', n: [
    'Inicio: botón «Actualizar a la última versión». Si hay una versión más nueva en el servidor, el botón lo avisa y late.',
  ] },
  { v: 'V11.5', f: '28-11-2026', n: [
    'Kazaro, rework visual: modelo nuevo de guerrero de las dunas, hermano de Hazak (pelo largo, bufanda, tatuajes y ojos azules que brillan), corte de lanza en media luna azul que alterna de lado y giro de lanza con estelas azules.',
  ] },
  { v: 'V11.4', f: '27-11-2026', n: [
    'Héroes nuevos: Hazak (Renegados), guerrero de las dunas con dos cimitarras y furia de sangre; Pippin (Errantes), bandido de sombra que roba monedas y deja dobles de oro.',
    'Om: el Sacrificio marca en verde el radio en que cura a los aliados.',
  ] },
  { v: 'V11.3', f: '26-11-2026', n: [
    'Héroes nuevos: Argus (Aliados), mago de runas con maná; Eliza (Renegados), hechicera de la noche y las estrellas; Om (Aliados), guardián de piedra con tótem y murallas.',
    'Argus: el Rayo rúnico se corta en los muros (no es de ulti); la Bola rúnica y el Salto los cruzan.',
  ] },
  { v: 'V11.1', f: '25-11-2026', n: [
    'Xerxius: Estallido rúnico estalla 0,2 s antes (1,05 → 0,85 s).',
    'Bipper: tras la explosión del robot, las piezas caen un 33% más lejos del centro.',
  ] },
  { v: 'V10.9', f: '25-11-2026', n: [
    'Bipper: velocidad en el robot 109 → 106.',
  ] },
  { v: 'V10.8', f: '25-11-2026', n: [
    'Kazaro: la Lanza errante choca con los muros (Maidas y Aldor) y queda clavada antes del muro; al volver, si un muro la corta, cae ahí. Si la lanza ya está al otro lado de un muro, Kazaro sí puede saltar por encima.',
  ] },
  { v: 'V10.7', f: '25-11-2026', n: [
    'Muros (Maidas y Aldor): son un freno total para todo proyectil que no sea de ulti, sea físico o mágico (los disparos de la torreta de ulti de Jürgen pasan; los de las torretas de Lire no). Los misiles de Bipper y la daga que vuelve de Shai también se frenan.',
    'Ann, Ráfaga: no daña a través de los muros.',
    'Tenebris, Siega: rompe todos los escudos y ya no bloquea las habilidades de escudo.',
  ] },
  { v: 'V10.6', f: '25-11-2026', n: [
    'Arreglo: la Erupción mostraba el chorro de agua del géiser de Ora en vez de sus géiseres de magma (los dos efectos tenían el mismo nombre interno).',
    'Arreglo: el muro de Aldor ahora también frena los misiles de Bipper, como al resto de los proyectiles que no son de ulti.',
  ] },
  { v: 'V10.5', f: '25-11-2026', n: [
    'Kaio, Ráfaga de puños: arreglado — los golpes potenciados no se contaban, así que no aturdían ni estallaba la energía. Ahora cada golpe aturde 0,5 s y al usar el 4.º estalla: 20 de daño por cada golpe potenciado que recibió cada enemigo (80 si le diste los 4).',
    'Bipper: velocidad en el robot 109. Misiles: si los dos alcanzan a su objetivo, la recarga baja a 1 s.',
    'Biteroi: vuelve a tener el mismo tamaño que su modelo anterior (mismas proporciones).',
    'Trelgon: modelo 10% más grande.',
  ] },
  { v: 'V10.4', f: '24-11-2026', n: [
    'Biteroi: nuevo aspecto, más oscuro — científico calvo y dañado, con gafas rajadas, un ojo quemado que brilla y bata manchada. Conserva su bomba con mecha.',
    'Biteroi: minas con un diseño nuevo (carcasa remachada con foco rojo que parpadea).',
    'Biteroi, Gran bombazo: ya no daña a los aliados (a Biteroi sí). El último segundo aparece un «!» grande en el centro de la zona.',
  ] },
  { v: 'V10.3', f: '24-11-2026', n: [
    'Nuevo héroe: Kaio (Aliados), peleador eléctrico de puños. Nuevo héroe: Bipper (Renegados), enano en su robot de combate: si el robot cae, sigue a pie y puede recuperarlo.',
    'Maidas, Sangre real: ahora recupera 25 de vida cada 3 habilidades (antes, con cada habilidad).',
    "Su'rulfar: vida 430 → 425. Mayhem: recarga 41 → 51 s.",
    'Ann: velocidad 126 → 123 y modelo 15% más chico. Paraguas abierto: mientras dura no puede atacar ni usar habilidades. Tormenta de seda: el disparo final es más claro y 10% más grande.',
    'Xerxius: velocidad 110 → 108, daño básico 26 → 25. Estallido rúnico: tarda 0,3 s más en estallar, radio −5% y recarga +0,5 s.',
    'Vatrius: daño básico +1. Lei: daño básico −2.',
    'Bambaa: +1 s de recarga en todas sus habilidades.',
    'Lire: vuelve su pasiva Savia del bosque (se había cambiado por error por la de Xerxius). Fuga dura 3,5 s. Las torretas disparan al ritmo de ataque actual de Lire: aprovechan cualquier aumento de velocidad de ataque mientras dure.',
    'Ora, Burbuja de marea: lista en 1 s (antes 2) y dura 4 s (antes 4,5). Se ve mucho más al formarse, mientras funciona y al reventar.',
  ] },
  { v: 'V10.1', f: '23-11-2026', n: [
    'Nuevo héroe: Xerxius, guardián del bosque con báculo. Estallido: carga un sello y explota (puede caminar mientras carga). Raíces: enreda a los enemigos en una zona. Ulti Natura: un orbe que cruza el mapa. Pasiva Savia: potencia las curas.',
    'Nueva heroína: Ann, con su paraguas. Ráfaga: el paraguas gira y suelta estallidos al frente. Paraguas: lo abre, bloquea proyectiles por delante y da 75 de escudo. Ulti Tormenta: salta bajo el paraguas con lluvia y al caer dispara de vuelta por el camino. Pasiva Duelo: −5% de daño recibido en 1 contra 1.',
  ] },
  { v: 'V10.0', f: '22-11-2026', n: [
    'Nuevo héroe: Zinro (Errantes), cazador de las montañas con su halcón. Básico doble: cuchillo cuerpo a cuerpo o kunai a distancia. Volea: boleadora que aturde y ata al enemigo con lo que tenga detrás. Llamada al halcón: patrulla una gran zona, revela lo invisible y las trampas, y con un segundo toque cae en picada. Ulti Cazador maestro: hasta 3 trampas invisibles en 15 s.',
    'Zinro, Presa acorralada: los enemigos bajo cualquier control reciben 2% más de daño.',
    'Habilidades que se pueden volver a apretar (halcón y trampas de Zinro, Hundido de Smok, carga de Golagore, etc.): el botón ya no muestra la recarga mientras se pueda usar de nuevo; brilla en dorado con ↻ (o ×n con las trampas que quedan).',
  ] },
  { v: 'V9.9', f: '19-11-2026', n: [
    'Arena de entrenamiento: el tótem de Bambaa ahora se activa al dañar a los muñecos (antes no lanzaba rayos ahí; en partidas sí funcionaba).',
  ] },
  { v: 'V9.8', f: '18-11-2026', n: [
    'Avisos de kill: ahora son chicos y van arriba a la izquierda (PC y celular): retrato del que mata, una espada y el retrato del que muere en gris, con el color de su equipo.',
    'Selección de héroe (libre y draft): solo retratos agrupados por casa. En PC la ficha sigue a la derecha; en celular, tocar un retrato abre una ventana con la ficha y el botón para elegir o banear.',
    'Draft con baneos: los turnos se ven como fichas BAN / PICK (el baneado aparece en su ficha) y los bans de cada equipo van en su columna, abajo.',
  ] },
  { v: 'V9.7', f: '18-11-2026', n: [
    'Rin: el anillo de Espadas espirituales y las espadas que deja la Danza de espadas duran 4,5 s (antes 4).',
  ] },
  { v: 'V9.6', f: '17-11-2026', n: [
    'Smok: los clones duran 6 s (antes 7).',
    'Rin: el básico hace 26 de daño (antes 24).',
  ] },
  { v: 'V9.5', f: '17-11-2026', n: [
    'Smok, Ocaso: los enemigos ven un 5% menos (130 → 123,5) y el daño aumentado empieza más cerca (160 → 144).',
    'Smok, Ocaso: indicador de daño para el cegado — el borde de su visión late en rojo con cada golpe; con Smok cerca (50/s) late el doble de rápido, más grueso y con un segundo anillo.',
  ] },
  { v: 'V9.4', f: '17-11-2026', n: [
    'Rin, Estocada: alcanza un 10% más (190 → 209) y el indicador de apuntado llega justo hasta donde llega la estocada.',
    'Rin, Estocada: sin apuntar a mano, apunta primero al enemigo marcado o a la espada propia más cercana a su alcance (los bots también la usan así).',
    'Rin, Danza de espadas: cada 1 s, dañar a un enemigo deja una espada espiritual donde fue dañado (hasta 6 por ulti, duran 4 s); la Estocada puede saltar hasta ellas.',
  ] },
  { v: 'V9.3', f: '17-11-2026', n: [
    'Nuevo héroe: Rin (Aliados), esgrimista veloz con rapiera de luz. Estocada: golpe en línea instantáneo; si toca a un marcado o a una de sus espadas, salta hasta ahí y se recarga, y repetirla sobre el mismo enemigo hace más daño. Espadas espirituales: lanza una espada que levanta un anillo de espadas que dañan, frenan y marcan. Ulti Danza de espadas: un anillo de espadas gira a su alrededor por 6 s y corta a quien toca.',
    'Rin, Marca de esgrima: sus habilidades marcan a los enemigos; la Estocada salta hasta un marcado y le hace +10.',
  ] },
  { v: 'V9.2', f: '16-11-2026', n: [
    'Smok, Hundido: las quemaduras, venenos y maldiciones que ya tenía siguen haciéndole daño estando hundido, por el tiempo que les quedaba. Nada nuevo lo alcanza, pero sí le llegan curas y escudos aliados.',
    'Smok: el daño del básico baja de 30 a 28.',
  ] },
  { v: 'V9.1', f: '16-11-2026', n: [
    'Nuevo héroe: Smok (Errantes), sombra de humo. Hundido: se hunde hasta 4 s dejando un clon y reaparece con 50 de daño y confusión. Esfera de humo: nube que crece, silencia, frena y deja un clon. Ulti Ocaso: los enemigos solo ven a su alrededor y reciben 25/s (50/s con Smok cerca).',
    'Smok, Ecos de humo: cada 4.º básico que acierta deja un clon; si los enemigos destruyen un clon, sus habilidades (menos la ulti) se recargan 0,5 s.',
  ] },
  { v: 'V9.0', f: '14-11-2026', n: [
    'Salas online: se quitan los servidores públicos de retransmisión de la V8.9; la conexión vuelve a ser como en la V8.8.',
  ] },
  { v: 'V8.8', f: '13-11-2026', n: [
    'Bambaa, Muñeco vudú: dura 15 s en vez de 30 (sigue invisible y con 2 cargas).',
  ] },
  { v: 'V8.7', f: '13-11-2026', n: [
    'Bambaa, Calaca de humo: el daño baja de 100 a 75.',
  ] },
  { v: 'V8.6', f: '13-11-2026', n: [
    'Bambaa: recupera la cara. Sigue igual de chica, pero ahora se achica quitando filas y columnas lejos de la cara, la olla y el cuervo, en vez de escalar parejo.',
  ] },
  { v: 'V8.5', f: '13-11-2026', n: [
    'Bambaa: el modelo se achica un poco más (×0,75 → ×0,7), apenas más alta que Karilthal.',
  ] },
  { v: 'V8.4', f: '13-11-2026', n: [
    'Bambaa: el modelo se ve más pequeño (tamaño de Vatrius o Maidas); el diseño no cambia.',
    'Trelgon: el modelo se ve más grande (×1,15 → ×1,35).',
  ] },
  { v: 'V8.3', f: '13-11-2026', n: [
    'Bambaa, Ancestro olvidado: el radio del tótem crece un 10% (320 → 352).',
  ] },
  { v: 'V8.2', f: '13-11-2026', n: [
    'Bambaa, Ancestro olvidado: cada habilidad aliada activa el tótem una sola vez por enemigo mientras el tótem dure. Volver a lanzar la misma habilidad (o sus golpes siguientes: giros de Driiar, polvo de Vario, corazones…) no lo activa de nuevo; hace falta un tótem nuevo. Del lado enemigo no cambia: cada habilidad que lancen dentro del radio dispara su rayo.',
  ] },
  { v: 'V8.1', f: '13-11-2026', n: [
    'Bambaa, Ancestro olvidado: el daño continuo de habilidades (polvo del muñeco vudú, arena de Kiro, polvo de estrellas de Vario, rastro de fuego de Golagore…) ahora también activa el tótem, pero cada lanzamiento de una habilidad aliada lo activa una sola vez por enemigo. Antes los polvos y la arena no lo activaban, y el polvo de Vario lo activaba cada 0,5 s.',
  ] },
  { v: 'V8.0', f: '13-11-2026', n: [
    'Bambaa, Muñeco vudú: el polvo hace 1,5 de daño cada 0,1 s (antes 3): 15 por segundo, hasta 45 caminando y 60 plantado.',
  ] },
  { v: 'V7.9', f: '13-11-2026', n: [
    'Bambaa, Muñeco vudú: dos formas bien separadas. Caminando (topa a un enemigo, o llega a su punto con un enemigo ya en el radio): polvo 3 s y encanto 1 s. Plantado (trampa invisible que alguien pisa después): polvo 4 s y encanto 2 s. Antes, un muñeco tirado encima de un enemigo se plantaba y estallaba al instante con el encanto de 2 s.',
    'Arreglado: el círculo de runas de Æthar (sello y ulti) se dibujaba con el pentagrama del tótem de Bambaa.',
  ] },
  { v: 'V7.8', f: '13-11-2026', n: [
    'Vario, Encanto: el corazón central encanta 2 s (antes 1,5) y los laterales 1 s (antes 0,75).',
  ] },
  { v: 'V7.7', f: '13-11-2026', n: [
    'Bambaa, Muñeco vudú (rework): ya no confunde ni maldice. Al activarse deja un polvo vudú por 4 s que hace 3 de daño cada 0,1 s (30 por segundo) a quien esté dentro, y encanta a los héroes enemigos del radio: caminan al 50% hacia el muñeco. Plantado y pisado: encanto de 2 s. Si topa a un enemigo mientras camina, estalla igual, pero el encanto dura 1 s. Siguen siendo 2 muñecos como máximo y la recarga empieza con el segundo.',
  ] },
  { v: 'V7.6', f: '13-11-2026', n: [
    'Golagore, Coraza de magma: el escudo de la pasiva sube de 20 a 30.',
  ] },
  { v: 'V7.5', f: '13-11-2026', n: [
    'Nuevo héroe: Bambaa (Errantes), bruja del vudú con su olla, su cuervo y su bastón.',
    'Bambaa — Amuletos viejos (pasiva): los efectos de control enemigos le duran 5% menos.',
    'Bambaa — Muñeco vudú: camina hasta el punto elegido; si topa a un enemigo, lo maldice (30 por segundo por 2 s). Si no, se planta invisible por 30 s: el primer enemigo que entra confunde y maldice a todos los del radio por 3 s. 2 cargas, máximo 2 en el mapa.',
    'Bambaa — Calaca de humo: persigue al enemigo más cercano a donde apuntas hasta 3 s; 100 de daño y 2 s de silencio. Si alcanza a un héroe, Bambaa gana +25% de velocidad por 2 s.',
    'Bambaa — Ancestro olvidado (ulti): tras 1 s levanta un tótem por 10 s con un radio enorme. Cada habilidad que lance un enemigo dentro recibe un rayo (100, +75 por cada habilidad anterior); cada habilidad aliada que alcanza a un enemigo dentro, otro rayo (25, +25 por vez).',
    'Golagore: nueva cabeza.',
    'Golagore, Embestida ígnea: deja un rastro de fuego que dura 3 s; cada segundo que un enemigo lo pisa recibe 25. Si lo aturden durante la carga, recupera la mitad de la recarga.',
    'Golagore, Hachazo volcánico: por cada enemigo aturdido con el centro gana 50 de escudo por 4 s (se suma al de su pasiva).',
  ] },
  { v: 'V7.4', f: '13-11-2026', n: [
    'Kiro, Pozo de arena: se quitan las 4 líneas del remolino que se juntaban en el centro.',
  ] },
  { v: 'V7.3', f: '13-11-2026', n: [
    'Menú: se quita el botón Sorpréndeme de Jugar con bots.',
  ] },
  { v: 'V7.2', f: '13-11-2026', n: [
    'Nuevo héroe: Golagore (Renegados), gigante de roca y magma con un hacha a dos manos.',
    'Golagore — Coraza de magma (pasiva): si golpea a 2 o más enemigos a la vez, gana un escudo de 20 por 4 s (se renueva, no se acumula) y su siguiente habilidad quema 25 en 2 s a cada enemigo que alcanza.',
    'Golagore — Embestida: corre en línea recta hasta 3,5 s, 20% más rápido; al chocar con un enemigo o un muro (o al volver a apretar) golpea delante: 50 de daño y 0,5 s aturdido a todos. Un aturdido la corta.',
    'Golagore — Hachazo: salta hacia un punto (no le afecta el control en el aire) y cae: 100 de daño en el área y 120 + 1,5 s aturdido en el centro.',
    'Golagore — Núcleo de magma (ulti): camina al 50%, recibe 60% menos de daño y frena 50% a los enemigos cerca; al volver a apretar (o si lo aturden o silencian) explota: 50 + 25 por segundo + el daño que guardó, repartido entre los enemigos dentro.',
    'Nuevo mapa: Volcán (1v1, 2v2 y 3v3). Un 20% más amplio, con rocas que frenan cuerpos y disparos (como el muro de Aldor), ríos de lava que no se cruzan caminando, círculos al noroeste y al sureste, y un jefe de lava al centro: el equipo que lo derrota gana +5 de vida por segundo y +5% de daño por 1 minuto.',
    'Menú inicial nuevo: cuatro puertas (Jugar online, Jugar con bots, Arena de entrenamiento y Aventura). En Jugar con bots eliges modo, mapa y draft con botones que se marcan al elegir, con una vista del mapa; Sorpréndeme elige modo y mapa al azar. En la sala online se elige el mapa.',
  ] },
  { v: 'V7.0', f: '13-11-2026', n: [
    'Nuevo héroe: Kiro (Errantes, asesino), espadachín del desierto con cimitarra y máscara.',
    'Kiro — Paso en falso (pasiva): 5% de esquivar por completo un ataque básico enemigo; tras esquivar, 3 s sin poder volver a hacerlo.',
    'Kiro — Corte del viento: hasta 3 carreras cortas (2 s para cada una) que hacen 45 a todos los que cruza y suman una acumulación; con 3, aturdido 1 s y 25 de daño extra. Los muros lo frenan.',
    'Kiro — Pozo de arena: arena movediza a sus pies por 4,5 s que daña y frena cada vez más (hasta 40%). Dentro, tras 0,8 s quieto se vuelve invisible; cada vez que se oculta, su siguiente básico hace +10 (hasta 3 por pozo).',
    'Kiro — Tormenta de arena (ulti): sus próximos 3 básicos (en 10 s) se potencian: +10 y lento; confusión 2,5 s (controles al revés); y un tornado de arena que arrastra, daña y al soltar deja 33% más lento.',
  ] },
  { v: 'V6.9', f: '12-11-2026', n: [
    'Aldor, Muralla de piedra: frena los disparos de las torretas, tanto las brasas de la torreta de Jürgen (aunque sea ulti) como los virotes de la torreta de Lire.',
  ] },
  { v: 'V6.8', f: '12-11-2026', n: [
    'Ora, Burbuja de marea: los disparos de invocaciones de ultis (las brasas de la torreta de Jürgen) ya no se reducen, como el resto de lo que viene de ultis. Las invocaciones que no son de ulti (la torreta de Lire, por ejemplo) sí se reducen. Lo que se dispara desde dentro de la burbuja también se reduce.',
    'Por la misma regla, las brasas de la torreta de Jürgen ahora atraviesan el muro de Aldor (todo lo de ultis lo atraviesa).',
  ] },
  { v: 'V6.7', f: '12-11-2026', n: [
    'Nuevo héroe: Ora (Errantes, control · apoyo), oráculo de las mareas. Básico: orbe de agua a distancia.',
    'Ora — Gotas suspendidas (pasiva): cada 3 básicos que aciertan, se cura 15 y cura 15 a un aliado cercano.',
    'Ora — Invocar ola: primero marcas dónde nace la ola y luego hacia dónde corre (2 s para elegir). A los enemigos: 70 de daño, los arrastra un poco y 33% más lentos por 3 s; a los aliados que toca: +25% de velocidad por 3 s.',
    'Ora — Burbuja de marea: se forma en 2 s a la vista de todos y dura 4,5 s. Los proyectiles enemigos que la cruzan hacen 50% menos de daño (no los de ultis). Al reventar cura 75 a los aliados dentro y hace 40 y 33% de lentitud a los enemigos dentro.',
    'Ora — Géiser (ulti): canaliza 0,5 s; luego, alrededor de Ora brotan géiseres por 6 s, cada vez más seguidos: 50 de daño, levantan 1,5 s y al caer 33% más lentos por 2 s.',
  ] },
  { v: 'V6.6', f: '12-11-2026', n: [
    'Aldor: indicador del empuje. Bajo el medidor del Temple hay 3 marcas que se llenan con cada básico que acierta (los golpes al aire no cuentan). Con las 3 llenas, el próximo básico que acierte empuja: las marcas laten y la cabeza del martillo brilla en verde.',
  ] },
  { v: 'V6.5', f: '12-11-2026', n: [
    'Aldor, Temple de enano: además del medidor, cada 4.º básico que golpea empuja un poco al enemigo (40). Mientras vuela no puede moverse y se le cortan las canalizaciones que se pueden cortar; no aturde, no silencia ni frena.',
    'Aldor: un enemigo empujado por Aldor que choca contra el borde del mapa o un muro (muro de Aldor, muro de Maidas, Arena de la estepa de Kazaro…) recibe 40 de daño y queda aturdido 1 s.',
    'Aldor, Eco de la montaña: cada eco empuja hacia afuera desde su centro a los enemigos que alcanza (100). Si dos ecos alcanzan a alguien, recibe los dos empujes.',
    'Legios, Escudo del juramento (rework): a los 0,5 s (nada lo corta ni frena) recibe 40% menos de daño de habilidades e invocaciones por 4 s; al terminar gana un escudo igual al daño que recibió en ese rato, ya reducido, por 4 s. Recarga +1 s.',
    'Legios, Por el Rey: los enemigos dentro ya no reciben +5% de daño. Ahora, cada 0,5 s cae una espada dorada donde está cada enemigo dentro del radio (héroes e invocaciones que se pueden dañar): si no se movió, 25 de daño y 10% más lento por 2 s (no se acumula, se renueva). El daño de las espadas también gana el +25% de la ulti.',
    'Tenebris, Siega: sigue rompiendo todos los escudos, también los de Zeal y Legios, y ahora también corta el Escudo del juramento.',
    'Jürgen: +3 de velocidad (110 → 113). Torreta de brasas: dura 7 s (antes 6,5).',
    'Vario, Armario: la atracción dura 4 s (antes 3,5).',
  ] },
  { v: 'V6.4', f: '12-11-2026', n: [
    'Zeal, Pozo de sangre: en un grupo, todos reciben las tres gotas (50, después 25 y después 10), una de cada una por pozo. Antes, si un enemigo ya llevaba gota cuando estallaba la de un vecino, se quedaba sin la de 25 o la de 10; ahora la gota nueva espera su turno y se pone cuando estalla la que lleva.',
  ] },
  { v: 'V6.3', f: '12-11-2026', n: [
    'Nuevo héroe: Legios (Aliados, tanque · apoyo), caballero de armadura negra y oro montado a caballo, con lanza (cuerpo a cuerpo).',
    'Legios — Juicio Real (pasiva): cuando lo golpea directamente una habilidad, cae una lanza de luz dorada sobre un enemigo al azar cerca: 25 de daño y 10% más lento por 2,5 s. Una vez cada 2,5 s.',
    'Legios — Carga de caballería: carga 3 s mientras se mueve y ataca; cada segundo suma +20% de velocidad y su siguiente básico gana +15 de daño, 1 s de silencio y −20% de velocidad (hasta 3 veces). El golpe cargado afecta también a los enemigos pegados al golpeado.',
    'Legios — Escudo del juramento: escudo de 75 por 4 s; si se rompe antes, estalla (50 de daño alrededor) y Legios recupera 50.',
    'Legios — Por el Rey (ulti): tras un aviso de 0,5 s, por 8 s los aliados en un gran radio alrededor de Legios ganan un escudo de 50, +25% de velocidad y +25% de daño; los enemigos dentro hacen 25% menos de daño y reciben 5% más.',
  ] },
  { v: 'V6.2', f: '11-11-2026', n: [
    'Zeal: la barra de la Sed arcana es más chica, va unos píxeles más abajo de los pies y con fondo tenue (ya no parece un hoyo negro bajo el modelo).',
  ] },
  { v: 'V6.1', f: '11-11-2026', n: [
    'Zeal, Sed arcana: hay que hacer los 100 de daño con habilidades en 15 s desde el primer golpe (si no, el conteo vuelve a cero). Tras curar o dar escudo, la pasiva se recarga 10 s. Nueva barra bajo los pies de Zeal: se llena en rojo con el daño hecho (parpadea en los últimos 3 s) y en gris mientras recarga.',
    'Zeal, Mano del infierno: la garra se dibuja aún más chica, al tamaño de la zona que golpea.',
    'Arreglado: al arrastrar con la Mano del infierno se teñía de rojo toda la pantalla (un efecto dejaba su transparencia puesta). Ningún efecto puede dejarla ya.',
    'Ash, Patada del fénix: el alcance y la apuntada mientras carga solo los ven Ash y sus aliados.',
  ] },
  { v: 'V6.0', f: '11-11-2026', n: [
    'Zeal, Pozo de sangre: cada pozo le pone la gota de 50 una sola vez a cada enemigo (antes, al estallar, quien seguía dentro recibía otra). Los contagios de otras gotas sí se pueden repetir.',
    'Zeal, Mano del infierno: la garra se dibuja más chica para que calce con la zona que golpea (el golpe no cambia).',
  ] },
  { v: 'V5.9', f: '11-11-2026', n: [
    'Nuevo héroe: Zeal (Renegados, magia · daño), mago vampírico. Básico: orbe de sangre a distancia 400.',
    'Zeal — Sed arcana (pasiva): cada 100 de daño con habilidades recupera 50 de vida; si eso lo pasa de su vida máxima, gana un escudo de 25.',
    'Zeal — Mano del infierno: una garra avanza hasta distancia media, espera y vuelve barriendo hacia donde la lanzaste: 75 de daño, arrastra y frena 25% por 2 s.',
    'Zeal — Pozo de sangre: marca el suelo, se llena 1,5 s a la vista de todos y se abre 4 s: frena 25% y pone gotas que estallan a los 2 s (50) y contagian a los cercanos (25, luego 10).',
    'Zeal — Festín de sangre (ulti): canaliza 1 s sin que nada lo detenga; él y los aliados cerca ganan escudo de 75 y por 5 s le quitan 8% de la vida máxima por segundo a los enemigos pegados. Al final, escudo del 25% de lo consumido.',
    'Aldor, Muralla de piedra: el muro sale 25% más lejos (130 → 163), con una roca más en cada punta curvada hacia Aldor; la onda abarca todo el largo del muro y hace 30 de daño (antes 25).',
  ] },
  { v: 'V5.8', f: '10-11-2026', n: [
    'Draft 3v3 con baneos: nuevo orden de 6 baneos y 6 picks — Azul ban, Rojo ban, Rojo ban, Azul pick, Rojo pick, Azul ban, Azul ban, Rojo ban, Rojo pick, Azul pick, Azul pick, Rojo pick.',
  ] },
  { v: 'V5.7', f: '10-11-2026', n: [
    'Fatum: ya no se dibuja el alcance verde de 600 mientras canaliza el Chaos. Jürgen: el rango de la torreta se ve solo con su borde (sin la grilla de relleno).',
    'Revancha: la partida nueva parte de cero. Se borran las cargas de pasivas, los efectos, los fuegos, las dagas en el piso y los contadores de la partida anterior.',
    'Shai: daño básico +2 (32 → 34).',
    'Fatum, Chaos: 4 meteoros (antes 3), radio +10% (60 → 66), caen más juntos (los círculos se tocan un poco) y las llamas duran 1,5 s más (2,5 → 4 s).',
    'Lire, Ascensión élfica: +1 carga (4 → 5 ráfagas). Las flechas de la ulti tienen un halo dorado para que resalten en el mapa.',
    'Aldor, Muro: ahora frena el disco de Gaia y las bolas de la 1.ª y 2.ª habilidad de Rasho (Trueno y Manos de rayo). Los rebotes no cruzan el muro, quien está pegado detrás ya no recibe golpes a través de la roca y un proyectil disparado pegado al muro no nace del otro lado.',
  ] },
  { v: 'V5.6', f: '09-11-2026', n: [
    'General: +0,2 s a la recarga de todos los ataques básicos y +1 s a la recarga de todas las habilidades, ultis incluidas (sobre los demás cambios).',
    'Nuevo: Arena de entrenamiento (sola o en sala). 6 muñecos que cuentan como héroes (3 juntos para probar rebotes) y muestran el daño de 10 s desde el primer golpe. Sin recargas; los jugadores no reciben daño pero sí control.',
    'Inicio: los retratos muestran una flecha de rendimiento según este parche (▲ mejorado, ▼ debilitado, = cambiado).',
    'PC: los cuerpo a cuerpo ya no ven el cono de alcance, solo una flecha hacia donde miran. Los de rango ven la línea de alcance al atacar.',
    'Vatrius: +5 de vida (370). Danza carmesí: se pega al enemigo golpeado aunque se mueva y siempre da los 4 golpes; solo se corta con la X. Estocada: cura 20 por héroe alcanzado (10 a la vuelta), sin necesitar gotas.',
    'Lei: Abanicos cruzados se apuntan hasta su alcance y vuelven hasta Lei. Abanicos al viento: +10 por básico (antes +15).',
    "Su'rulfar: vida 430. Maidas: vida 370. Trelgon: vida 440 y Escudo de musgo +4 s.",
    'Lire: nueva ulti, Ascensión élfica (4 ráfagas de 3 flechas que atraviesan muros y marcan).',
    'Monh: el símbolo del pecho ahora es una cruz suiza dorada.',
    'Jürgen: Mecha corta explica que recarga 1 cartucho. Torreta 25% más rápida. Marca sobre la cabeza cuando el próximo escopetazo es el potenciado. Lámpara: 25% de velocidad y 25% menos de daño.',
    'Aldor: el muro frena todo lo físico (básicos cuerpo a cuerpo, flechas, perdigones, abanicos, cartas, rocas, el hilo de Arácnida, todo lo de Gaia salvo el parpadeo y la ulti, la patada de Ash, la primera estocada de Vatrius); la magia, lo que vuela, los parpadeos y las ultis pasan. El orbe de Maidas estalla en el muro y el alma de Tenebris rebota. Ulti: +20 de daño a cada héroe por cada héroe enemigo extra en el mismo eco.',
    'Ash: Puños del fénix +15 (antes +20).',
    'Karilthal: esqueletos duran 15 s y cada trío ataca por turnos. Gólem dura 15 s.',
    'Fatum: nueva ulti Chaos. Se apunta como una línea (dónde empieza y hacia dónde va), canaliza 0,5 s y caen 3 meteoros, uno cada 0,72 s: 75 de daño, llamas 2,5 s, quemadura de 25 por segundo y 10% más lento.',
    'Shai: Manto de luz −2 s de recarga.' ] },
  { v: 'V5.5', f: '09-11-2026', n: [
    'Aldor — Eco de la montaña: canaliza 0,75 s (antes 1 s). Mientras canaliza, Aldor y sus aliados ven dónde caerán los 3 ecos; el rival no.' ] },
  { v: 'V5.4', f: '09-11-2026', n: [
    'Nuevo héroe: Aldor (Aliados), enano del martillo y «hermano» de Jürgen. Giro del martillo, Muralla de piedra, Eco de la montaña (ulti) y pasiva Temple de enano.',
  ] },
  { v: 'V5.3', f: '06-11-2026', n: [
    'Lei — Ojo del vendaval: cada golpe de la rueda (el impacto y cada uno de los 4 golpes por segundo mientras gira) frena 5% más al enemigo, acumulable sin tope propio. Se pierde 1 s después del último golpe. Sigue el tope general: nadie baja de 25% de su velocidad.' ] },
  { v: 'V5.2', f: '06-11-2026', n: [
    'Lei — Ojo del vendaval (rework): 1.ª vez se eleva 3 s quieta, nada la detiene, recibe 60% menos de daño y frena 33% a los enemigos a 150. 2.ª vez suelta una rueda celeste hacia donde apuntas, dentro del radio del lento: 125 de daño a cada enemigo que alcanza y queda girando 5 s haciendo 25 por segundo. 3.ª vez corta la levitación. Si no la sueltas, sale sola hacia el enemigo más cercano en el radio.' ] },
  { v: 'V5.1', f: '06-11-2026', n: [
    'Círculos neutrales: el Norte y el Sur ya no son la base de ningún equipo (borde dorado, sin color de equipo). Se tiñen del color de quien los toma.',
    'Para ganar hay que tener los dos círculos y 10 kills a la vez (30 en 3v3). Los bots van a los dos y defienden los que tienen.' ] },
  { v: 'V5.0', f: '05-11-2026', n: [
    'Círculos: los dos empiezan libres y cualquier equipo puede tomar cualquiera (o robárselo al otro). Para ganar hay que tener los dos tomados por tu equipo a la vez, junto con 10 kills (30 en 3v3). Antes el tuyo contaba como tuyo desde el inicio y bastaba con tomar el rival.' ] },
  { v: 'V4.8', f: '05-11-2026', n: [
    '3v3: para ganar se necesitan 30 kills (1v1 y 2v2 siguen con 10).',
    'Victoria por objetivo: hay que controlar los dos círculos a la vez (tomar el rival y no tener el tuyo en manos del enemigo) junto con las kills.' ] },
  { v: 'V4.7', f: '05-11-2026', n: [
    'Mapa: se quitó a The Cucko y los muros de su cámara.',
    'Círculos de captura: ahora están al norte (Azul) y al sur (Rojo) del mapa.',
    'Nuevo modo 3v3: contra bots (botón 3v3 en el inicio) y en salas online. Draft con baneos para 3v3: 4 baneos y 3 elecciones por equipo. Todos contra todos sigue con un máximo de 4.' ] },
  { v: 'V4.6', f: '05-11-2026', n: [
    'Vatrius — Estocada: la primera estocada recupera 20 de vida si daña a un enemigo con al menos una gota de sangre (una vez por estocada).',
    'Vatrius — Gotas de sangre: descripción corregida; solo las habilidades dejan gotas (de los básicos, solo el 3.º golpe de la Sed de sangre).' ] },
  { v: 'V4.5', f: '05-11-2026', n: [
    'Nueva heroína: Lei (Aliados). Abanicos cruzados, Abanicos al viento, Ojo del vendaval (ulti) y pasiva Flotar.',
    'Vatrius — Danza carmesí: ahora tiene alcance casi cuerpo a cuerpo (96, antes 450).',
    'Vatrius — Gotas de sangre: los ataques básicos ya no ponen gotas. Ponen una gota cada golpe de la Estocada (ida y vuelta), cada golpe de la Danza carmesí y solo el 3.º golpe de la Sed de sangre.' ] },
  { v: 'V4.4', f: '05-11-2026', n: [
    'Ataques básicos cuerpo a cuerpo: ahora golpean a un solo objetivo, el enemigo más cerca de donde apuntas (antes dañaban a todos en el arco). Incluye los Puños del fénix de Ash. Trelgon gigante sigue barriendo media vuelta.' ] },
  { v: 'V4.3', f: '05-11-2026', n: [
    'Vatrius — Gotas de sangre: cada instancia de daño de sus golpes y habilidades deja una gota (máx. 4). Las gotas siguen haciendo daño, pero ya no curan a Vatrius.',
    'Vatrius — Sed de sangre: 3 cargas (se ven sobre él) para sus próximos 3 ataques básicos en 6 s. Cada uno hace +5% de la vida actual del enemigo como daño adicional; el tercero cura a Vatrius lo mismo que el daño que hace. Ya no roba vida ni da golpe de sangre.',
    'Jürgen — Mecha corta: al activarla recupera al instante 1 carga del escopetazo.',
    'Jürgen — Torreta de brasas: Jürgen y sus aliados ven el rango de la torreta.' ] },
  { v: 'V4.2', f: '05-11-2026', n: [
    'Regeneración base: 10 de vida por segundo, pero solo tras 1,5 s sin recibir daño. Todas las ultis piden 10% más de daño para cargarse.',
    'Canalizaciones: mientras canalizas aparece la X; tocarla (o X / Esc en PC) cancela la canalización.',
    'Invisibles y en árboles: tus aliados te ven como te ves tú; el rival no ve tus números de daño ni de curación.',
    '1v1 por rondas: el mapa se limpia al empezar cada ronda (dagas clavadas, zonas, sellos).',
    'Selección de héroe: en el celular, las 3 casas en una sola franja y la ficha en dos columnas (habilidades a la derecha).',
    'Shai: Salto del juicio 85 de daño; tocando sin apuntar va al rango mínimo hacia el joystick (ya no busca al de menos vida). Pacto de sangre 10 de daño.',
    'Tenebris: Manto de sombras ahora da +10% de velocidad por cada héroe enemigo con 25% de vida o menos (con su status).',
    'Kazaro: 385 de vida; con la lanza en el aire, volver a presionar la entierra ahí (y luego puedes saltar).',
    'Arácnida: 380 de vida, velocidad 120; Atrapar presa aturde solo desde el 85% del alcance y recarga 17,5 s; Mordida 75 de daño inicial.',
    'Takichi: Sablazo canaliza 0,5 s y es 10% más angosto (también en la ulti).',
    'Driiar: el Embate ya no da inmunidad a control; el control no corta el giro en curso pero no deja volver a usarlo.',
    'Rasho: el Trueno vuelve a caer del cielo 1,5 s después sobre el mismo enemigo (mismo daño, lentitud y rebote). Recarga 11 s.',
    'Monh: Círculo dura 4 s; el Orbe explota al final de su recorrido; nueva ulti: canaliza 0,5 s, cura 200 en un radio y da 50 de escudo por 5 s a quien sobrepase su vida (la Siega lo rompe).',
    'Maidas: el Pulso de fuego quema en su trayecto; el Muro de hielo es 15% más largo y frena todos los proyectiles enemigos; el dragón ya no quita vida.',
    "Lire: 370 de vida; torretas duran 5 s. Su'rulfar: Lanzamiento de piedra aturde 1 s; Terremoto dura 5 s. Biteroi: 370 de vida.",
    'Vario: corazones laterales 20% más chicos; cada rival recibe un solo corazón (cuerpo a cuerpo, siempre el central); básico 25. Gaia: básico 13.',
    'Æthar: tocar el Impacto Rúnico sin apuntar pone el sello justo debajo de él.',
    'Nuevo héroe: Fatum (Renegados). Castigo (alma de fuego verde que carga y atraviesa), Pozo Maldito, Chaos (ulti) y pasiva Distancia maldita.',
    'Nuevo héroe: Jürgen (Aliados). Escopeta de perdigones, Mecha corta, Lámpara de mina, Torreta de brasas (ulti) y pasiva Cartucho doble.',
    'Nuevo héroe: Vatrius (Renegados). Estocada (con regreso), Sed de sangre, Danza carmesí (ulti) y pasiva Gotas de sangre.',
    'Gráficos: Biteroi bombardero loco con bomba en la mano, Lire con su pelo de elfa, Monh sanador de blanco con bordes rojos, sombrero de Maidas más grande, meteoros de Gaia más grandes, Pulso de fuego distinto al básico y baño de luz en la ulti de Monh.' ] },
  { v: 'V4.1', f: '05-11-2026', n: [
    'Nueva casa: Errantes (magos que no obedecen a nadie), con color magenta en el draft y la colección.',
    'Nuevo héroe: Vario, ilusionista de la máscara de sol y luna (Errantes · control). Encanto (corazones que atraen), Polvo de estrellas, Caja mágica (ulti) y pasiva Acto final.',
    'Nuevo héroe: Æthar, mago de runas celestes (Errantes · control y daño). Impacto Rúnico (sello oculto que aturde), Onda Rúnica, Vacío (ulti) y pasiva Resonancia rúnica.',
    'Todos los aturdimientos afectan al Gólem de Karilthal; las unidades aturdidas muestran estrellitas.' ] },
  { v: 'V4.0', f: '31-10-2026', n: [
    'Daño y curación «por segundo»: ahora es un golpe del total cada 1 s (antes se descontaba de a poquito como un medidor). Ej.: 25 por segundo durante 4 s = 4 golpes de 25.',
    'Aplica a quemaduras, maldiciones, veneno, Tótem de Gaia, Espíritu del Fénix, Pozo de la maldad y la arena de Kazaro. Cada fuente lleva su propio reloj y se suman entre sí.' ] },
  { v: 'V3.9', f: '31-10-2026', n: [
    'Sin empuje en los golpes del Gólem, la Torreta y el Mayhem (los choques entre cuerpos siguen igual).',
    'Su\'rulfar: cada golpe del Mayhem aturde 0,3 s (máximo 1 aturdimiento por segundo a cada enemigo). Quien juega Su\'rulfar ve sobre cada enemigo dos cuadritos que se rellenan: cuándo puede volver a golpearlo (rojo) y a aturdirlo (dorado).',
    'Lire: arreglo — la Torreta vuelve a tener 2 cargas (la recarga parte al poner la segunda) y máximo 2 activas.',
    'Driiar: vida 400 → 390.',
    'Tenebris: el Alma errante silencia 1,5 s (antes 2). Manto de sombras: +5% de velocidad por cada héroe enemigo maldito (por cualquier maldición).' ] },
  { v: 'V3.8', f: '31-10-2026', n: [
    'Kazaro: arreglo — durante la Llama de la estepa ya no gana +50% de daño en básicos y habilidades (otro resto de la ulti antigua). El fuego de la arena, los básicos y las habilidades se suman entre sí.' ] },
  { v: 'V3.7', f: '31-10-2026', n: [
    'Kazaro: arreglo — durante la Llama de la estepa, la Lanza y el Decimar ya no dejan Fuego azul (era un resto de la ulti antigua). El fuego azul de sus habilidades es solo visual; el daño de fuego azul viene solo de la arena.' ] },
  { v: 'V3.6', f: '31-10-2026', n: [
    'Los estados ahora corren todos a la vez: un silencio o aturdimiento más corto ya no acorta a uno más largo que ya estaba.',
    'Los daños en el tiempo de fuentes distintas se suman, cada uno con su duración (ej. Maldición + Alma errante, Puños + Patada de Ash). La misma fuente no se suma: se renueva (Puños del fénix, Pulso de fuego).' ] },
  { v: 'V3.5', f: '31-10-2026', n: [
    'Karilthal: la Maldición ahora es una nube morada y negra que avanza con él y tarda 1,5 s en llegar a todo su alcance. Maldice y silencia a cada enemigo que toca (una vez).' ] },
  { v: 'V3.4', f: '31-10-2026', n: [
    'Takichi: Sablazo 160 → 150 y 20% más angosto (también los cortes del ulti). La pasiva ya no baja recargas con los básicos (se mantiene la recarga a la mitad si el Sablazo mata).',
    'Driiar: Embate recarga 9 → 10 s y cura 25 una vez por giro que daña a un héroe. Nephilim regenera 10 de vida por segundo (antes 20).',
    'Ash: Patada del fénix recarga 15 s y deja 25% más lento por 2 s. Espíritu del Fénix ya no acelera recargas: cada héroe enemigo que muere dentro baja 3 s las habilidades 1 y 2.' ] },
  { v: 'V3.3', f: '31-10-2026', n: [
    'Celular: los avisos de muerte con caras son 20% más chicos y duran 10% menos.',
    'Celular: el selector para mirar a otro jugador al morir es 20% más chico.' ] },
  { v: 'V3.1', f: '31-10-2026', n: [
    'Nuevo héroe: Driiar (Aliados). Embate en 3 pasos, Tótem de Gaia, Nephilim (ulti) y pasiva Duelo del bosque.',
    'Nuevo héroe: Ash, luchador del fénix (Aliados). Puños del fénix, Patada del fénix (carga y salta), Espíritu del Fénix (ulti) y pasiva Piel de brasa (−10% de daño de ataques básicos).' ] },
  { v: 'V3.0', f: '30-10-2026', n: [
    'Los ataques básicos ya no empujan (cuerpo a cuerpo, proyectiles y bombas de Biteroi). Los choques entre personajes y los empujes de habilidades siguen igual.' ] },
  { v: 'V2.9', f: '30-10-2026', n: [
    'Tenebris: mientras canaliza la Siega, el corte gira hacia donde apuntas o hacia donde mueves el joystick (se puede pegar en cualquier dirección).',
    'Tenebris: la maldición del Alma errante también silencia los primeros 2 s.' ] },
  { v: 'V2.8', f: '30-10-2026', n: [
    'Tenebris: ataque básico 38 de daño (antes 33).' ] },
  { v: 'V2.7', f: '30-10-2026', n: [
    'Lentos: ahora se suman entre fuentes distintas (ej. Alma errante 20% + Pozo 25% = 45%). La misma fuente no se suma consigo misma. Cada lento corre su propia duración. Nadie baja del 25% de su velocidad.',
    'Tenebris: Pozo de la maldad deja 40% más lentos (antes 25%) y se canaliza en 1,5 s (antes 2).',
    'Tenebris: si un héroe enemigo muere dentro del Pozo, recupera 50 de vida.',
    'Tenebris: el ataque básico recarga 25% más lento.' ] },
  { v: 'V2.6', f: '30-10-2026', n: [
    'Nuevo héroe: Tenebris, la parca (Renegados · daño y control). 370 de vida, guadaña cuerpo a cuerpo.',
    'Manto de sombras (pasiva): 10% menos de daño mientras canaliza la Siega o el Pozo.',
    'Alma errante: un alma lenta que acelera y cruza el mapa de borde a borde; maldice al primer héroe que toca (20 por segundo y 20% más lento por 4 s). Si muere maldito, Tenebris recupera 25 de vida y el Alma vuelve a estar lista.',
    'Siega: canaliza 1 s y quita el 50% de la vida actual a los enemigos al frente; rompe escudos y recupera 75 de vida por héroe golpeado.',
    'Pozo de la maldad (ulti): canaliza 2 s, aparece en el punto apuntado y silencia 0,5 s; el pozo lo sigue 5 s (25 por segundo y 25% más lentos).',
  ] },
  { v: 'V2.5', f: '30-10-2026', n: [
    'Celular: el joystick ahora solo marca la dirección; apenas lo mueves corres al 100% (antes la velocidad dependía de cuánto alejabas el dedo y al atacar se perdía velocidad sin querer).' ] },
  { v: 'V2.4', f: '30-10-2026', n: [
    'Nueva letra general del juego: Jersey 10, pixelada y más clara (el 5 ya no parece una S).',
    'La letra viene dentro del juego: carga al instante, sin depender de internet.' ] },
  { v: 'V2.3', f: '30-10-2026', n: [
    'Las habilidades ya no tienen nivel 2: todas juegan siempre con sus números base.',
    'Fichas y Patch Notes muestran un solo valor por habilidad.' ] },
  { v: 'V2.2', f: '30-10-2026', n: [
    'Shai — rework del Secreto Templario: durante 1,7 s lanza 55 cuchillas mágicas en todas las direcciones, girando, hasta 137 de distancia.',
    'Puede moverse mientras lo usa: las cuchillas salen de donde esté.',
    'Cada cuchilla hace 18 de daño al primer enemigo que toca y se le queda clavada, o se clava en el piso al llegar al borde.',
    'A los 2 s vuelven volando hasta Shai (la siguen): repiten el daño al héroe donde estaban y dañan a los enemigos que cruzan.',
    'Mientras lo lanza, todos ven el alcance como un círculo rojizo que sigue a Shai.' ] },
  { v: 'V2.1', f: '30-10-2026', n: [
    'Nueva pantalla de selección: todo en una sola pantalla, sin bajar.',
    'A la izquierda, los retratos de los héroes separados por casa; a la derecha, la ficha completa del héroe que tocas.',
    'Botón «Fijar» (o «Banear» en el draft con baneos) para confirmar tu héroe después de leer su ficha.',
    'Abajo, los jugadores de cada equipo con lo que eligió cada uno.' ] },
  { v: 'V2.0 · ajuste de balance', f: '30-10-2026', n: [
    'Gaia: el Disco aturde 1 / 1,5 / 2 s (antes 1,5 / 2 / 2,5); el daño no cambia.',
    'Gaia: Paso celestial recarga 13 s (antes 12), deja lento 25% (antes 40%) y hace como máximo 100 de daño (antes 125).',
    'Aracnida: Festín cura 50 (antes 100).',
    'Aracnida: sobre su tela gana 15% de recarga, 15% menos de daño y 15% de velocidad (antes 20 / 20 / 15); la tela deja lentos 15% (antes 20%).',
    'Nuevo: botón Patch Notes en el inicio.' ] },
  { v: 'V2.0', f: '30-10-2026', n: [
    'Avisos de kill con la cara de cada héroe y los nombres en el color de su equipo.',
    'Shai: el alcance de su ulti ahora es un cono que ven todos los jugadores; las dagas vuelan 10% más rápido.',
    'Celular: el joystick solo funciona en la mitad izquierda de la pantalla.',
    'Celular: el botón para cancelar el apuntado está más lejos de los otros y los botones de ataque y habilidades son 5% más grandes.' ] },
  { v: 'V1.2 A', f: '30-10-2026', n: [
    'Shai pasa a la casa Renegados.',
    'Shai: solo su jugador ve el alcance del Salto del juicio.',
    'Colección con el color de cada casa y botón para ver la tabla de matchups.' ] },
  { v: 'V1.1 A', f: '30-10-2026', n: [
    'Nuevo héroe: Shai, asesina templaria (Salto del juicio, Manto de luz y Secreto Templario).',
    'Draft con baneos para 1v1 y 2v2, con lo elegido bien visible.',
    'Al morir puedes mirar la partida: sigue a un aliado o arrastra la cámara.',
    'Colección de héroes en el inicio y fichas de los héroes ya elegidos en el draft.',
    'La pausa permite salir al menú inicial. Reaparición más corta: 3, 6, 9 s.',
    'Arreglos: Rasho ya no queda tirado al morir y los botones apretados estando muerto ya no se disparan solos.' ] },
  { v: 'V1.0 A', f: '29-10-2026', n: [
    'Nuevo héroe: Gaia, diosa de la naturaleza (ráfaga, Disco que rebota, Paso celestial y Lluvia de estrellas).',
    'Draft por casas: Aliados y Renegados, con 3 minutos para elegir.',
    'Pausa y reinicio en partida.',
    'Guías de apuntado más transparentes y botón para cancelar el apuntado en el celular.' ] },
];
function abrirPatch() {
  $('patch-lista').innerHTML = PATCH_NOTES.map((p, i) => `<div class="pn${i === 0 ? ' nuevo' : ''}"><div class="pn-t"><b>${esc(p.v)}</b><small>${esc(p.f)}</small></div><ul>${p.n.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('');
  showScreen('scr-patch');
}
$('b-patch').onclick = abrirPatch;
$('b-patch-volver').onclick = () => showScreen('scr-home');
$('b-col-orden').onclick = cambiarOrden; $('b-col-orden').textContent = textoOrden();
// Seba (07-12): Redimir código (en Héroes) — desbloquea skins hasta cerrar el juego
$('b-col-codigo').onclick = () => {
  let ov = $('cod-ov');
  if (!ov) { ov = document.createElement('div'); ov.id = 'cod-ov'; ov.className = 'skin-ov'; document.body.appendChild(ov); ov.onclick = (e) => { if (e.target === ov) ov.hidden = true; }; }
  ov.innerHTML = `<div class="skin-caja panel"><div class="skin-t">Redimir código</div><div class="cod-fila"><input id="cod-in" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="20" placeholder="Código"><button class="btn small gold" id="cod-ok">Redimir</button></div><div class="cod-msg" id="cod-msg"></div><button class="btn small skin-x">Cerrar</button></div>`;
  const ir = () => {
    const c = $('cod-in').value.trim(), m = $('cod-msg'), lista = Object.prototype.hasOwnProperty.call(CODIGOS_SKIN, c) ? CODIGOS_SKIN[c] : null;
    if (!lista) { m.className = 'cod-msg mal'; m.textContent = 'Código inválido'; return; }
    for (const [h, sk] of lista) skinsLibres.add(h + ':' + sk);
    m.className = 'cod-msg ok'; m.textContent = 'Desbloqueaste: ' + lista.map(([h, sk]) => `${HEROES[h].nombre} ${SKINS[h].find(x => x.k === sk).nombre}`).join(', ');
  };
  $('cod-ok').onclick = ir; $('cod-in').onkeydown = (e) => { if (e.key === 'Enter') ir(); };
  ov.querySelector('.skin-x').onclick = () => { ov.hidden = true; };
  ov.hidden = false; setTimeout(() => $('cod-in').focus(), 30);
};
$('b-col-volver').onclick = () => showScreen('scr-home');
$('col-grid').addEventListener('click', (e) => { const b = e.target.closest('[data-h]'); if (b) abrirFicha(b.dataset.h); });
window.addEventListener('keydown', (e) => {
  if ((e.key === 'Escape' || ((e.key === 'p' || e.key === 'P') && !teclaPropia('p'))) && e.target.tagName !== 'INPUT' && S.game && isAuth()) pausar(!S.game.pausa);
});
$('b-create').onclick = createRoom;
$('b-join').onclick = joinRoom;
$('in-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom(); });
$('in-code').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });
$('b-share').onclick = share;
$('b-addbot').onclick = addBot;
$('b-start').onclick = empezarSala;

$('b-exit').onclick = leave;
$('b-leave').onclick = leave;
$('b-dr-salir').onclick = leave;   // Seba (07-12): salir desde el draft (online, tu lugar lo toma un bot)

$('in-name').value = lsGet('lola-nombre') || '';
const salaURL = new URLSearchParams(location.search).get('sala');
if (salaURL) {
  $('in-code').value = salaURL.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  toast('Escribe tu nombre y toca "Unirse"', true);
}
// renderParade();   // overhaul: el inicio ya no muestra la fila de retratos (están en Héroes)

if (document.fonts && document.fonts.load) {
  Promise.all([document.fonts.load('8px Silkscreen'), document.fonts.load('16px "Jersey LOLA"')])
    .then(() => { limpiarCacheTexto(); }).catch(() => {});
}

window.__lola = S;

// ------------------------------------------------------------ sonido (rama sonido, 28-10)
(() => {
  const desbloquear = () => sonido.desbloquear();
  for (const ev of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(ev, desbloquear, { capture: true, passive: true });
  // Clic de botones de menú (los botones de combate tienen sus propios sonidos)
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('button, .heroe, select');
    if (b && !b.classList.contains('act')) { sonido.desbloquear(); sonido.play(b.classList.contains('gold') ? 'uiOk' : 'ui'); }
  }, { capture: true });
  const btn = $('b-sonido');
  const pintar = () => { if (btn) btn.textContent = sonido.on ? 'Sonido: sí' : 'Sonido: no'; };
  if (btn) btn.onclick = () => { sonido.setOn(!sonido.on); pintar(); };
  pintar();
  window.addEventListener('keydown', (e) => {
    if ((e.key === 'm' || e.key === 'M') && !teclaPropia('m') && !e.shiftKey && e.target.tagName !== 'INPUT') { sonido.setOn(!sonido.on); pintar(); }
  });
})();

// Seba (28-11, V11.6): botón del inicio para traer la versión más reciente (salta la caché del navegador).
// Al abrir el inicio revisa en silencio si en el servidor hay una versión más nueva y lo avisa en el botón.
(function botonActualizar() {
  const b = document.getElementById('b-actualizar'); if (!b) return;
  const local = ((document.querySelector('.version') || {}).textContent || '').trim();
  const base = location.href.split('#')[0].split('?')[0];
  const enLinea = /^https?:/.test(location.protocol);
  if (enLinea) fetch(base + '?v=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => {
    const m = t.match(/class="sub version">(TREELINE V\d+(?:\.\d+)?)/); if (m && m[1] !== local) { b.textContent = 'Hay versión nueva'; b.classList.add('nueva'); }
  }).catch(() => {});
  b.addEventListener('click', async () => {
    b.disabled = true; b.textContent = 'Actualizando…';
    try { if ('caches' in window) for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
    try { if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch (e) {}
    if (enLinea) location.replace(base + '?v=' + Date.now()); else location.reload();
  });
})();


</script>

<script>
// Seba (07-12): idioma español / inglés — traduce la interfaz (menús, botones, draft, pausa, resultados).
// Los textos de héroes (habilidades, pasivas) y las notas del parche quedan en español por ahora.
const IDIOMA = (() => { try { return localStorage.getItem('lola-idioma') || 'es'; } catch (e) { return 'es'; } })();
const TXT_EN = {
  'Vida y estados arriba': 'Health and status on top', 'Sí': 'Yes', 'No': 'No', 'Teclas': 'Keys', 'Arriba': 'Up', 'Abajo': 'Down', 'Atacar': 'Attack', 'Cancelar': 'Cancel', 'Habilidad 1': 'Ability 1', 'Habilidad 2': 'Ability 2', 'Habilidad 4': 'Ability 4', 'Espacio': 'Space',
  'Ajustes': 'Settings', 'Música': 'Music', 'Efectos': 'Effects', 'Sensibilidad al apuntar': 'Aim sensitivity', 'Botones de ataque': 'Attack buttons', 'Izquierda': 'Left', 'Derecha': 'Right', 'Tamaño de los botones': 'Button size', 'Volver a los valores de fábrica': 'Restore defaults', 'Listo': 'Done',
  'Jugar online': 'Play online', 'Jugar con bots': 'Play vs bots', 'Arena de entrenamiento': 'Training arena', 'Héroes': 'Heroes', 'Parche': 'Patch',
  'Redimir código': 'Redeem code', 'Sonido: sí': 'Sound: on', 'Sonido: no': 'Sound: off', 'Música: sí': 'Music: on', 'Música: no': 'Music: off', 'Actualizar': 'Update', 'Hay versión nueva': 'New version', 'Jugar': 'Play', 'Volver': 'Back', 'Salir': 'Exit', 'Continuar': 'Continue',
  'Modo de juego': 'Game mode', 'Mapa': 'Map', 'Equipos': 'Teams', 'Draft': 'Draft', 'Duelo': 'Duel', 'Captura la bandera': 'Capture the flag',
  'Claro': 'Glade', 'Volcán': 'Volcano', 'Cumbre': 'Summit', 'Santuario': 'Sanctuary', 'Libre': 'Free', 'Con baneos': 'With bans', 'Casual': 'Casual', 'Competitivo': 'Ranked', 'Partida': 'Match', 'Draft: libre': 'Draft: free', 'Mapa: Claro': 'Map: Glade',
  'Crear sala': 'Create room', 'Unirse': 'Join', 'Código de sala': 'Room code', 'Tu nombre': 'Your name', 'Compartir enlace': 'Share link', 'Conectando…': 'Connecting…',
  'Esperando al anfitrión': 'Waiting for the host', 'Empezar partida': 'Start match', '+ Agregar bot': '+ Add bot', 'CÓDIGO': 'CODE', 'Anfitrión': 'Host', 'Bot': 'Bot',
  'Elige tu héroe': 'Choose your hero', 'Elegir': 'Pick', 'Matchups': 'Matchups', 'Sin elegir': 'Not picked', 'Skins': 'Skins', 'Cerrar': 'Close', 'Bloqueada': 'Locked',
  'Clásico': 'Classic', 'Simio': 'Ape', 'Marea': 'Tide', 'Redimir': 'Redeem', 'Código': 'Code', 'Código inválido': 'Invalid code',
  '¡Todos eligieron! La partida empieza…': 'Everyone picked! The match is starting…', '¡A pelear!': 'Fight!', 'Salir de la partida': 'Leave match',
  'Ataque básico': 'Basic attack', 'Pasiva': 'Passive', 'Habilidades': 'Abilities', 'Vida': 'Health', 'Alcance': 'Range', 'Veloc.': 'Speed', 'Recarga': 'Cooldown',
  'Daño/disp.': 'Dmg/shot', 'Daño ulti': 'Ult dmg', 'Le gana a': 'Beats', 'Pierde con': 'Loses to', 'Parejo con': 'Even with', 'Cerca': 'Melee',
  'Tanque / iniciador': 'Tank / initiator', 'Colección': 'Collection', 'Ver tabla de matchups': 'View matchup table', 'Errantes': 'Wanderers', 'Renegados': 'Renegades',
  'Pausa': 'Pause', 'La partida está detenida.': 'The match is paused.', 'Reiniciar y volver a elegir héroe': 'Restart and pick a hero again', 'Salir al menú inicial': 'Exit to main menu',
  'Salir al inicio': 'Exit to menu', 'Revancha': 'Rematch', 'Jugar otra vez': 'Play again', '¡Ganador!': 'Winner!', '¡Ganaste!': 'You won!', '¡Listo!': 'Ready!', 'Empate': 'Draw',
  'Jugador': 'Player', 'Héroe': 'Hero', 'Daño': 'Damage', 'Kills': 'Kills', 'Muertes': 'Deaths', 'Curación': 'Healing', 'Cura propia': 'Self heal', 'Cura a aliados': 'Ally heal', 'Nv': 'Lv',
  'REAPARECES EN': 'RESPAWN IN', 'Eliminado · mirando la pelea': 'Eliminated · spectating', 'Te quedaste sin vidas. Mirando cómo termina la partida…': 'You are out of lives. Watching the end of the match…',
  'Siguiente fase en…': 'Next phase in…', 'Cámara libre': 'Free camera', 'Arrastra para mirar el mapa': 'Drag to look around the map', 'Aliados': 'Allies', 'Todos': 'All',
  'Contra quién (duelos 1 contra 1)': 'Against whom (1v1 duels)', 'Jugador (tú)': 'Player (you)', 'Bot Rival': 'Rival Bot', 'Bot Aliado': 'Ally Bot', 'AZUL · tu equipo': 'BLUE · your team', 'ROJO': 'RED', 'AZUL': 'BLUE',
  'Actualizar a la última versión': 'Update to the latest version', 'Actualizar a la versión más reciente': 'Update to the latest version', 'Actualizando…': 'Updating…',
  'Patch Notes': 'Patch Notes', 'Mouse': 'Mouse', 'WASD': 'WASD', 'moverse ·': 'move ·', 'apuntar ·': 'aim ·', 'atacar ·': 'attack ·', 'habilidades ·': 'abilities ·', 'ulti': 'ult',
  'Clic / Espacio': 'Click / Space', 'Tormenta': 'Storm', 'Enlace copiado': 'Link copied', 'El código tiene 4 letras': 'The code has 4 letters', 'Escribe tu nombre y toca "Unirse"': 'Type your name and tap "Join"',
  'Escudo': 'Shield', 'Ronda': 'Round', 'VUELVE EN': 'RETURNS IN',
};
const PATRONES_EN = [
  [/^Fijar (.+)$/, 'Lock $1'], [/^Banear (.+)$/, 'Ban $1'], [/^(.+) · Tu héroe$/, '$1 · Your hero'], [/^Tomado por (.+)$/, 'Taken by $1'], [/^Baneado por (.+)$/, 'Banned by $1'],
  [/^Ronda (\d+)$/, 'Round $1'], [/^Mapa: (.+)$/, (m, a) => 'Map: ' + (TXT_EN[a] || a)], [/^Desbloqueaste: (.+)$/, 'Unlocked: $1'], [/^(.+) salió de la sala$/, '$1 left the room'],
  [/^¡Ganó (.+)!$/, '$1 wins!'], [/^Kills: Azul (\d+) – (\d+) Rojo$/, 'Kills: Blue $1 – $2 Red'], [/^Nivel (\d+)(.*)$/, 'Level $1$2'], [/^Código: (.+)$/, 'Code: $1'],
  [/^Habilidad (\d) · recarga (.+) s$/, 'Ability $1 · cooldown $2 s'], [/^Ulti · recarga (.+) s y se llena con (.+) de daño · la primera, a los (.+) s$/, 'Ult · cooldown $1 s, charges with $2 damage · first one at $3 s'],
  [/^(.+) · Mejorado en (V[\d.]+)$/, '$1 · Buffed in $2'], [/^(.+) · Cambios en (V[\d.]+) \(sin subir ni bajar\)$/, '$1 · Changes in $2 (no buff or nerf)'],
  [/^(.+) · Empeorado en (V[\d.]+)$/, '$1 · Nerfed in $2'], [/^Ulti (\d+)% · (.+)$/, 'Ult $1% · $2'], [/^(\d+) bot(s?)$/, '$1 bot$2'], [/^VUELVE EN (\d+)$/, 'RETURNS IN $1'], [/^REAPARECES EN (\d+)$/, 'RESPAWN IN $1'],
];
function trEN(t) {
  if (Object.prototype.hasOwnProperty.call(TXT_EN, t)) return TXT_EN[t];
  for (const [re, r] of PATRONES_EN) if (re.test(t)) return t.replace(re, r);
  return null;
}
function traducirNodo(n) {
  if (n.nodeType === 3) {
    const v = n.nodeValue, t = v.trim(); if (!t || n.parentElement?.closest('script,style')) return;
    const e = trEN(t); if (e !== null && e !== t) n.nodeValue = v.replace(t, e);
  } else if (n.nodeType === 1) {
    for (const a of ['placeholder', 'title', 'aria-label']) { const v = n.getAttribute && n.getAttribute(a); if (v) { const e = trEN(v.trim()); if (e) n.setAttribute(a, e); } }
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let x;
    while ((x = w.nextNode())) { if (x.nodeType === 3) traducirNodo(x); else for (const a of ['placeholder', 'title', 'aria-label']) { const v = x.getAttribute(a); if (v) { const e = trEN(v.trim()); if (e) x.setAttribute(a, e); } } }
  }
}
function iniciarIdioma() {
  const pie = document.querySelector('.menu-pie');
  if (pie) { const b = document.createElement('button'); b.className = 'btn small'; b.id = 'b-idioma'; b.textContent = IDIOMA === 'en' ? 'ES' : 'EN'; b.title = IDIOMA === 'en' ? 'Español' : 'English';
    b.onclick = () => { try { localStorage.setItem('lola-idioma', IDIOMA === 'en' ? 'es' : 'en'); } catch (e) {} location.reload(); }; pie.appendChild(b); }
  if (IDIOMA !== 'en') return;
  document.documentElement.lang = 'en';
  try { const t0 = texto; texto = (str, ...r) => t0(typeof str === 'string' ? (trEN(str) ?? str) : str, ...r); } catch (e) {}   // textos dibujados en el mapa
  traducirNodo(document.body);
  new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') traducirNodo(m.target); else for (const n of m.addedNodes) traducirNodo(n); } })
    .observe(document.body, { childList: true, subtree: true, characterData: true });
}
iniciarIdioma();
</script>
</html>

// E2E de cuenta: Perfil (fecha y etiqueta de rol), cerrar sesión visible (#11) y preferencias
// sincronizadas (#34). Contra vite y el Supabase local (sin mocks).
//
// Uso:  node tests/e2e/cuenta-preferencias.e2e.cjs [URL_DEL_JUEGO]
//   URL por defecto: http://localhost:5182/   (npx vite --port 5182 --strictPort)
// Variables opcionales:
//   SUPA_HOST   host:puerto de la API de Supabase (por defecto 127.0.0.1:54321)
//   DB_URL      conexión Postgres local, solo para promover a admin y leer perfiles
//               (por defecto postgresql://postgres:postgres@127.0.0.1:54322/postgres)
//   SHOTS       carpeta de capturas (si no se define, no se guardan)
// Requiere el paquete `playwright` ya instalado (no correr `playwright install`).
const { chromium, devices } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const BASE = process.argv[2] || 'http://localhost:5182/';
const SUPA = process.env.SUPA_HOST || '127.0.0.1:54321';
const DB_URL = process.env.DB_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const SHOTS = process.env.SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const sufijo = () => Math.random().toString(36).slice(2, 8);
const CLAVE = 'clave123';
const errores = [];
let fallos = 0;
const ok = (cond, msg) => { if (cond) console.log('  OK   ' + msg); else { fallos++; console.log('  FALLA ' + msg); } };

function sql(consulta) {
  return execFileSync('psql', [DB_URL, '-At', '-c', consulta], { encoding: 'utf8' }).trim();
}
const perfilDb = (nombre) => {
  const [idioma, sonido, rol] = sql(`select coalesce(idioma,'null'), coalesce(sonido::text,'null'), rol from public.perfiles where nombre='${nombre}'`).split('|');
  return { idioma, sonido, rol };
};

const TAMANOS = {
  pixel7: devices['Pixel 7'],
  iphone13: devices['iPhone 13'],
  desktop: { viewport: { width: 1366, height: 768 } },
};

async function nuevoContexto(browser, opts, etiqueta, init) {
  const ctx = await browser.newContext(opts);
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.navegaciones = 0;
  page.on('pageerror', (e) => errores.push(`[${etiqueta}] pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errores.push(`[${etiqueta}] console ${m.text()}`); });
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) page.navegaciones++; });
  return { ctx, page };
}
const esperarLogin = (page) => page.locator('#cu-f-entrar').waitFor({ state: 'visible', timeout: 20000 });
const esperarMenu = (page) => page.waitForFunction(() => {
  const o = document.getElementById('scr-cuenta');
  return o && o.classList.contains('hidden') && window.LolaCuenta && window.LolaCuenta.estado === 'lista';
}, null, { timeout: 20000 });
async function registrar(page, email, nombre) {
  await page.click('#cu-tab-crear');
  await page.fill('#cu-r-email', email);
  await page.fill('#cu-r-clave', CLAVE);
  await page.fill('#cu-r-nombre', nombre);
  await page.press('#cu-r-nombre', 'Enter');
  await esperarMenu(page);
}
async function entrar(page, email) {
  await page.fill('#cu-e-email', email);
  await page.fill('#cu-e-clave', CLAVE);
  await page.press('#cu-e-clave', 'Enter');
}
// Cuenta el tráfico a Supabase con la fase de la partida en cada petición (envuelve fetch antes de que cargue el juego).
const INIT_PETICIONES = `(() => { const f = window.fetch; window.__peticiones = [];
  window.fetch = function (...a) { try { const u = String((a[0] && a[0].url) || a[0]); if (u.includes('54321')) window.__peticiones.push({ u: u.replace(/^https?:\\/\\/[^/]+/, ''), fase: (window.__lola && window.__lola.phase) || null }); } catch (e) {} return f.apply(this, a); }; })();`;
async function iniciarBots(page) {
  await page.click('#puertas [data-p="bots"]');
  await page.click('#b-bots-ir');
  await page.waitForSelector('#dr-roster [data-h]', { timeout: 60000 });
}
async function fijarHeroe(page, h) {
  await page.click(h ? `#dr-roster [data-h="${h}"]` : '#dr-roster [data-h]');
  await page.waitForTimeout(300);
  const modal = await page.evaluate(() => { const m = document.getElementById('dr-modal'); return !!m && !m.classList.contains('hidden'); });
  await page.click(modal ? '#drm-lock' : '#dr-lock');
}
// Espera el combate, lo deja correr `ms` y lo termina de forma determinista (endRound). Devuelve las peticiones hechas en cuenta atrás o combate.
async function correrCombate(page, ms) {
  await page.waitForFunction(() => window.__lola && window.__lola.game && window.__lola.game.phase === 'combat', null, { timeout: 120000, polling: 100 });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(ms);
  await page.evaluate(() => window.__lola.game.endRound());
  await page.waitForFunction(() => window.__lola.phase === 'results' || window.__lola.phase === 'gameover', null, { timeout: 20000 });
  await page.waitForTimeout(500);
  return page.evaluate(() => window.__peticiones.filter((p) => p.fase === 'countdown' || p.fase === 'combat'));
}
async function shot(page, nombre) { if (SHOTS) { await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, nombre + '.png') }); } }
const textoBoton = (page, sel) => page.locator(sel).textContent().then((s) => s.trim());
// Espera a que la base tenga el valor (el guardado va en segundo plano).
async function esperarDb(nombre, cond, ms = 6000) {
  const fin = Date.now() + ms;
  let p;
  while (Date.now() < fin) { p = perfilDb(nombre); if (cond(p)) return p; await new Promise((r) => setTimeout(r, 150)); }
  return p;
}

(async () => {
  const browser = await chromium.launch();
  const email = `pruebaC${sufijo()}@example.com`;
  const nombre = 'PC' + sufijo();
  const idiomaCtx = (v) => `try { if (!localStorage.getItem('lola-idioma')) localStorage.setItem('lola-idioma', '${v}'); } catch (e) {}`;
  try {
    // ------------------------------------------------------------ 1. Perfil: fecha, etiqueta de rol, puente
    console.log('\n== Perfil: fecha y etiqueta de rol');
    const A = await nuevoContexto(browser, TAMANOS.desktop, 'perfil');
    let page = A.page;
    await page.goto(BASE);
    await esperarLogin(page);
    await registrar(page, email, nombre);
    const cuentaPuente = await page.evaluate(() => {
      const c = window.LolaCuenta.cuenta;
      return { claves: Object.keys(c).sort(), congelado: Object.isFrozen(c) && Object.isFrozen(c.heroes) && Object.isFrozen(c.preferencias), rol: c.rol, creadoEn: c.creadoEn, pref: c.preferencias, texto: JSON.stringify(c) };
    });
    ok(JSON.stringify(cuentaPuente.claves) === JSON.stringify(['creadoEn', 'equipadas', 'heroes', 'id', 'nombre', 'preferencias', 'rol', 'skins']), `LolaCuenta.cuenta tiene la forma del contrato (${cuentaPuente.claves.join(',')})`);
    ok(cuentaPuente.congelado, 'LolaCuenta.cuenta está congelada');
    ok(!cuentaPuente.texto.includes('@example.com') && !/email/i.test(cuentaPuente.texto), 'el puente no expone el email');
    ok(cuentaPuente.rol === 'player', 'rol por defecto: player');
    await page.click('#b-perfil');
    await page.locator('#cu-p-desde').waitFor({ state: 'visible' });
    const desde = await textoBoton(page, '#cu-p-desde');
    const esperado = await page.evaluate((iso) => new Date(iso).toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' }), cuentaPuente.creadoEn);
    ok(desde === esperado && /\d{4}/.test(desde), `Perfil muestra "Jugando desde": ${desde}`);
    ok(/Jugando desde/i.test(await textoBoton(page, '#cu-p-desde-l')), 'etiqueta "Jugando desde" en español');
    ok(!(await page.locator('#cu-p-rol').isVisible()), 'player: sin etiqueta Admin');
    ok(!/ingreso|login/i.test(await page.locator('#cu-perfil .cu-dialogo').innerText()), 'Perfil no muestra el último ingreso');
    await shot(page, 'perfil-player-pc');
    await page.click('#cu-p-cerrar');

    sql(`update public.perfiles set rol='admin' where nombre='${nombre}'`);
    await page.reload();
    await esperarMenu(page);
    ok(await page.evaluate(() => window.LolaCuenta.cuenta.rol) === 'admin', 'tras promover con SQL, la cuenta trae rol admin');
    await page.click('#b-perfil');
    await page.locator('#cu-p-rol').waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
    ok(await page.locator('#cu-p-rol').isVisible() && /admin/i.test(await textoBoton(page, '#cu-p-rol')), 'admin: etiqueta Admin visible en Perfil');
    await shot(page, 'perfil-admin-pc');
    await page.click('#cu-p-cerrar');
    sql(`update public.perfiles set rol='player' where nombre='${nombre}'`);
    await A.ctx.close();

    // ------------------------------------------------------------ 2. Cerrar sesión visible (#11)
    for (const [n, opts] of Object.entries(TAMANOS)) {
      console.log(`\n== Cerrar sesión visible y funcional: ${n}`);
      const { ctx, page: p } = await nuevoContexto(browser, opts, 'salida-' + n);
      await p.goto(BASE);
      await esperarLogin(p);
      await entrar(p, email);
      await esperarMenu(p);
      await p.waitForTimeout(400);
      const vis = await p.evaluate(() => {
        const b = document.getElementById('b-salir');
        if (!b) return null;
        const r = b.getBoundingClientRect();
        const home = document.getElementById('scr-home');
        return { dentro: r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, scrollTop: home.scrollTop, texto: b.textContent.trim(), top: Math.round(r.top), vh: innerHeight };
      });
      ok(vis && vis.dentro && vis.scrollTop === 0, `#b-salir "${vis && vis.texto}" a la vista sin scroll (top ${vis && vis.top} de ${vis && vis.vh})`);
      await shot(p, `salida-${n}-menu`);
      await p.click('#b-salir');
      await esperarLogin(p);
      const estado = await p.evaluate(() => ({ estado: window.LolaCuenta.estado, cuenta: window.LolaCuenta.cuenta, claves: Object.keys(localStorage).filter((k) => /^sb-.*-auth-token$/.test(k)) }));
      ok(estado.estado === 'sin_sesion' && estado.cuenta === null && estado.claves.length === 0, 'cierra la sesión: login visible y sesión local borrada');
      await shot(p, `salida-${n}-login`);
      await p.reload();
      await esperarLogin(p);
      ok(await p.evaluate(() => window.LolaCuenta.estado === 'sin_sesion' && window.LolaCuenta.cuenta === null), 'tras recargar sigue sin sesión (LolaCuenta.estado = sin_sesion)');
      await ctx.close();
    }

    // ------------------------------------------------------------ 3. Preferencias entre dispositivos
    console.log('\n== Preferencias: contexto 1 cambia, contexto 2 las aplica');
    const c1 = await nuevoContexto(browser, TAMANOS.desktop, 'pref-1');
    await c1.page.goto(BASE);
    await esperarLogin(c1.page);
    await entrar(c1.page, email);
    await esperarMenu(c1.page);
    let db = await esperarDb(nombre, (x) => x.idioma !== 'null' && x.sonido !== 'null');
    ok(db.idioma === 'es' && db.sonido === 'true', `cuenta nueva: se subió lo local por defecto (idioma=${db.idioma}, sonido=${db.sonido})`);
    await c1.page.click('#b-sonido');
    ok(await textoBoton(c1.page, '#b-sonido') === 'Sonido: no', 'contexto 1: sonido apagado en el menú');
    db = await esperarDb(nombre, (x) => x.sonido === 'false');
    ok(db.sonido === 'false', 'el sonido apagado llegó a la base');
    // Idioma: recarga inmediata, debe guardarse antes.
    const navAntes = c1.page.navegaciones;
    await Promise.all([c1.page.waitForNavigation({ timeout: 8000 }), c1.page.click('#b-idioma')]);
    await esperarMenu(c1.page);
    ok(c1.page.navegaciones === navAntes + 1, 'el cambio de idioma recarga una sola vez');
    db = perfilDb(nombre);
    ok(db.idioma === 'en', `el idioma llegó a la base antes de recargar (idioma=${db.idioma})`);
    ok(await textoBoton(c1.page, '#b-sonido') === 'Sound: off', 'contexto 1 tras recargar: inglés y sonido apagado (el servidor no lo revierte)');
    await new Promise((r) => setTimeout(r, 2500));
    ok(c1.page.navegaciones === navAntes + 1, 'sin bucle de recargas en el contexto 1');
    await c1.ctx.close();

    const c2 = await nuevoContexto(browser, TAMANOS.pixel7, 'pref-2');
    await c2.page.goto(BASE);
    await esperarLogin(c2.page);
    ok(await c2.page.evaluate(() => localStorage.getItem('lola-idioma')) === null, 'contexto 2 parte limpio (sin preferencias locales)');
    await entrar(c2.page, email);
    // El servidor manda: escribe el idioma y recarga una sola vez.
    await c2.page.waitForFunction(() => document.getElementById('b-idioma') && document.getElementById('b-idioma').textContent === 'ES', null, { timeout: 15000 });
    await esperarMenu(c2.page);
    ok(await c2.page.evaluate(() => localStorage.getItem('lola-idioma')) === 'en', 'contexto 2: idioma en inglés aplicado desde el servidor');
    ok(await textoBoton(c2.page, '#b-sonido') === 'Sound: off', 'contexto 2: sonido apagado aplicado desde el servidor');
    ok(await c2.page.evaluate(() => localStorage.getItem('lola-sonido')) === '0', 'contexto 2: lola-sonido=0 en el almacenamiento local');
    await new Promise((r) => setTimeout(r, 3000));
    ok(c2.page.navegaciones === 2, `contexto 2: exactamente una recarga y sin bucle (navegaciones=${c2.page.navegaciones})`);
    ok(perfilDb(nombre).idioma === 'en' && perfilDb(nombre).sonido === 'false', 'el contexto 2 no pisó los valores del servidor');
    await shot(c2.page, 'prefs-contexto2-ingles');
    // Volver a español y sonido sí desde el contexto 2; luego un tercer contexto lo ve.
    await c2.page.click('#b-sonido');
    await Promise.all([c2.page.waitForNavigation({ timeout: 8000 }), c2.page.click('#b-idioma')]);
    await esperarMenu(c2.page);
    db = await esperarDb(nombre, (x) => x.idioma === 'es' && x.sonido === 'true');
    ok(db.idioma === 'es' && db.sonido === 'true', 'contexto 2: volver a es y sonido sí también se guarda');
    await c2.ctx.close();
    const c3 = await nuevoContexto(browser, TAMANOS.desktop, 'pref-3', idiomaCtx('en') + `try { if (!localStorage.getItem('lola-sonido')) localStorage.setItem('lola-sonido', '0'); } catch (e) {}`);
    await c3.page.goto(BASE);
    await esperarLogin(c3.page);
    await entrar(c3.page, email);
    await c3.page.waitForFunction(() => document.getElementById('b-idioma') && document.getElementById('b-idioma').textContent === 'EN', null, { timeout: 15000 });
    await esperarMenu(c3.page);
    ok(await textoBoton(c3.page, '#b-sonido') === 'Sonido: sí' && await c3.page.evaluate(() => localStorage.getItem('lola-idioma')) === 'es', 'contexto 3 (local en/no): gana el servidor (es/sí)');
    await c3.ctx.close();

    // ------------------------------------------------------------ 4. Servidor sin valores: se sube lo local
    console.log('\n== Preferencias: servidor en null, se sube lo local');
    const email2 = `pruebaC${sufijo()}@example.com`;
    const nombre2 = 'PC' + sufijo();
    const c4 = await nuevoContexto(browser, TAMANOS.desktop, 'pref-null', idiomaCtx('en') + `try { if (!localStorage.getItem('lola-sonido')) localStorage.setItem('lola-sonido', '0'); } catch (e) {}`);
    await c4.page.goto(BASE);
    await esperarLogin(c4.page);
    await registrar(c4.page, email2, nombre2);
    db = await esperarDb(nombre2, (x) => x.idioma !== 'null' && x.sonido !== 'null');
    ok(db.idioma === 'en' && db.sonido === 'false', `cuenta nueva con local en/no: se subió a la base (idioma=${db.idioma}, sonido=${db.sonido})`);
    await new Promise((r) => setTimeout(r, 1500));
    ok(c4.page.navegaciones === 1, `subir lo local no recarga (navegaciones=${c4.page.navegaciones})`);
    // Mismo caso por SQL: perfil con null y valores locales distintos de los de fábrica.
    sql(`update public.perfiles set idioma=null, sonido=null where nombre='${nombre2}'`);
    await c4.page.reload();
    await esperarMenu(c4.page);
    db = await esperarDb(nombre2, (x) => x.idioma !== 'null' && x.sonido !== 'null');
    ok(db.idioma === 'en' && db.sonido === 'false', 'null en el servidor al volver a cargar: se vuelve a subir lo local');
    await c4.ctx.close();

    // ------------------------------------------------------------ 4b. B1: otras publicaciones de la cuenta no borran las skins
    console.log('\n== B1: canje + equipar, luego sonido y renombrar: la skin sigue');
    const c6 = await nuevoContexto(browser, TAMANOS.desktop, 'b1', INIT_PETICIONES);
    const p6 = c6.page;
    await p6.goto(BASE);
    await esperarLogin(p6);
    await entrar(p6, email);
    await esperarMenu(p6);
    await p6.waitForFunction(() => window.LolaSkins && window.LolaSkins.lista, null, { timeout: 15000 });
    const estadoSkin = () => p6.evaluate(() => ({ tiene: window.LolaSkins.tiene('smok', 'marea'), elegida: skinElegida('smok'), draft: (S.skinDraft || {}).smok,
      enCuenta: window.LolaCuenta.cuenta.skins.some((x) => x.heroe === 'smok' && x.skin === 'marea'), eqCuenta: window.LolaCuenta.cuenta.equipadas.smok }));
    const canje = await p6.evaluate(() => window.LolaSkins.canjear('MAREA'));
    ok(canje.ok || canje.error === 'codigo_ya_canjeado', 'MAREA canjeada (o ya la tenía)');
    await p6.evaluate(() => { S.skinDraft = Object.assign({}, S.skinDraft, { smok: 'marea' }); window.LolaSkins.equipar('smok', 'marea'); });
    await p6.waitForResponse((r) => r.url().includes('/rpc/equipar_skin'), { timeout: 8000 }).catch(() => {});
    let e = await estadoSkin();
    ok(e.tiene && e.elegida === 'marea' && e.enCuenta && e.eqCuenta === 'marea', 'tras canjear y equipar: LolaSkins y LolaCuenta.cuenta al día');
    await p6.click('#b-sonido');
    await esperarDb(nombre, (x) => x.sonido !== db.sonido);
    await p6.waitForTimeout(600);
    e = await estadoSkin();
    ok(e.tiene && e.elegida === 'marea' && e.draft === 'marea' && e.enCuenta && e.eqCuenta === 'marea', 'tras guardar el sonido: la skin sigue desbloqueada y elegida');
    const nuevoNombre = 'PR' + sufijo();
    await p6.click('#b-perfil');
    await p6.fill('#cu-p-nombre', nuevoNombre);
    await p6.click('#cu-p-guardar');
    await p6.locator('#cu-p-ok').filter({ hasText: /./ }).waitFor({ timeout: 8000 });
    await p6.click('#cu-p-cerrar');
    e = await estadoSkin();
    ok(e.tiene && e.elegida === 'marea' && e.enCuenta && e.eqCuenta === 'marea', 'tras renombrar en Perfil: la skin sigue desbloqueada y elegida');
    // Varias pulsaciones seguidas: pocas peticiones y gana el último valor.
    const reqs = [];
    p6.on('request', (r) => { if (r.url().includes('/rpc/guardar_preferencias')) reqs.push(r.postData()); });
    for (let i = 0; i < 6; i++) await p6.click('#b-sonido', { delay: 0 });
    await p6.waitForTimeout(1500);
    const localSon = await p6.evaluate(() => localStorage.getItem('lola-sonido') !== '0');
    ok(reqs.length <= 2, `6 pulsaciones de sonido: ${reqs.length} petición(es) a guardar_preferencias`);
    ok(perfilDb(nuevoNombre).sonido === String(localSon), `el último valor gana (local=${localSon}, base=${perfilDb(nuevoNombre).sonido})`);
    ok(await p6.evaluate(() => (localStorage.getItem('lola-pref-pendiente') || '').includes('sonido')) === false, 'el marcador pendiente de sonido se limpió');
    // Mismo caso en pleno draft: la respuesta de guardar_preferencias llega con el draft abierto.
    await p6.route('**/rpc/guardar_preferencias', async (route) => { await new Promise((f) => setTimeout(f, 3000)); route.continue(); });
    const pet = p6.waitForRequest((r) => r.url().includes('/rpc/guardar_preferencias'), { timeout: 8000 });
    await p6.click('#b-sonido');
    await pet;
    await iniciarBots(p6);
    ok(await p6.evaluate(() => S.phase) === 'draft', 'en el draft de bots con el guardado de preferencias aún en vuelo');
    ok(await p6.evaluate(() => skinElegida('smok')) === 'marea', 'draft: skinElegida(smok) = marea antes de que llegue la respuesta');
    await p6.waitForResponse((r) => r.url().includes('/rpc/guardar_preferencias'), { timeout: 10000 });
    await p6.waitForTimeout(500);
    e = await estadoSkin();
    ok(await p6.evaluate(() => S.phase) === 'draft' && e.tiene && e.elegida === 'marea' && e.draft === 'marea', 'draft: al llegar la respuesta la skin sigue elegida (se enviaría marea, no base)');
    await p6.unroute('**/rpc/guardar_preferencias');
    await c6.ctx.close();

    // ------------------------------------------------------------ 5. J1: nada hacia Supabase en combate
    console.log('\n== J1: el sonido (tecla M) en combate no llama a Supabase; se guarda al volver al menú');
    const c5 = await nuevoContexto(browser, TAMANOS.desktop, 'j1', INIT_PETICIONES + `try { localStorage.setItem('lola-modo','2v2'); localStorage.setItem('lola-draft','libre'); } catch (e) {}`);
    await c5.page.goto(BASE);
    await esperarLogin(c5.page);
    await entrar(c5.page, email);
    await esperarMenu(c5.page);
    await esperarDb(nuevoNombre, (x) => x.sonido !== undefined);
    const antesM = perfilDb(nuevoNombre).sonido;
    const peticiones = [];
    let vigilando = false;
    c5.page.on('request', (r) => { if (vigilando && r.url().includes(SUPA)) peticiones.push(r.url().replace(/^https?:\/\/[^/]+/, '')); });
    await iniciarBots(c5.page);
    await fijarHeroe(c5.page);
    await c5.page.waitForFunction(() => window.__lola.game && window.__lola.game.phase === 'countdown', null, { timeout: 120000, polling: 50 });
    vigilando = true;   // desde la cuenta atrás hasta el final de la partida
    await c5.page.keyboard.press('m');
    const enCombate = await correrCombate(c5.page, 12000);
    vigilando = false;
    ok(enCombate.length === 0 && peticiones.length === 0, `cero peticiones a Supabase en cuenta atrás y combate con la tecla M, hasta el fin de la partida (fetch: ${enCombate.length}, red: ${peticiones.length})`);
    ok(perfilDb(nuevoNombre).sonido === antesM, 'en combate el cambio de sonido aún no está en la base (queda en cola)');
    await c5.page.evaluate(() => { document.getElementById('b-pausa').classList.remove('hidden'); });
    await c5.page.evaluate(() => { const b = document.getElementById('b-inicio'); b && b.click(); });
    await c5.page.waitForFunction(() => !document.getElementById('scr-home').classList.contains('hidden'), null, { timeout: 15000 });
    db = await esperarDb(nuevoNombre, (x) => x.sonido !== antesM, 8000);
    ok(db.sonido !== antesM, 'al volver al menú, el sonido cambiado en combate se guarda');
    await c5.ctx.close();
  } catch (e) {
    fallos++;
    console.log('EXCEPCION', e);
  } finally {
    await browser.close();
  }
  console.log(`\nerrores de consola o de página: ${errores.length}`);
  for (const e of errores) console.log('   ' + e.slice(0, 300));
  ok(errores.length === 0, 'sin errores de consola');
  console.log(`\n${fallos === 0 ? 'TODO OK' : 'HAY FALLOS (' + fallos + ')'}`);
  process.exit(fallos === 0 ? 0 : 1);
})();

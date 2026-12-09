// E2E de skins y códigos en la cuenta (issue #12, spec seccion 6).
// Uso: node tests/e2e/skins.e2e.cjs [URL]   (por defecto http://localhost:5181/)
// Requiere: vite en el puerto indicado y el Supabase local (http://127.0.0.1:54321) con las
// funciones canjear_codigo y equipar_skin. Usa el paquete `playwright` ya instalado.
// Cada corrida crea cuentas nuevas con emails al azar.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const DB_URL = process.env.DB_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const BASE = process.argv[2] || 'http://localhost:5181/';
const SUPA = '127.0.0.1:54321';
const CLAVE = 'clave123';
const errores = [];
let fallos = 0;
const ok = (cond, msg) => { if (cond) console.log('  OK  ', msg); else { fallos++; console.log('  FALLA', msg); } };
const sufijo = () => Math.random().toString(36).slice(2, 8);

async function nuevaPagina(browser, etiqueta, { idioma } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  if (idioma) await ctx.addInitScript((i) => { try { localStorage.setItem('lola-idioma', i); } catch (e) {} }, idioma);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errores.push(`[${etiqueta}] pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errores.push(`[${etiqueta}] console ${m.text()}`); });
  return { ctx, page };
}
const esperarMenu = (page) => page.waitForFunction(() => {
  const o = document.getElementById('scr-cuenta');
  return o && o.classList.contains('hidden') && window.LolaCuenta && window.LolaCuenta.estado === 'lista';
}, null, { timeout: 20000 });
const esperarLogin = (page) => page.locator('#cu-f-entrar').waitFor({ state: 'visible', timeout: 20000 });
// Espera a que LolaSkins conozca las skins de la cuenta (vienen de LolaCuenta.cuenta, es decir de mi_cuenta).
const esperarSkins = (page) => page.waitForFunction(() => window.LolaSkins && window.LolaSkins.lista, null, { timeout: 15000 });

async function registrar(page, email, nombre) {
  await page.goto(BASE);
  await esperarLogin(page);
  await page.click('#cu-tab-crear');
  await page.fill('#cu-r-email', email);
  await page.fill('#cu-r-clave', CLAVE);
  await page.fill('#cu-r-nombre', nombre);
  await page.waitForFunction(() => document.getElementById('cu-r-nombre-disp').dataset.estado === 'si', null, { timeout: 8000 });
  await page.press('#cu-r-nombre', 'Enter');
  await esperarMenu(page);
  await esperarSkins(page);
}
async function entrar(page, email) {
  await page.goto(BASE);
  await esperarLogin(page);
  await page.click('#cu-tab-entrar');
  await page.fill('#cu-e-email', email);
  await page.fill('#cu-e-clave', CLAVE);
  await page.press('#cu-e-clave', 'Enter');
  await esperarMenu(page);
  await esperarSkins(page);
}

// Canjea un código en la ventana y devuelve { texto, clase }.
async function canjear(page, codigo) {
  if (await page.locator('#cod-ov').isVisible().catch(() => false) === false) await page.click('#b-col-codigo');
  await page.fill('#cod-in', codigo);
  await page.click('#cod-ok');
  await page.waitForFunction(() => { const m = document.getElementById('cod-msg'); return m && m.textContent && !/Canjeando|Redeeming/.test(m.textContent); }, null, { timeout: 15000 });
  return page.evaluate(() => ({ texto: document.getElementById('cod-msg').textContent, clase: document.getElementById('cod-msg').className }));
}
async function cerrarCanje(page) { if (await page.locator('#cod-ov').isVisible().catch(() => false)) await page.click('#cod-ov .skin-x'); }

// Abre la ficha de smok en la colección y la ventana de skins.
async function abrirSkinsSmok(page) {
  if (await page.locator('#scr-coleccion').isHidden()) await page.click('#b-coleccion');
  if (await page.locator('#ficha').isVisible()) await page.click('#fi-cerrar');
  await page.click('#col-grid [data-h="smok"]');
  await page.click('#fi-cuerpo .fi-skins');
  await page.locator('#skin-ov').waitFor({ state: 'visible' });
}
async function elegirSkin(page, sk) {
  const [resp] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/rpc/equipar_skin'), { timeout: 10000 }),
    page.click(`#skin-ov .skin-op[data-sk="${sk}"]`),
  ]);
  return resp.status();
}
const sinRedes = (page) => page.evaluate(() => ({
  eq: window.LolaSkins.equipada('smok'), tiene: window.LolaSkins.tiene('smok', 'marea'), draft: (S.skinDraft || {}).smok, elegida: skinElegida('smok'),
}));

async function flujoPrincipal(browser) {
  console.log('\n== canje y equipar en el contexto 1');
  const email = `pruebaB${sufijo()}@example.com`, nombre = 'PB' + sufijo();
  const c1 = await nuevaPagina(browser, 'ctx1');
  const p1 = c1.page;
  await registrar(p1, email, nombre);
  let s = await sinRedes(p1);
  ok(!s.tiene && !s.eq, 'cuenta nueva: sin skin Marea ni equipada');

  // Antes de canjear la skin está bloqueada
  await p1.click('#b-coleccion');
  await abrirSkinsSmok(p1);
  ok(await p1.locator('#skin-ov .skin-op.bloq').count() === 1, 'Marea aparece Bloqueada antes de canjear');
  await p1.click('#skin-ov .skin-x');
  await p1.click('#fi-cerrar');
  await p1.click('#b-col-volver');

  // Errores de canje
  const peticionesCanje = [];
  p1.on('request', (r) => { if (r.url().includes('/rpc/canjear_codigo')) peticionesCanje.push(r.postData()); });
  let r = await canjear(p1, 'NOEXISTE9');
  ok(r.texto === 'Código inválido' && /mal/.test(r.clase), `código desconocido: "${r.texto}"`);
  r = await canjear(p1, '   ');
  ok(r.texto === 'Código inválido', 'código vacío: Código inválido (sin llamar al servidor)');
  ok(peticionesCanje.length === 1, 'el código vacío no genera petición');

  // Botón deshabilitado mientras espera: se retrasa la respuesta del servidor
  await p1.route('**/rpc/canjear_codigo', async (route) => { await new Promise((f) => setTimeout(f, 800)); route.continue(); });
  await p1.fill('#cod-in', 'MAREA');
  await p1.click('#cod-ok');
  ok(await p1.locator('#cod-ok').isDisabled(), 'el botón Redimir queda deshabilitado mientras espera');
  ok(/Canjeando/.test(await p1.locator('#cod-msg').textContent()), 'muestra "Canjeando…" mientras espera');
  await p1.waitForFunction(() => /Desbloqueaste/.test(document.getElementById('cod-msg').textContent), null, { timeout: 15000 });
  await p1.unroute('**/rpc/canjear_codigo');
  r = await p1.evaluate(() => ({ t: document.getElementById('cod-msg').textContent, c: document.getElementById('cod-msg').className, dis: document.getElementById('cod-ok').disabled }));
  ok(r.t === 'Desbloqueaste: Smok Marea' && /ok/.test(r.c), `MAREA muestra lo desbloqueado: "${r.t}"`);
  ok(!r.dis, 'el botón se habilita al terminar');
  s = await sinRedes(p1);
  ok(s.tiene, 'LolaSkins.tiene(smok, marea) sin recargar');

  r = await canjear(p1, 'MAREA');
  ok(r.texto === 'Ya canjeaste este código', `MAREA otra vez: "${r.texto}"`);
  r = await canjear(p1, 'marea');
  ok(r.texto === 'Ya canjeaste este código', 'el código se normaliza (minúsculas): ya canjeado');
  await cerrarCanje(p1);

  // Ahora desbloqueada: se elige y se equipa en segundo plano
  await abrirSkinsSmok(p1);
  ok(await p1.locator('#skin-ov .skin-op[data-sk="marea"]').count() === 1 && await p1.locator('#skin-ov .skin-op.bloq').count() === 0, 'Marea aparece desbloqueada tras canjear (sin recargar)');
  const st = await elegirSkin(p1, 'marea');
  ok(st === 204 || st === 200, `equipar_skin responde ${st}`);
  s = await sinRedes(p1);
  ok(s.eq === 'marea' && s.draft === 'marea' && s.elegida === 'marea', 'Marea elegida y equipada en memoria');

  // Recarga del mismo contexto: persiste
  await p1.reload();
  await esperarMenu(p1); await esperarSkins(p1);
  s = await sinRedes(p1);
  ok(s.tiene && s.eq === 'marea' && s.draft === 'marea' && s.elegida === 'marea', 'tras recargar: Marea desbloqueada, equipada y elegida');

  // Contexto 2: mismo usuario, otro navegador sin sesión previa
  console.log('\n== otro contexto con la misma cuenta');
  const c2 = await nuevaPagina(browser, 'ctx2');
  const p2 = c2.page;
  await entrar(p2, email);
  s = await sinRedes(p2);
  ok(s.tiene && s.eq === 'marea' && s.draft === 'marea' && s.elegida === 'marea', 'contexto 2: Marea desbloqueada y equipada');
  await abrirSkinsSmok(p2);
  ok(await p2.locator('#skin-ov .skin-op.sel[data-sk="marea"]').count() === 1, 'contexto 2: la ventana de skins marca Marea como elegida');
  // Volver a Clásico y comprobar que persiste en el contexto 1
  await elegirSkin(p2, 'base');
  s = await sinRedes(p2);
  ok(s.eq === undefined && s.draft === 'base', 'contexto 2: Clásico equipado (se borra la equipada)');
  await p1.reload();
  await esperarMenu(p1); await esperarSkins(p1);
  s = await sinRedes(p1);
  ok(s.tiene && s.eq === undefined && s.elegida === undefined, 'contexto 1 recargado: Marea sigue desbloqueada y ya no está equipada');
  await c2.ctx.close();

  // Otra cuenta no ve la skin
  console.log('\n== otra cuenta distinta');
  const c3 = await nuevaPagina(browser, 'ctx3');
  await registrar(c3.page, `pruebaB${sufijo()}@example.com`, 'PB' + sufijo());
  s = await sinRedes(c3.page);
  ok(!s.tiene && !s.eq, 'otra cuenta: sin Marea');
  let r3 = await canjear(c3.page, 'MAREA');
  ok(r3.texto === 'Desbloqueaste: Smok Marea', 'otra cuenta sí puede canjear MAREA (código sin límite)');
  r3 = await canjear(c3.page, 'M0NKE');
  ok(r3.texto === 'Desbloqueaste: Ton Simio', `M0NKE desbloquea Ton Simio: "${r3.texto}"`);
  await c3.ctx.close();

  return { email, c1 };
}

async function flujoIngles(browser, email) {
  console.log('\n== mensajes en inglés');
  const c = await nuevaPagina(browser, 'en', { idioma: 'en' });
  await entrar(c.page, email);
  let r = await canjear(c.page, 'NOEXISTE9');
  ok(r.texto === 'Invalid code', `inglés: código desconocido "${r.texto}"`);
  r = await canjear(c.page, 'MAREA');
  ok(r.texto === 'You already redeemed this code', `inglés: ya canjeado "${r.texto}"`);
  await c.ctx.close();
}

// Sin servidor: mensaje de conexión (no se muestra texto crudo del servidor)
async function flujoSinRed(browser, email) {
  console.log('\n== sin conexión durante el canje');
  const c = await nuevaPagina(browser, 'sinred');
  await entrar(c.page, email);
  await c.page.route((u) => u.host === SUPA && u.pathname.includes('/rpc/canjear_codigo'), (r) => r.abort('connectionrefused'));
  const r = await canjear(c.page, 'MAREA');
  ok(r.texto === 'No hay conexión con el servidor. Inténtalo de nuevo', `sin red: "${r.texto}"`);
  ok(await c.page.locator('#cod-ok').isEnabled(), 'el botón vuelve a habilitarse tras el error');
  await c.ctx.close();
}

// Códigos vencido y agotado: se crean por SQL con nombres al azar.
function sql(q) { return execFileSync('psql', [DB_URL, '-At', '-c', q], { encoding: 'utf8' }).trim(); }
async function flujoLimites(browser) {
  console.log('\n== códigos vencido y agotado');
  const mayus = () => Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
  const venc = 'VENC' + mayus(), agot = 'AGOT' + mayus();
  sql(`insert into public.codigos (codigo, vence_en, nota) values ('${venc}', now() - interval '1 day', 'prueba e2e vencido')`);
  sql(`insert into public.codigo_premios (codigo, tipo, heroe_id, skin_id) values ('${venc}', 'skin', 'smok', 'marea')`);
  sql(`insert into public.codigos (codigo, usos_max, nota) values ('${agot}', 1, 'prueba e2e agotado')`);
  sql(`insert into public.codigo_premios (codigo, tipo, heroe_id, skin_id) values ('${agot}', 'skin', 'ton', 'simio')`);
  try {
    const a = await nuevaPagina(browser, 'lim-a');
    await registrar(a.page, `pruebaB${sufijo()}@example.com`, 'PB' + sufijo());
    let r = await canjear(a.page, venc);
    ok(r.texto === 'Este código ya venció' && /mal/.test(r.clase), `código vencido: "${r.texto}"`);
    r = await canjear(a.page, agot);
    ok(/^Desbloqueaste/.test(r.texto), `el primer jugador canjea el código de un solo uso: "${r.texto}"`);
    await a.ctx.close();
    const b = await nuevaPagina(browser, 'lim-b');
    await registrar(b.page, `pruebaB${sufijo()}@example.com`, 'PB' + sufijo());
    r = await canjear(b.page, agot);
    ok(r.texto === 'Este código ya se agotó' && /mal/.test(r.clase), `código agotado para el segundo jugador: "${r.texto}"`);
    ok(!(await b.page.evaluate(() => window.LolaSkins.tiene('ton', 'simio'))), 'el código agotado no entrega la skin');
    await b.ctx.close();
    const en = await nuevaPagina(browser, 'lim-en', { idioma: 'en' });
    await registrar(en.page, `pruebaB${sufijo()}@example.com`, 'PB' + sufijo());
    r = await canjear(en.page, venc);
    ok(r.texto === 'This code has expired', `inglés vencido: "${r.texto}"`);
    r = await canjear(en.page, agot);
    ok(r.texto === 'This code has run out', `inglés agotado: "${r.texto}"`);
    await en.ctx.close();
  } finally {
    sql(`delete from public.canjes where codigo in ('${venc}', '${agot}')`);
    sql(`delete from public.codigo_premios where codigo in ('${venc}', '${agot}')`);
    sql(`delete from public.codigos where codigo in ('${venc}', '${agot}')`);
  }
}

// J1: ninguna petición a Supabase durante la cuenta atrás ni el combate contra bots, hasta que la partida termina.
// Antes de bloquear el héroe se equipa una skin en el draft (esa petición va en el draft y debe haber terminado al empezar la cuenta atrás).
async function flujoJ1(browser, email) {
  console.log('\n== J1: sin peticiones a Supabase en combate (con skin equipada en el draft)');
  const c = await nuevaPagina(browser, 'j1');
  await c.ctx.addInitScript(() => { try { localStorage.setItem('lola-modo', '2v2'); localStorage.setItem('lola-draft', 'libre'); } catch (e) {} });
  await c.ctx.addInitScript(`(() => { const f = window.fetch; window.__peticiones = [];
    window.fetch = function (...a) { try { const u = String((a[0] && a[0].url) || a[0]); if (u.includes('54321')) window.__peticiones.push({ u, fase: (window.__lola && window.__lola.phase) || null }); } catch (e) {} return f.apply(this, a); }; })();`);
  const p = c.page;
  await entrar(p, email);
  const red = [];
  let vigilando = false;
  p.on('request', (r) => { if (vigilando && r.url().includes(SUPA)) red.push(r.url()); });
  await p.click('#puertas [data-p="bots"]');
  await p.click('#b-bots-ir');
  await p.waitForSelector('#dr-roster [data-h="smok"]', { timeout: 60000 });
  await p.click('#dr-roster [data-h="smok"]');
  await p.waitForTimeout(300);
  // Skins del héroe en el draft: Marea (ya canjeada) se equipa justo antes de fijar.
  const botonSkins = p.locator('.fi-skins:visible').first();
  const eq = p.waitForResponse((r) => r.url().includes('/rpc/equipar_skin'), { timeout: 10000 });
  if (await botonSkins.count()) { await botonSkins.click(); await p.click('#skin-ov .skin-op[data-sk="marea"]'); }
  else await p.evaluate(() => { S.skinDraft = Object.assign({}, S.skinDraft, { smok: 'marea' }); window.LolaSkins.equipar('smok', 'marea'); });
  await eq;
  ok(await p.evaluate(() => skinElegida('smok')) === 'marea', 'Marea elegida y equipada en el draft');
  const modal = await p.evaluate(() => { const m = document.getElementById('dr-modal'); return !!m && !m.classList.contains('hidden'); });
  await p.click(modal ? '#drm-lock' : '#dr-lock');
  await p.waitForFunction(() => window.__lola.game && window.__lola.game.phase === 'countdown', null, { timeout: 120000, polling: 50 });
  vigilando = true;
  await p.waitForFunction(() => window.__lola.game.phase === 'combat', null, { timeout: 60000, polling: 100 });
  await p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(15000);
  await p.evaluate(() => window.__lola.game.endRound());   // termina la partida de forma determinista
  await p.waitForFunction(() => window.__lola.phase === 'results' || window.__lola.phase === 'gameover', null, { timeout: 20000 });
  await p.waitForTimeout(500);
  vigilando = false;
  const dentro = await p.evaluate(() => window.__peticiones.filter((x) => x.fase === 'countdown' || x.fase === 'combat'));
  ok(dentro.length === 0 && red.length === 0, `cero peticiones a Supabase en cuenta atrás y combate hasta el final (fetch ${dentro.length}, red ${red.length})`);
  await c.ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    const { email, c1 } = await flujoPrincipal(browser);
    await c1.ctx.close();
    await flujoIngles(browser, email);
    await flujoSinRed(browser, email);
    await flujoLimites(browser);
    await flujoJ1(browser, email);
  } catch (e) {
    fallos++;
    console.log('EXCEPCIÓN', e);
  } finally {
    await browser.close();
  }
  // Los fallos de red forzados (route.abort) aparecen como errores de consola del navegador.
  const esperados = errores.filter((e) => /ERR_CONNECTION_REFUSED|Failed to load resource/.test(e));
  const otros = errores.filter((e) => !esperados.includes(e));
  console.log(`\nerrores de consola esperados (red bloqueada a propósito): ${esperados.length}`);
  console.log(`otros errores de página/consola: ${otros.length}`);
  for (const e of otros) console.log('   ', e.slice(0, 300));
  console.log(`\nskins: ${fallos === 0 && otros.length === 0 ? 'TODO OK' : 'HAY FALLOS (' + fallos + ')'}`);
  process.exit(fallos === 0 && otros.length === 0 ? 0 : 1);
})();

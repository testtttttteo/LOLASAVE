// Humo de los modos de juego (J5): cada modo llega a combate sin errores de consola.
//   * contra bots (2v2) y contra bots todos contra todos
//   * arena de entrenamiento
//   * online por código (dos contextos: anfitrión e invitado, con un bot por equipo)
// El modo PvE (Aventura) ya no tiene entrada en el menú ("PvE eliminado", index.html), así que no se puede abrir desde la interfaz.
//
// Uso: node tests/e2e/modos.e2e.cjs [URL]   (por defecto http://localhost:5182/)
// Requiere vite y el Supabase local. El modo online usa el servidor de señalización de PeerJS (0.peerjs.com):
// necesita salida a internet. Cada corrida crea cuentas nuevas con emails al azar.
const { chromium } = require('playwright');

const BASE = process.argv[2] || 'http://localhost:5182/';
const CLAVE = 'clave123';
const errores = [];
let fallos = 0;
const ok = (cond, msg) => { if (cond) console.log('  OK   ' + msg); else { fallos++; console.log('  FALLA ' + msg); } };
const sufijo = () => Math.random().toString(36).slice(2, 8);

async function nuevo(browser, etiqueta, init) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errores.push(`[${etiqueta}] pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errores.push(`[${etiqueta}] console ${m.text()}`); });
  return { ctx, page };
}
async function registrar(page) {
  await page.goto(BASE);
  await page.locator('#cu-f-entrar').waitFor({ state: 'visible', timeout: 20000 });
  await page.click('#cu-tab-crear');
  await page.fill('#cu-r-email', `pruebaC${sufijo()}@example.com`);
  await page.fill('#cu-r-clave', CLAVE);
  await page.fill('#cu-r-nombre', 'PM' + sufijo());
  await page.press('#cu-r-nombre', 'Enter');
  await page.waitForFunction(() => window.LolaCuenta && window.LolaCuenta.estado === 'lista' && document.getElementById('scr-cuenta').classList.contains('hidden'), null, { timeout: 20000 });
}
// Elige un héroe en el draft y lo fija (con o sin ventana de detalle).
async function fijar(page, heroe) {
  await page.waitForSelector('#dr-roster [data-h]', { timeout: 60000 });
  await page.click(heroe ? `#dr-roster [data-h="${heroe}"]` : '#dr-roster [data-h]');
  await page.waitForTimeout(300);
  const modal = await page.evaluate(() => { const m = document.getElementById('dr-modal'); return !!m && !m.classList.contains('hidden'); });
  await page.click(modal ? '#drm-lock' : '#dr-lock');
}
const enCombate = (page) => page.waitForFunction(() => window.__lola && window.__lola.phase === 'combat', null, { timeout: 120000, polling: 100 });
async function volverAlMenu(page) {
  await page.evaluate(() => { document.getElementById('b-pausa').classList.remove('hidden'); document.getElementById('b-inicio').click(); });
  await page.waitForFunction(() => !document.getElementById('scr-home').classList.contains('hidden'), null, { timeout: 15000 });
}
async function hayCombate(page, nombre) {
  await enCombate(page);
  await page.waitForTimeout(3000);   // unos segundos peleando
  const s = await page.evaluate(() => ({ fase: window.__lola.phase, jugadores: window.__lola.meta ? window.__lola.meta.players.length : -1 }));
  ok(s.fase === 'combat', `${nombre}: llegó a combate y sigue en combate tras 3 s (${s.jugadores} jugadores)`);
}

async function bots(browser, modo, titulo) {
  console.log(`\n== ${titulo}`);
  const { ctx, page } = await nuevo(browser, titulo, `try { localStorage.setItem('lola-modo', '${modo}'); localStorage.setItem('lola-draft', 'libre'); } catch (e) {}`);
  await registrar(page);
  await page.click('#puertas [data-p="bots"]');
  await page.click('#b-bots-ir');
  await fijar(page);
  await hayCombate(page, titulo);
  await volverAlMenu(page);
  ok(await page.evaluate(() => window.__lola.phase === null && !window.__lola.game), `${titulo}: vuelve al menú sin partida activa`);
  await ctx.close();
}

async function entrenamiento(browser) {
  console.log('\n== arena de entrenamiento');
  const { ctx, page } = await nuevo(browser, 'entreno');
  await registrar(page);
  await page.click('#b-entreno-h');
  await fijar(page);
  await hayCombate(page, 'entrenamiento');
  await volverAlMenu(page);
  ok(await page.evaluate(() => window.__lola.phase === null && !window.__lola.game), 'entrenamiento: vuelve al menú sin partida activa');
  await ctx.close();
}

async function online(browser) {
  console.log('\n== online por código (anfitrión + invitado)');
  const h = await nuevo(browser, 'host');
  const g = await nuevo(browser, 'guest');
  await registrar(h.page);
  await registrar(g.page);
  await h.page.click('#puertas [data-p="online"]');
  await h.page.click('#b-create');
  await h.page.waitForFunction(() => window.__lola && window.__lola.code && window.__lola.code.length === 4, null, { timeout: 30000 });
  const codigo = await h.page.evaluate(() => window.__lola.code);
  ok(/^[A-Z]{4}$/.test(codigo), `sala creada con código ${codigo}`);
  await g.page.click('#puertas [data-p="online"]');
  await g.page.fill('#in-code', codigo);
  await g.page.click('#b-join');
  await g.page.waitForFunction(() => window.__lola && window.__lola.mode === 'client' && window.__lola.meta && window.__lola.meta.players.length >= 2, null, { timeout: 30000 });
  ok(await g.page.evaluate(() => window.__lola.mode === 'client'), 'el invitado entró a la sala');
  await h.page.click('#b-addbot');
  await h.page.click('#b-addbot');
  await h.page.waitForFunction(() => !document.getElementById('b-start').disabled, null, { timeout: 10000 });
  await h.page.click('#b-start');
  await fijar(h.page, 'beast');
  await fijar(g.page, 'smok');
  await Promise.all([hayCombate(h.page, 'online anfitrión'), hayCombate(g.page, 'online invitado')]);
  await h.ctx.close();
  await g.ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await bots(browser, '2v2', 'contra bots 2v2');
    await bots(browser, 'ffa', 'contra bots todos contra todos');
    await entrenamiento(browser);
    await online(browser);
  } catch (e) {
    fallos++;
    console.log('EXCEPCION', e);
  } finally {
    await browser.close();
  }
  console.log(`\nerrores de consola o de página: ${errores.length}`);
  for (const e of errores) console.log('   ' + e.slice(0, 300));
  ok(errores.length === 0, 'sin errores de consola');
  console.log(`\nmodos: ${fallos === 0 ? 'TODO OK' : 'HAY FALLOS (' + fallos + ')'}`);
  process.exit(fallos === 0 ? 0 : 1);
})();

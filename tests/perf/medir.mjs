#!/usr/bin/env node
// Medición de rendimiento de LOLA (criterios J2 y J3 del PRD, docs/prd-backend-supabase.md, sección 6).
//
// Uso:
//   node tests/perf/medir.mjs <URL> [--out archivo.json] [--reps 3] [--reps-carga 5]
//                                   [--segundos 20] [--solo carga|fluidez] [--etiqueta texto]
//
// La URL debe servirse por HTTP (no file://). Ver tests/perf/LEEME.md.

import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

async function cargarPlaywright() {
  try { return await import('playwright'); } catch (e) { /* sigue */ }
  const req = createRequire(import.meta.url);
  return req('playwright');
}
const { chromium, devices } = await cargarPlaywright();

// ------------------------------------------------------------ argumentos
const args = process.argv.slice(2);
const opt = (nombre, def) => { const i = args.indexOf('--' + nombre); return i >= 0 ? args[i + 1] : def; };
const URL_JUEGO = args.find(a => /^https?:\/\//.test(a));
if (!URL_JUEGO) {
  console.error('Falta la URL. Ejemplo: node tests/perf/medir.mjs http://127.0.0.1:8765/');
  process.exit(2);
}
const REPS = +opt('reps', 3);
const REPS_CARGA = +opt('reps-carga', 5);
const SEGUNDOS = +opt('segundos', 20);
const SOLO = opt('solo', null);
const ETIQUETA = opt('etiqueta', '');
const SALIDA = opt('out', `medicion-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);

// ------------------------------------------------------------ condiciones (fijas para comparar antes y después)
const RED_4G = { offline: false, latency: 40, downloadThroughput: Math.round(9e6 / 8), uploadThroughput: Math.round(3e6 / 8), connectionType: 'cellular4g' };
const CPU_TELEFONO = 4;
const TELEFONO = {
  viewport: { width: 915, height: 412 },   // Pixel 7 en horizontal
  deviceScaleFactor: devices['Pixel 7'].deviceScaleFactor,
  isMobile: true,
  hasTouch: true,
  userAgent: devices['Pixel 7'].userAgent,
};
const ESCRITORIO = { viewport: { width: 1280, height: 720 } };
const HEROE = 'beast';            // primer héroe del roster (Su'rulfar); se usa siempre el mismo
const PREFS = { 'lola-modo': '2v2', 'lola-mapa': 'claro', 'lola-draft': 'libre', 'lola-nombre': 'Perf', 'lola-idioma': 'es' };
const ES_PEERJS = (u) => /unpkg\.com\/peerjs/.test(u);

// ------------------------------------------------------------ utilidades
const pct = (ord, p) => { if (!ord.length) return null; const i = Math.min(ord.length - 1, Math.max(0, Math.ceil(p / 100 * ord.length) - 1)); return ord[i]; };
const r2 = (x) => x == null ? null : Math.round(x * 100) / 100;
function resumen(vals) {
  const v = vals.filter(x => typeof x === 'number' && isFinite(x));
  if (!v.length) return null;
  const media = v.reduce((a, b) => a + b, 0) / v.length;
  const de = v.length > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - media) ** 2, 0) / (v.length - 1)) : 0;
  return { media: r2(media), min: r2(Math.min(...v)), max: r2(Math.max(...v)), desviacion: r2(de), cv_pct: media ? r2(de / media * 100) : null, n: v.length, valores: v.map(r2) };
}
function agregar(reps, claves) {
  const ok = reps.filter(r => !r.error);
  const out = {};
  for (const k of claves) out[k] = resumen(ok.map(r => r[k]));
  return out;
}

// Fase de la partida: primero un gancho explícito (window.__LOLA_PERF.fase()), después el global S de V17.5.
const FASE_JS = () => {
  try { if (window.__LOLA_PERF && typeof window.__LOLA_PERF.fase === 'function') return window.__LOLA_PERF.fase(); } catch (e) {}
  try { if (typeof S !== 'undefined' && S.game) return S.game.phase; } catch (e) {}   // eslint-disable-line no-undef
  return null;
};

async function contexto(browser, perfil, extra = {}) {
  const ctx = await browser.newContext({ ...perfil, locale: 'es-ES', ...extra });
  await ctx.addInitScript((prefs) => { try { for (const [k, v] of Object.entries(prefs)) if (localStorage.getItem(k) == null) localStorage.setItem(k, v); } catch (e) {} }, PREFS);
  await ctx.addInitScript(`window.__perfFase = ${FASE_JS.toString()};`);
  return ctx;
}

// ------------------------------------------------------------ J3: carga
// Tiempo desde la navegación (performance.timeOrigin) hasta que el botón "Jugar con bots"
// está visible y habilitado, medido dentro de la página con un sondeo por rAF + setTimeout.
async function medirCarga(browser, bloquearPeer) {
  const ctx = await contexto(browser, TELEFONO);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', RED_4G);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_TELEFONO });
  const externas = [];
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  page.on('requestfinished', async r => { if (!r.url().startsWith(URL_JUEGO)) { let st = null; try { st = (await r.response())?.status(); } catch (e) {} externas.push({ url: r.url(), ok: true, status: st }); } });
  page.on('requestfailed', r => { if (!r.url().startsWith(URL_JUEGO)) externas.push({ url: r.url(), ok: false, error: r.failure()?.errorText }); });
  if (bloquearPeer) await page.route(u => ES_PEERJS(u.toString()), r => r.abort('blockedbyclient'));
  await page.addInitScript(() => {
    window.__perfCarga = null; window.__perfVisible = null;
    const listo = (b) => { if (!b || b.disabled) return false; const cs = getComputedStyle(b); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false; const r = b.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return false; let e = b; while (e) { if (e.classList && e.classList.contains('hidden')) return false; e = e.parentElement; } return true; };
    const buscar = () => document.querySelector('#puertas [data-p="bots"]') || [...document.querySelectorAll('button')].find(b => /Jugar con bots/.test(b.textContent));
    const sondeo = () => {
      if (window.__perfCarga) return;
      const b = buscar();
      const ok = listo(b);
      if (ok && window.__perfVisible == null) window.__perfVisible = performance.now();
      // Interactivo = visible, habilitado y con todos los scripts síncronos/módulo ejecutados
      // (DOMContentLoaded), que es cuando el juego ya conectó los manejadores de los botones.
      if (ok && document.readyState !== 'loading') { window.__perfCarga = performance.now(); return; }
      requestAnimationFrame(sondeo); setTimeout(sondeo, 16);
    };
    sondeo();
    document.addEventListener('readystatechange', sondeo);
  });
  const t0 = Date.now();
  let error = null;
  try {
    await page.goto(URL_JUEGO, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => window.__perfCarga != null, null, { timeout: 120000, polling: 50 });
  } catch (e) { error = String(e.message || e).split('\n')[0]; }
  const res = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0] || {};
    const fcp = performance.getEntriesByName('first-contentful-paint')[0];
    return {
      interactivo_ms: window.__perfCarga,
      boton_visible_ms: window.__perfVisible,
      dcl_ms: nav.domContentLoadedEventEnd || null,
      load_ms: nav.loadEventEnd || null,
      fcp_ms: fcp ? fcp.startTime : null,
      html_bytes: nav.encodedBodySize || nav.transferSize || null,
      peerjs_cargado: typeof window.Peer === 'function',
    };
  }).catch(e => ({ error_eval: String(e) }));
  await ctx.close();
  const peer = externas.filter(x => ES_PEERJS(x.url));
  return { ...Object.fromEntries(Object.entries(res).map(([k, v]) => [k, typeof v === 'number' ? r2(v) : v])), reloj_externo_ms: Date.now() - t0, peerjs_peticion: peer, externas, errores_pagina: errores, error };
}

// ------------------------------------------------------------ J2: fluidez en combate
async function iniciarPartida(page) {
  await page.goto(URL_JUEGO, { waitUntil: 'load', timeout: 120000 });
  await page.waitForSelector('#in-name', { timeout: 60000 });
  await page.fill('#in-name', 'Perf');
  await page.click('#puertas [data-p="bots"]');
  await page.click('#b-bots-ir');
  await page.waitForSelector('#dr-roster [data-h]', { timeout: 60000 });
  const sel = (await page.$(`#dr-roster [data-h="${HEROE}"]`)) ? `#dr-roster [data-h="${HEROE}"]` : '#dr-roster [data-h]';
  await page.click(sel);
  await page.waitForTimeout(300);
  const modal = await page.evaluate(() => { const m = document.getElementById('dr-modal'); return !!m && !m.classList.contains('hidden'); });
  await page.click(modal ? '#drm-lock' : '#dr-lock');
  // Esperar el combate. Si la fase no es inspeccionable, se usa un tiempo fijo y se deja constancia.
  const t0 = Date.now();
  const tieneFase = (await page.evaluate(() => window.__perfFase())) != null;
  if (tieneFase) {
    await page.waitForFunction(() => window.__perfFase() === 'combat', null, { timeout: 120000, polling: 100 });
    return { deteccion: 'fase', espera_combate_ms: Date.now() - t0 };
  }
  await page.waitForTimeout(15000);
  return { deteccion: 'tiempo fijo 15 s (fase no inspeccionable)', espera_combate_ms: Date.now() - t0 };
}

async function medirFluidez(browser, perfil, cpu) {
  const ctx = await contexto(browser, perfil);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  try {
    const ini = await iniciarPartida(page);
    await page.waitForTimeout(1000);   // calentamiento: 1 s de combate sin medir
    await cdp.send('Performance.enable');
    const met = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    const m0 = await met();
    const m = await page.evaluate(async ({ seg }) => {
      const fase = window.__perfFase;
      const ts = [];
      const fases = new Set();
      let largas = 0;
      let po = null;
      try { po = new PerformanceObserver(l => { largas += l.getEntries().length; }); po.observe({ type: 'longtask', buffered: false }); } catch (e) {}
      await new Promise(res => {
        const fin = performance.now() + seg * 1000;
        const f = (t) => { ts.push(t); const ph = fase(); if (ph) fases.add(ph); if (t < fin) requestAnimationFrame(f); else res(); };
        requestAnimationFrame(f);
      });
      if (po) po.disconnect();
      const dt = []; for (let i = 1; i < ts.length; i++) dt.push(ts[i] - ts[i - 1]);
      return { dt, dur: ts[ts.length - 1] - ts[0], fases: [...fases], largas };
    }, { seg: SEGUNDOS });
    const m1 = await met();
    const seg = m.dur / 1000;
    const porSeg = (k) => r2((m1[k] - m0[k]) * 1000 / seg);   // ms de hilo principal por segundo de combate
    const ord = [...m.dt].sort((a, b) => a - b);
    const media = m.dt.reduce((a, b) => a + b, 0) / m.dt.length;
    await ctx.close();
    return {
      ...ini,
      cuadros: m.dt.length,
      duracion_ms: r2(m.dur),
      fps_media: r2(m.dt.length / (m.dur / 1000)),
      frame_media_ms: r2(media),
      p50_ms: r2(pct(ord, 50)), p95_ms: r2(pct(ord, 95)), p99_ms: r2(pct(ord, 99)), max_ms: r2(ord[ord.length - 1]),
      cuadros_mayor_50ms: m.dt.filter(x => x > 50).length,
      tareas_largas: m.largas,
      // Ocupación del hilo principal (CDP Performance.getMetrics): más sensible que los FPS cuando estos topan en 60
      hilo_tareas_ms_por_s: porSeg('TaskDuration'),
      hilo_script_ms_por_s: porSeg('ScriptDuration'),
      hilo_layout_estilo_ms_por_s: r2(((m1.LayoutDuration - m0.LayoutDuration) + (m1.RecalcStyleDuration - m0.RecalcStyleDuration)) * 1000 / seg),
      heap_js_mb: r2(m1.JSHeapUsedSize / 2 ** 20),
      fases_vistas: m.fases,
      errores_pagina: errores,
    };
  } catch (e) {
    let shot = null;
    try { shot = path.resolve(`error-fluidez-${Date.now()}.png`); await page.screenshot({ path: shot }); } catch (_) {}
    await ctx.close();
    return { error: String(e.message || e).split('\n')[0], captura: shot, errores_pagina: errores };
  }
}

// ------------------------------------------------------------ entorno
async function entorno(browser) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto('about:blank');
  const gpu = await page.evaluate(() => {
    try { const c = document.createElement('canvas'); const g = c.getContext('webgl'); if (!g) return 'sin WebGL'; const ext = g.getExtension('WEBGL_debug_renderer_info'); return ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); } catch (e) { return 'desconocido'; }
  });
  await ctx.close();
  return {
    navegador: 'Chromium ' + browser.version() + ' (Playwright, sin interfaz)',
    renderizador_webgl: gpu,
    node: process.version,
    so: `${os.type()} ${os.release()} ${os.arch()}`,
    cpu: `${os.cpus().length} x ${os.cpus()[0]?.model || '?'}`,
    memoria_gb: r2(os.totalmem() / 2 ** 30),
  };
}

// ------------------------------------------------------------ principal
const browser = await chromium.launch();
const salida = {
  herramienta: 'tests/perf/medir.mjs',
  fecha: new Date().toISOString(),
  url: URL_JUEGO,
  etiqueta: ETIQUETA,
  entorno: await entorno(browser),
  condiciones: {
    telefono: { perfil: 'Pixel 7 en horizontal', viewport: TELEFONO.viewport, deviceScaleFactor: TELEFONO.deviceScaleFactor, isMobile: true, hasTouch: true },
    escritorio: { viewport: ESCRITORIO.viewport, isMobile: false, cpu: 'sin limitar' },
    red_4g_cdp: { latencia_ms: RED_4G.latency, bajada_mbps: 9, subida_mbps: 3, metodo: 'Network.emulateNetworkConditions', cache: 'deshabilitada, contexto nuevo en cada repetición' },
    cpu_telefono: `${CPU_TELEFONO}x (Emulation.setCPUThrottlingRate)`,
    carga: 'J3: interactivo_ms = ms desde el inicio de la navegación hasta que el botón "Jugar con bots" está visible y habilitado y ya pasó DOMContentLoaded (manejadores conectados). boton_visible_ms = solo visible y habilitado (el HTML se pinta antes de terminar de ejecutar los scripts). Teléfono + 4G + CPU 4x.',
    fluidez: `J2: partida 2v2 contra bots, mapa claro, draft libre, héroe ${HEROE}, jugador quieto. Se espera la fase 'combat', 1 s de calentamiento y luego ${SEGUNDOS} s de intervalos entre requestAnimationFrame. Teléfono: CPU ${CPU_TELEFONO}x sin limitar red.`,
    repeticiones: { carga: REPS_CARGA, fluidez: REPS },
  },
  resultados: {},
};

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
if (SOLO !== 'fluidez') {
  for (const [clave, bloquear] of [['carga_telefono_4g_cpu4x_peerjs_permitido', false], ['carga_telefono_4g_cpu4x_peerjs_bloqueado', true]]) {
    const reps = [];
    for (let i = 0; i < REPS_CARGA; i++) { const r = await medirCarga(browser, bloquear); reps.push(r); log(clave, i + 1, r.interactivo_ms, r.error || ''); }
    salida.resultados[clave] = { resumen: agregar(reps, ['interactivo_ms', 'boton_visible_ms', 'fcp_ms', 'dcl_ms', 'load_ms']), repeticiones: reps };
  }
}
if (SOLO !== 'carga') {
  for (const [clave, perfil, cpu] of [['fluidez_escritorio_1280x720', ESCRITORIO, 1], ['fluidez_telefono_cpu4x', TELEFONO, CPU_TELEFONO]]) {
    const reps = [];
    for (let i = 0; i < REPS; i++) { const r = await medirFluidez(browser, perfil, cpu); reps.push(r); log(clave, i + 1, r.fps_media, r.p95_ms, r.error || ''); }
    salida.resultados[clave] = { resumen: agregar(reps, ['fps_media', 'frame_media_ms', 'p50_ms', 'p95_ms', 'p99_ms', 'max_ms', 'cuadros_mayor_50ms', 'tareas_largas', 'hilo_tareas_ms_por_s', 'hilo_script_ms_por_s', 'hilo_layout_estilo_ms_por_s', 'heap_js_mb']), repeticiones: reps };
  }
}
await browser.close();
fs.writeFileSync(SALIDA, JSON.stringify(salida, null, 2));
log('escrito', path.resolve(SALIDA));

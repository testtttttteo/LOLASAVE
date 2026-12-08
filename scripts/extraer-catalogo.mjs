#!/usr/bin/env node
// Extrae el catálogo de héroes del juego y genera una MIGRACIÓN DE DATOS para public.heroes.
//
// Por qué una migración y no seed.sql: `supabase db reset` aplica seed.sql en local, pero
// `supabase db push` (producción) no lo aplica. El catálogo tiene que llegar a producción
// por el mismo camino que el esquema (PRD sección 0: "cada cambio de esquema es una migración").
//
// Cómo extrae: carga index.html en Chromium sin interfaz (Playwright), bloquea toda petición
// de red (por ejemplo PeerJS desde unpkg) y lee `Object.entries(HEROES)` ya evaluado. Así
// se respetan todos los bloques `Object.assign(HEROES, {...})` y se excluye HEROES_GUARDADOS,
// sin depender de expresiones regulares sobre el código fuente.
//
// Uso (desde la raíz del repo):
//   node scripts/extraer-catalogo.mjs              genera una migración nueva si el catálogo cambió
//   node scripts/extraer-catalogo.mjs --comprobar  no escribe; sale con código 1 si hay cambios (para CI)
//   node scripts/extraer-catalogo.mjs --imprimir   imprime el SQL por la salida estándar
//
// Pendiente P2 (fuente de verdad del catálogo). Decisión tomada aquí, a confirmar con el dueño:
//   - El CÓDIGO del juego manda sobre qué héroes existen y cómo se llaman: cada versión corre este
//     script y, si el catálogo cambió, se commitea la migración nueva junto con el cambio del juego.
//   - La BASE manda sobre `inicial`: el upsert solo fija `inicial` al insertar un héroe nuevo y
//     nunca lo pisa después, para que el administrador pueda cambiar los iniciales desde el panel
//     (historia 45) sin que la siguiente versión lo revierta.
//   - Un héroe que está en la base y ya no está en el código (por ejemplo, pasó a HEROES_GUARDADOS)
//     queda con `activo = false`. No se borra: puede haber jugadores que lo tengan.
//   - Un héroe que está en el código y no en la base (versión publicada antes de aplicar la
//     migración) el cliente lo trata como bloqueado, como propone el PRD.

import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const INDEX_HTML = join(RAIZ, 'index.html');
const CARPETA_MIGRACIONES = join(RAIZ, 'supabase', 'migrations');
const SUFIJO = '_catalogo_heroes.sql';

// Héroes iniciales de una cuenta nueva (PRD sección 11.3). Solo se aplican al INSERTAR un héroe;
// después el valor de la base es el que vale (ver P2 arriba).
const INICIALES = ['beast', 'lire', 'monh', 'maidas', 'nigromante', 'biteroi', 'trelgon'];

// Cantidad esperada según el PRD (sección 18). Si cambia, se avisa pero no se falla: agregar
// héroes es normal. Sí se falla si faltan iniciales o si hay claves o nombres raros.
const ESPERADOS = 51;

const args = new Set(process.argv.slice(2));
const COMPROBAR = args.has('--comprobar');
const IMPRIMIR = args.has('--imprimir');

// Los errores se lanzan (no process.exit) para que el `finally` cierre Chromium.
class ErrorCatalogo extends Error {}
function fallar(mensaje) {
  throw new ErrorCatalogo(mensaje);
}

async function leerCatalogo() {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch {
    fallar('no se encontró el paquete "playwright". Corre `npm install` (es devDependency fijada en package.json).');
  }
  const navegador = await chromium.launch({ headless: true });
  try {
    const pagina = await navegador.newPage();
    const erroresPagina = [];
    pagina.on('pageerror', (e) => erroresPagina.push(String(e)));
    // Solo se permiten archivos dentro del repo (y data:/blob:); cualquier petición de red
    // (unpkg, fuentes, etc.) o archivo fuera del repo se corta.
    const prefijoRepo = pathToFileURL(RAIZ + sep).href;
    await pagina.route('**/*', (ruta) => {
      const url = ruta.request().url();
      if (url.startsWith(prefijoRepo) || url.startsWith('data:') || url.startsWith('blob:')) return ruta.continue();
      return ruta.abort();
    });
    await pagina.goto(pathToFileURL(INDEX_HTML).href, { waitUntil: 'domcontentloaded' });
    // HEROES es un `const` de nivel superior de un script clásico: no cuelga de window, pero
    // es visible desde una expresión evaluada en el ámbito global.
    try {
      await pagina.waitForFunction('typeof HEROES === "object" && HEROES !== null', null, { timeout: 30000 });
    } catch {
      fallar(`HEROES no quedó definido en la página. Errores: ${erroresPagina.join(' | ') || 'ninguno'}`);
    }
    return await pagina.evaluate(`(() => ({
      activos: Object.entries(HEROES).map(([id, h]) => ({ id, nombre: h && h.nombre })),
      guardados: typeof HEROES_GUARDADOS === 'object' && HEROES_GUARDADOS ? Object.keys(HEROES_GUARDADOS) : [],
    }))()`);
  } finally {
    await navegador.close();
  }
}

function validar({ activos, guardados }) {
  const ids = new Set();
  for (const { id, nombre } of activos) {
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(id)) fallar(`clave de héroe inesperada: ${JSON.stringify(id)}`);
    if (typeof nombre !== 'string' || !nombre.trim() || nombre.length > 60) {
      fallar(`nombre inválido para ${id}: ${JSON.stringify(nombre)}`);
    }
    if (ids.has(id)) fallar(`clave repetida: ${id}`);
    ids.add(id);
  }
  for (const id of guardados) {
    if (ids.has(id)) fallar(`${id} está a la vez en HEROES y en HEROES_GUARDADOS`);
  }
  for (const id of INICIALES) {
    if (!ids.has(id)) fallar(`el héroe inicial ${id} no está en HEROES`);
  }
  if (activos.length !== ESPERADOS) {
    console.warn(`extraer-catalogo: aviso: hay ${activos.length} héroes activos (el PRD dice ${ESPERADOS}).`);
  }
}

const sqlTexto = (s) => `'${String(s).replace(/'/g, "''")}'`;

function generarSql(activos) {
  // Las filas siguen el orden del juego. La huella se calcula sobre la lista ordenada por id,
  // así reordenar héroes en index.html no genera una migración nueva.
  const filas = activos.map(({ id, nombre }) => `  (${sqlTexto(id)}, ${sqlTexto(nombre)}, ${INICIALES.includes(id)}, true)`);
  const cuerpo = filas.join(',\n');
  const ordenados = activos.map(({ id, nombre }) => [id, nombre]).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const huella = createHash('sha256').update(JSON.stringify(ordenados)).digest('hex').slice(0, 16);
  const sql = `-- Catálogo de héroes generado por scripts/extraer-catalogo.mjs a partir de index.html.
-- NO EDITAR A MANO: si cambian los héroes del juego, se vuelve a correr el script y se commitea
-- la migración nueva. Las migraciones ya aplicadas no se modifican.
-- huella-catalogo: ${huella}
-- héroes activos: ${activos.length}
--
-- Reglas (pendiente P2, decisión explicada en el script):
--   * Héroe nuevo: se inserta con el valor de \`inicial\` del script y activo = true.
--   * Héroe existente: se actualiza el nombre y se marca activo; \`inicial\` NO se toca
--     (lo administra el dueño desde el panel).
--   * Héroe de la base que ya no está en el juego: activo = false (no se borra).

insert into public.heroes (id, nombre, inicial, activo) values
${cuerpo}
on conflict (id) do update
  set nombre = excluded.nombre,
      activo = true;

update public.heroes
   set activo = false
 where activo
   and id not in (
${activos.map(({ id }) => `     ${sqlTexto(id)}`).join(',\n')}
   );
`;
  return { sql, huella };
}

function ultimaMigracionCatalogo() {
  if (!existsSync(CARPETA_MIGRACIONES)) return null;
  const archivos = readdirSync(CARPETA_MIGRACIONES).filter((f) => f.endsWith('.sql')).sort();
  const catalogos = archivos.filter((f) => f.endsWith(SUFIJO));
  const ultima = catalogos.at(-1);
  const huella = ultima
    ? (readFileSync(join(CARPETA_MIGRACIONES, ultima), 'utf8').match(/^-- huella-catalogo: (\w+)$/m) || [])[1]
    : null;
  return { ultima, huella, ultimaCualquiera: archivos.at(-1) };
}

function marcaDeTiempo(despuesDe) {
  // Formato de la CLI de Supabase: AAAAMMDDHHMMSS en UTC. Siempre posterior a la última migración.
  const ahora = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const previa = despuesDe ? despuesDe.slice(0, 14) : '0';
  return ahora > previa ? ahora : String(BigInt(previa) + 1n);
}

let catalogo;
try {
  catalogo = await leerCatalogo();
  validar(catalogo);
} catch (e) {
  console.error(`extraer-catalogo: ${e instanceof ErrorCatalogo ? e.message : e.stack || e}`);
  process.exit(2);
}
const { sql, huella } = generarSql(catalogo.activos);

if (IMPRIMIR) {
  process.stdout.write(sql);
  process.exit(0);
}

const previa = ultimaMigracionCatalogo();
if (previa && previa.huella === huella) {
  console.log(`extraer-catalogo: sin cambios (${catalogo.activos.length} héroes, huella ${huella}, ${previa.ultima}).`);
  process.exit(0);
}
if (COMPROBAR) {
  console.error(`extraer-catalogo: el catálogo del juego cambió (huella ${huella}); corre el script y commitea la migración.`);
  process.exit(1);
}
const archivo = join(CARPETA_MIGRACIONES, `${marcaDeTiempo(previa && previa.ultimaCualquiera)}${SUFIJO}`);
writeFileSync(archivo, sql);
console.log(`extraer-catalogo: escrito ${archivo} (${catalogo.activos.length} héroes, huella ${huella}).`);

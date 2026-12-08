// Cliente de Supabase para LOLA (PRD 11.1 y 11.2).
// La URL y la clave publicable vienen de variables de entorno de Vite (.env.local en
// desarrollo). Son públicas por diseño: la seguridad la dan RLS y las funciones RPC.
// Si faltan, `configurado` queda en false y el resto del módulo responde con el
// código `sin_config` en lugar de romper la página.
import { createClient } from '@supabase/supabase-js';

const URL_SUPABASE = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const CLAVE = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();

// Tiempo máximo de cada petición. Un proyecto pausado o una red caída no deben
// dejar la pantalla esperando para siempre: al vencer, la petición se aborta y
// el error se traduce como `servidor_no_disponible`.
const LIMITE_MS = 12000;

function fetchConLimite(recurso, opciones = {}) {
  const ctrl = new AbortController();
  const reloj = setTimeout(() => ctrl.abort(), LIMITE_MS);
  const externa = opciones.signal;
  if (externa) {
    if (externa.aborted) ctrl.abort();
    else externa.addEventListener('abort', () => ctrl.abort(), { once: true });
  }
  return fetch(recurso, { ...opciones, signal: ctrl.signal }).finally(() => clearTimeout(reloj));
}

function crear() {
  if (!URL_SUPABASE || !CLAVE) return null;
  try {
    // Opciones por defecto de auth: la sesión se guarda en localStorage y se
    // renueva sola. El renovador se pausa durante las partidas (ver cuenta.js).
    return createClient(URL_SUPABASE, CLAVE, { global: { fetch: fetchConLimite } });
  } catch (e) {
    // URL mal escrita, por ejemplo: mismo trato que si faltara.
    return null;
  }
}

export const supabase = crear();
export const configurado = supabase !== null;

// Comprueba si el servidor responde, con un límite de tiempo propio (más corto
// que el de las peticiones normales). Sirve para detectar un proyecto pausado
// o inalcanzable antes de mostrar el formulario de login.
export async function servidorDisponible(limiteMs = 6000) {
  if (!configurado) return false;
  const ctrl = new AbortController();
  const reloj = setTimeout(() => ctrl.abort(), limiteMs);
  try {
    const r = await fetch(URL_SUPABASE + '/auth/v1/health', { headers: { apikey: CLAVE }, signal: ctrl.signal, cache: 'no-store' });
    return r.ok;
  } catch (e) {
    return false;
  } finally {
    clearTimeout(reloj);
  }
}

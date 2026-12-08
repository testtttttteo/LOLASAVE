#!/usr/bin/env bash
# Supabase local para LOLA (entorno de desarrollo, PRD sección 11.2).
#
# Uso:
#   scripts/supabase-local.sh start    levanta la pila mínima en Docker
#   scripts/supabase-local.sh stop     la detiene (conserva los datos)
#   scripts/supabase-local.sh reset    reaplica todas las migraciones desde cero
#   scripts/supabase-local.sh status   muestra URL y claves locales
#   scripts/supabase-local.sh <otro>   pasa cualquier otro comando a la CLI
#
# Las claves locales (sb_publishable_... y sb_secret_...) son de demostración y
# las imprime `status`. No se copian al repo.

set -euo pipefail

# Ruta absoluta de este script, resuelta antes de cualquier `cd`, para que funcione
# desde cualquier carpeta (por ejemplo `../LOLASAVE/scripts/supabase-local.sh start`).
SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
RAIZ="$(cd "$(dirname "$SCRIPT")/.." && pwd)"

# Versión fijada de la CLI: todos usan la misma y no depende de package.json.
SUPABASE_CLI_VERSION="2.122.1"

# Registro de imágenes: es un ARREGLO para el entorno sandbox donde se armó esto,
# en el que el registro por defecto de la CLI (public.ecr.aws) responde
# "Data limit exceeded". Docker Hub publica las mismas imágenes. En otra máquina
# se puede volver al de fábrica o usar otro definiendo la variable antes, por ejemplo:
#   SUPABASE_INTERNAL_IMAGE_REGISTRY=public.ecr.aws scripts/supabase-local.sh start
# Si ya viene definida desde afuera, se respeta.
export SUPABASE_INTERNAL_IMAGE_REGISTRY="${SUPABASE_INTERNAL_IMAGE_REGISTRY:-docker.io}"

# Servicios que LOLA no usa por ahora y que se excluyen para arrancar más rápido
# y con menos memoria. El login solo necesita Postgres, Auth (gotrue), la API REST
# (PostgREST) y el gateway (Kong).
#   studio, postgres-meta: panel web (no hace falta; se usa psql o la API)
#   storage-api, imgproxy: archivos e imágenes (el juego no sube archivos)
#   realtime: las partidas van por PeerJS, no por Supabase (PRD decisión D1)
#   edge-runtime: no hay Edge Functions
#   logflare, vector: analítica y recolección de logs
#   supavisor: pooler de conexiones, innecesario en local
#   mailpit: bandeja de correo de prueba (sin confirmación de correo, D5)
# Si en el futuro hace falta alguno (por ejemplo studio), se quita de esta lista.
EXCLUIDOS="studio,storage-api,imgproxy,realtime,edge-runtime,logflare,vector,supavisor,postgres-meta,mailpit"

# Siempre se ejecuta desde la raíz del repo, donde está la carpeta supabase/.
cd "$RAIZ"

supabase() {
  npx -y "supabase@${SUPABASE_CLI_VERSION}" "$@"
}

comando="${1:-}"
if [ -z "$comando" ]; then
  sed -n '2,12p' "$SCRIPT"
  exit 1
fi
shift

case "$comando" in
  start)
    supabase start -x "$EXCLUIDOS" "$@"
    ;;
  stop)
    supabase stop "$@"
    ;;
  reset)
    # Borra la base local y aplica supabase/migrations/ en orden (y seed.sql).
    supabase db reset "$@"
    ;;
  status)
    supabase status "$@"
    ;;
  *)
    supabase "$comando" "$@"
    ;;
esac

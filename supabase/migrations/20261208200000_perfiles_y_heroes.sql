-- =====================================================================
--  LOLA: cuentas, perfiles y héroes (PRD secciones 11.3, 11.4, 11.5 y 11.9; tarea T3)
--
--  Contiene solo lo que necesita el login. Skins, códigos, partidas y estadísticas
--  llegan en migraciones posteriores y se apoyan en estas tablas sin cambiarlas.
--
--  Reglas de seguridad:
--    * RLS activado en todas las tablas.
--    * El cliente solo LEE (catálogo y sus propias filas). Ninguna tabla tiene
--      políticas de insert, update ni delete para anon ni authenticated.
--    * Toda escritura pasa por funciones SECURITY DEFINER con search_path = ''
--      y nombres totalmente calificados.
--    * Las funciones no se pueden ejecutar salvo permiso explícito.
--
--  Errores que el cliente debe reconocer (campo `message` de la respuesta).
--  Todos usan SQLSTATE P0001. El campo `details` trae un texto en español para
--  depurar; la interfaz traduce a partir de `message`, no de `details`.
--
--    nombre_invalido   El nombre no cumple ^[A-Za-z0-9]{3,14}$ (o no se envió).
--    nombre_tomado     Otro jugador ya usa ese nombre (sin distinguir mayúsculas).
--    sin_sesion        cambiar_nombre se llamó sin sesión iniciada.
--    perfil_inexistente  cambiar_nombre: la cuenta no tiene perfil (no debería pasar).
--
--  Dónde aparecen:
--    * Registro (POST /auth/v1/signup): el trigger aborta la transacción y Auth
--      responde HTTP 500 con {"code":"P0001","message":"nombre_tomado",...}.
--      Verificado con GoTrue v2.197.0 (CLI 2.122.1). No queda usuario creado.
--    * cambiar_nombre (POST /rest/v1/rpc/cambiar_nombre): PostgREST responde
--      HTTP 400 con {"code":"P0001","message":"nombre_tomado",...}.
-- =====================================================================


-- ---------------------------------------------------------------------
--  Esquema interno: funciones auxiliares que no expone la API.
--  PostgREST solo publica `public` (y graphql_public), y los roles del
--  juego no tienen USAGE sobre este esquema.
-- ---------------------------------------------------------------------
create schema if not exists interno;
revoke all on schema interno from public, anon, authenticated;

-- Por defecto Supabase da EXECUTE a anon y authenticated sobre toda función nueva
-- en `public` (y Postgres se lo da a PUBLIC en cualquier esquema). Se quita ese
-- permiso por defecto para las funciones que crea el rol postgres (el que aplica
-- las migraciones): cada función expuesta al juego se habilita a mano con GRANT,
-- así una función nueva nunca queda abierta por olvido.
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;

-- Lo mismo para tablas y secuencias nuevas en `public`: Supabase concede todo a
-- anon y authenticated por defecto. Cada tabla nueva concede a mano solo lo que
-- el juego necesita (normalmente SELECT) y siempre con RLS activado.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;


-- ---------------------------------------------------------------------
--  Catálogo de héroes (lo define el juego; los jugadores lo leen)
--  Los datos se cargan en la migración *_catalogo_heroes.sql, generada por
--  scripts/extraer-catalogo.mjs.
-- ---------------------------------------------------------------------
create table public.heroes (
  id      text primary key,                 -- clave del juego, por ejemplo 'beast'
  nombre  text not null,                    -- nombre visible, por ejemplo 'Su''rulfar'
  inicial boolean not null default false,   -- se entrega al crear una cuenta
  activo  boolean not null default true,    -- false: ya no está en el juego
  constraint heroes_id_formato check (id ~ '^[a-z][a-z0-9_]{0,39}$')
);

comment on table public.heroes is 'Catálogo de héroes. Generado desde index.html por scripts/extraer-catalogo.mjs. "inicial" se administra desde el panel.';
comment on column public.heroes.inicial is 'Si es true (y activo), cada cuenta NUEVA lo recibe al registrarse. Cambiarlo no afecta cuentas existentes.';


-- ---------------------------------------------------------------------
--  Perfiles (uno por cuenta de Auth)
-- ---------------------------------------------------------------------
create table public.perfiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  nombre         text not null,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint perfiles_nombre_formato check (nombre ~ '^[A-Za-z0-9]{3,14}$')
);

-- Único sin distinguir mayúsculas: 'Seba' y 'SEBA' no pueden coexistir.
-- Se usa la intercalación "C" para que lower() no dependa del locale de la base
-- (el formato ya limita el nombre a ASCII). Toda comparación de nombres usa la
-- misma expresión: pg_catalog.lower(x collate "C").
create unique index perfiles_nombre_unico on public.perfiles (lower(nombre collate "C"));

comment on table public.perfiles is 'Perfil público de cada cuenta. Nunca guarda el email. Se crea con el trigger de alta. perfiles.nombre es la única fuente de verdad del nombre.';

-- IMPORTANTE: perfiles.nombre es la ÚNICA fuente de verdad del nombre del jugador.
-- raw_user_meta_data->>'nombre' solo se usa una vez, en el alta. Después el propio
-- jugador puede cambiar sus metadatos (PUT /auth/v1/user) y quedan desincronizados
-- de perfiles.nombre. Nunca se lee el nombre de user_metadata ni del JWT, ni en el
-- cliente ni en funciones del servidor.


-- ---------------------------------------------------------------------
--  Héroes que tiene cada jugador
-- ---------------------------------------------------------------------
create table public.jugador_heroes (
  usuario_id  uuid not null references public.perfiles (id) on delete cascade,
  heroe_id    text not null references public.heroes (id) on update cascade on delete restrict,
  origen      text not null,
  obtenido_en timestamptz not null default now(),
  primary key (usuario_id, heroe_id),
  -- Futuro: si llega la tienda, se agrega 'tienda' con una migración que reemplace este check.
  constraint jugador_heroes_origen check (origen in ('inicial', 'codigo'))
);

create index jugador_heroes_heroe_idx on public.jugador_heroes (heroe_id);

comment on table public.jugador_heroes is 'Héroes desbloqueados por jugador. Solo se escribe desde funciones del servidor.';


-- ---------------------------------------------------------------------
--  Permisos de tabla (defensa en profundidad además de RLS)
--  Supabase concede todo a anon y authenticated por defecto; aquí se deja
--  solo SELECT donde corresponde. service_role (administración) no cambia.
-- ---------------------------------------------------------------------
revoke all on table public.heroes, public.perfiles, public.jugador_heroes from public, anon, authenticated;

grant select on table public.heroes to anon, authenticated;
grant select on table public.perfiles to authenticated;
grant select on table public.jugador_heroes to authenticated;


-- ---------------------------------------------------------------------
--  RLS: solo lectura; ninguna política de escritura para el cliente
-- ---------------------------------------------------------------------
alter table public.heroes enable row level security;
alter table public.perfiles enable row level security;
alter table public.jugador_heroes enable row level security;

create policy "heroes: lectura publica"
  on public.heroes for select
  to anon, authenticated
  using (true);

create policy "perfiles: cada jugador lee el suyo"
  on public.perfiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "jugador_heroes: cada jugador lee los suyos"
  on public.jugador_heroes for select
  to authenticated
  using ((select auth.uid()) = usuario_id);


-- ---------------------------------------------------------------------
--  Auxiliares internas
-- ---------------------------------------------------------------------

-- true si el nombre cumple el formato. Igual que el check de la tabla.
create function interno.nombre_formato_valido(p_nombre text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_nombre is not null and p_nombre operator(pg_catalog.~) '^[A-Za-z0-9]{3,14}$';
$$;

-- true si otro perfil (distinto de p_excluir) ya usa el nombre, sin distinguir mayúsculas.
-- No es SECURITY DEFINER: solo la llaman funciones que ya lo son (el trigger de alta,
-- nombre_disponible y cambiar_nombre), así que corre como su dueño y ve todas las filas.
create function interno.nombre_en_uso(p_nombre text, p_excluir uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
      from public.perfiles p
     where pg_catalog.lower(p.nombre collate "C") = pg_catalog.lower(p_nombre collate "C")
       and p.id is distinct from p_excluir
  );
$$;

revoke all on function interno.nombre_formato_valido(text) from public, anon, authenticated;
revoke all on function interno.nombre_en_uso(text, uuid) from public, anon, authenticated;


-- ---------------------------------------------------------------------
--  Alta de cuenta: trigger sobre auth.users
--  Lee el nombre de raw_user_meta_data->>'nombre' (el cliente lo envía en
--  options.data.nombre de supabase.auth.signUp), crea el perfil y entrega
--  los héroes iniciales. Todo ocurre en la transacción del INSERT de Auth:
--  si algo falla, no queda ni usuario ni perfil.
-- ---------------------------------------------------------------------
create function interno.crear_perfil_al_registrarse()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Única lectura del nombre desde los metadatos: después vale solo perfiles.nombre.
  v_nombre text := new.raw_user_meta_data ->> 'nombre';
begin
  if not interno.nombre_formato_valido(v_nombre) then
    raise exception using
      errcode = 'P0001',
      message = 'nombre_invalido',
      detail  = 'El nombre debe tener de 3 a 14 caracteres, solo letras A-Z (sin tildes ni ñ) y números.';
  end if;

  if interno.nombre_en_uso(v_nombre, null) then
    raise exception using
      errcode = 'P0001',
      message = 'nombre_tomado',
      detail  = 'Ese nombre ya está en uso.';
  end if;

  begin
    insert into public.perfiles (id, nombre) values (new.id, v_nombre);
  exception when unique_violation then
    -- Dos registros simultáneos con el mismo nombre: el índice único decide.
    raise exception using
      errcode = 'P0001',
      message = 'nombre_tomado',
      detail  = 'Ese nombre ya está en uso.';
  end;

  insert into public.jugador_heroes (usuario_id, heroe_id, origen)
  select new.id, h.id, 'inicial'
    from public.heroes h
   where h.inicial
     and h.activo;

  return new;
end;
$$;

revoke all on function interno.crear_perfil_al_registrarse() from public, anon, authenticated;

create trigger lola_crear_perfil
  after insert on auth.users
  for each row
  execute function interno.crear_perfil_al_registrarse();


-- ---------------------------------------------------------------------
--  RPC: nombre_disponible(nombre) -> boolean
--  Se usa ANTES del registro, por eso la puede llamar anon.
--  Devuelve false si el formato no es válido o si el nombre está en uso.
--  Con sesión iniciada, el nombre propio cuenta como disponible (útil en el perfil).
-- ---------------------------------------------------------------------
create function public.nombre_disponible(nombre text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not interno.nombre_formato_valido(nombre) then
    return false;
  end if;
  return not interno.nombre_en_uso(nombre, auth.uid());
end;
$$;

revoke all on function public.nombre_disponible(text) from public, anon, authenticated;
grant execute on function public.nombre_disponible(text) to anon, authenticated;

comment on function public.nombre_disponible(text) is 'true si el nombre tiene formato válido y nadie más lo usa (sin distinguir mayúsculas).';


-- ---------------------------------------------------------------------
--  RPC: cambiar_nombre(nombre) -> text (el nombre nuevo)
--  Solo con sesión. Mismas reglas que el alta. Permite cambiar solo
--  mayúsculas y minúsculas del nombre propio (por ejemplo 'seba' -> 'Seba').
-- ---------------------------------------------------------------------
create function public.cambiar_nombre(nombre text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_filas integer;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'sin_sesion',
      detail = 'Hay que iniciar sesión para cambiar el nombre.';
  end if;

  if not interno.nombre_formato_valido(nombre) then
    raise exception using errcode = 'P0001', message = 'nombre_invalido',
      detail = 'El nombre debe tener de 3 a 14 caracteres, solo letras A-Z (sin tildes ni ñ) y números.';
  end if;

  if interno.nombre_en_uso(nombre, v_uid) then
    raise exception using errcode = 'P0001', message = 'nombre_tomado',
      detail = 'Ese nombre ya está en uso.';
  end if;

  begin
    update public.perfiles p
       set nombre = cambiar_nombre.nombre,
           actualizado_en = pg_catalog.now()
     where p.id = v_uid;
    get diagnostics v_filas = row_count;
  exception when unique_violation then
    raise exception using errcode = 'P0001', message = 'nombre_tomado',
      detail = 'Ese nombre ya está en uso.';
  end;

  if v_filas = 0 then
    raise exception using errcode = 'P0001', message = 'perfil_inexistente',
      detail = 'La cuenta no tiene perfil.';
  end if;

  return nombre;
end;
$$;

revoke all on function public.cambiar_nombre(text) from public, anon, authenticated;
grant execute on function public.cambiar_nombre(text) to authenticated;

comment on function public.cambiar_nombre(text) is 'Cambia el nombre del jugador con sesión. Errores: sin_sesion, nombre_invalido, nombre_tomado, perfil_inexistente.';

-- =====================================================================
--  LOLA: skins y códigos en la cuenta, preferencias, eventos y roles
--  (spec docs/spec-skins-preferencias-eventos.md, sección 4)
--
--  No edita las migraciones anteriores: agrega columnas a perfiles, tablas nuevas
--  y reemplaza con `create or replace` dos funciones (alta de cuenta y
--  cambiar_nombre) para que registren eventos.
--
--  Mismas reglas de seguridad que la primera migración:
--    * RLS en todas las tablas; el cliente solo LEE lo suyo (o el catálogo).
--    * Toda escritura pasa por funciones SECURITY DEFINER con search_path = ''.
--    * Cada función expuesta se habilita a mano con GRANT EXECUTE.
--    * El rol (admin/player) se lee SOLO de perfiles.rol, nunca de user_metadata
--      ni del JWT: el jugador puede cambiar sus metadatos.
--
--  Errores nuevos (campo `message`, SQLSTATE P0001; `detail` trae texto en español):
--    sin_sesion            Cualquier RPC de esta migración sin sesión iniciada.
--    perfil_inexistente    mi_cuenta / cambiar_rol: la cuenta no tiene perfil.
--    skin_inexistente      equipar_skin: la skin no existe en el catálogo.
--    skin_bloqueada        equipar_skin: la skin no es gratis y el jugador no la tiene.
--    preferencia_invalida  guardar_preferencias: idioma fuera de 'es' / 'en'.
--    rol_invalido          cambiar_rol: rol fuera de 'player' / 'admin'.
--
--  canjear_codigo NO lanza excepción en los fallos esperados: en PL/pgSQL un
--  `raise exception` deshace todo lo escrito en la función, incluido el evento
--  codigo_fallido. Devuelve {ok:false, error} y solo `sin_sesion` es excepción.
--
--  Hechos a tener en cuenta sobre eventos:
--    * Cada alta registra además un inicio_sesion unos 20 ms después de
--      cuenta_creada (Auth fija last_sign_in_at al crear la cuenta).
--    * eventos conserva el nombre (cuenta_creada, nombre_cambiado) aunque se borre
--      la cuenta: es a propósito (trazabilidad, sin FK). Tenerlo presente ante
--      una solicitud de borrado de datos personales.
--    * En codigo_fallido solo se guarda el texto escrito si tiene formato de
--      código; si no, codigo es null y se guarda su largo, para no almacenar
--      datos personales escritos por error (un email, una contraseña).
-- =====================================================================


-- ---------------------------------------------------------------------
--  perfiles: columnas nuevas
-- ---------------------------------------------------------------------
alter table public.perfiles
  add column rol            text        not null default 'player',
  add column ultimo_ingreso timestamptz,
  add column idioma         text,
  add column sonido         boolean;

alter table public.perfiles
  add constraint perfiles_rol_valido    check (rol in ('player', 'admin')),
  add constraint perfiles_idioma_valido check (idioma in ('es', 'en'));

comment on column public.perfiles.rol is 'player (por defecto) o admin. Hoy tienen los mismos permisos. Solo cambia con cambiar_rol (administración). Nunca se lee de user_metadata ni del JWT.';
comment on column public.perfiles.ultimo_ingreso is 'Última vez que Auth registró un inicio de sesión (trigger sobre auth.users.last_sign_in_at).';
comment on column public.perfiles.idioma is 'es o en. null = el jugador nunca guardó preferencias.';
comment on column public.perfiles.sonido is 'true/false. null = el jugador nunca guardó preferencias.';

-- Backfill: el último ingreso de las cuentas existentes sale de Auth.
update public.perfiles p
   set ultimo_ingreso = u.last_sign_in_at
  from auth.users u
 where u.id = p.id;


-- ---------------------------------------------------------------------
--  Skins (catálogo público, como heroes)
-- ---------------------------------------------------------------------
create table public.skins (
  heroe_id text    not null references public.heroes (id) on update cascade on delete cascade,
  id       text    not null,
  nombre   text    not null,
  gratis   boolean not null default false,
  primary key (heroe_id, id),
  constraint skins_id_formato check (id ~ '^[a-z][a-z0-9_]{0,39}$')
);

comment on table public.skins is 'Catálogo de skins por héroe. "base" es la skin por defecto (gratis). gratis=false: hay que desbloquearla con un código.';

insert into public.skins (heroe_id, id, nombre, gratis) values
  ('ton',  'base',  'Base',  true),
  ('ton',  'simio', 'Simio', false),
  ('smok', 'base',  'Base',  true),
  ('smok', 'marea', 'Marea', false);

-- Skins que tiene cada jugador (solo se escribe desde canjear_codigo).
create table public.jugador_skins (
  usuario_id  uuid        not null references public.perfiles (id) on delete cascade,
  heroe_id    text        not null,
  skin_id     text        not null,
  origen      text        not null,
  obtenido_en timestamptz not null default now(),
  primary key (usuario_id, heroe_id, skin_id),
  foreign key (heroe_id, skin_id) references public.skins (heroe_id, id) on update cascade on delete restrict,
  constraint jugador_skins_origen check (origen in ('codigo'))
);

create index jugador_skins_skin_idx on public.jugador_skins (heroe_id, skin_id);

-- Skin equipada por héroe. Equipar 'base' = borrar la fila.
create table public.skins_equipadas (
  usuario_id uuid not null references public.perfiles (id) on delete cascade,
  heroe_id   text not null,
  skin_id    text not null,
  primary key (usuario_id, heroe_id),
  foreign key (heroe_id, skin_id) references public.skins (heroe_id, id) on update cascade on delete cascade
);

comment on table public.jugador_skins is 'Skins desbloqueadas por jugador. Solo se escribe desde funciones del servidor.';
comment on table public.skins_equipadas is 'Skin elegida por jugador y héroe. Sin fila = base. Solo se escribe desde equipar_skin.';


-- ---------------------------------------------------------------------
--  Códigos (los jugadores no pueden leer nada de esto)
-- ---------------------------------------------------------------------
create table public.codigos (
  codigo    text        primary key,
  usos_max  integer,                           -- null = sin límite de usos
  usos      integer     not null default 0,
  vence_en  timestamptz,                       -- null = no vence
  activo    boolean     not null default true,
  nota      text,
  creado_en timestamptz not null default now(),
  constraint codigos_formato check (codigo ~ '^[A-Z0-9]{3,32}$'),
  constraint codigos_usos_max_valido check (usos_max is null or usos_max >= 0),
  constraint codigos_usos_valido check (usos >= 0)
);

create table public.codigo_premios (
  id       integer generated always as identity primary key,
  codigo   text not null references public.codigos (codigo) on update cascade on delete cascade,
  tipo     text not null,
  heroe_id text not null references public.heroes (id) on update cascade on delete restrict,
  skin_id  text,
  foreign key (heroe_id, skin_id) references public.skins (heroe_id, id) on update cascade on delete restrict,
  constraint codigo_premios_tipo check (tipo in ('heroe', 'skin')),
  -- Un premio de héroe no lleva skin; uno de skin sí.
  constraint codigo_premios_coherencia check (
    (tipo = 'heroe' and skin_id is null) or (tipo = 'skin' and skin_id is not null)
  )
);

create index codigo_premios_codigo_idx on public.codigo_premios (codigo);

create table public.canjes (
  codigo      text        not null references public.codigos (codigo) on update cascade on delete cascade,
  usuario_id  uuid        not null references public.perfiles (id) on delete cascade,
  canjeado_en timestamptz not null default now(),
  primary key (codigo, usuario_id)
);

create index canjes_usuario_idx on public.canjes (usuario_id);

comment on table public.codigos is 'Códigos de canje. Sin acceso desde el juego: solo editor SQL o service_role.';
comment on table public.codigo_premios is 'Qué entrega cada código (héroe o skin). Sin acceso desde el juego.';
comment on table public.canjes is 'Quién canjeó qué código (uno por jugador y código). Sin acceso desde el juego.';

insert into public.codigos (codigo, usos_max, nota) values
  ('M0NKE', null, 'Skin Simio de Ton'),
  ('MAREA', null, 'Skin Marea de Smok');

insert into public.codigo_premios (codigo, tipo, heroe_id, skin_id) values
  ('M0NKE', 'skin', 'ton',  'simio'),
  ('MAREA', 'skin', 'smok', 'marea');


-- ---------------------------------------------------------------------
--  Eventos (trazabilidad). Sin FK a perfiles: sobreviven al borrado de la cuenta.
--  Solo se leen desde el editor SQL o con service_role. Nunca guardar email
--  ni contraseñas en `datos`.
-- ---------------------------------------------------------------------
create table public.eventos (
  id         bigint      generated always as identity primary key,
  usuario_id uuid,
  tipo       text        not null,
  datos      jsonb       not null default '{}'::jsonb,
  creado_en  timestamptz not null default now(),
  constraint eventos_tipo_valido check (tipo in (
    'cuenta_creada', 'inicio_sesion', 'nombre_cambiado',
    'codigo_canjeado', 'codigo_fallido', 'rol_cambiado'
  ))
);

create index eventos_usuario_idx on public.eventos (usuario_id, creado_en desc);
create index eventos_tipo_idx    on public.eventos (tipo, creado_en desc);

comment on table public.eventos is 'Registro de lo básico que pasa con las cuentas. usuario_id sin FK a propósito. Sin acceso desde el juego.';

-- Backfill: un cuenta_creada retroactivo por cada perfil existente.
insert into public.eventos (usuario_id, tipo, datos, creado_en)
select p.id, 'cuenta_creada',
       pg_catalog.jsonb_build_object('nombre', p.nombre, 'retroactivo', true),
       p.creado_en
  from public.perfiles p;


-- ---------------------------------------------------------------------
--  Permisos de tabla y RLS
-- ---------------------------------------------------------------------
revoke all on table public.skins, public.jugador_skins, public.skins_equipadas,
                    public.codigos, public.codigo_premios, public.canjes, public.eventos
  from public, anon, authenticated;
revoke all on sequence public.codigo_premios_id_seq, public.eventos_id_seq
  from public, anon, authenticated;

grant select on table public.skins to anon, authenticated;
grant select on table public.jugador_skins to authenticated;
grant select on table public.skins_equipadas to authenticated;

alter table public.skins enable row level security;
alter table public.jugador_skins enable row level security;
alter table public.skins_equipadas enable row level security;
alter table public.codigos enable row level security;
alter table public.codigo_premios enable row level security;
alter table public.canjes enable row level security;
alter table public.eventos enable row level security;
-- codigos, codigo_premios, canjes y eventos: RLS activado, sin políticas y sin grants.

create policy "skins: lectura publica"
  on public.skins for select
  to anon, authenticated
  using (true);

create policy "jugador_skins: cada jugador lee las suyas"
  on public.jugador_skins for select
  to authenticated
  using ((select auth.uid()) = usuario_id);

create policy "skins_equipadas: cada jugador lee las suyas"
  on public.skins_equipadas for select
  to authenticated
  using ((select auth.uid()) = usuario_id);


-- ---------------------------------------------------------------------
--  Alta de cuenta (reemplaza la de la primera migración): igual que antes
--  y además registra el evento cuenta_creada.
-- ---------------------------------------------------------------------
create or replace function interno.crear_perfil_al_registrarse()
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

  insert into public.eventos (usuario_id, tipo, datos)
  values (new.id, 'cuenta_creada', pg_catalog.jsonb_build_object('nombre', v_nombre));

  return new;
end;
$$;

revoke all on function interno.crear_perfil_al_registrarse() from public, anon, authenticated;


-- ---------------------------------------------------------------------
--  Inicio de sesión: Auth actualiza auth.users.last_sign_in_at en cada login.
--  Cuando el valor cambia, se guarda en perfiles.ultimo_ingreso y se registra
--  el evento inicio_sesion.
-- ---------------------------------------------------------------------
create function interno.registrar_inicio_sesion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.perfiles p
     set ultimo_ingreso = new.last_sign_in_at
   where p.id = new.id;

  insert into public.eventos (usuario_id, tipo)
  values (new.id, 'inicio_sesion');

  return new;
end;
$$;

revoke all on function interno.registrar_inicio_sesion() from public, anon, authenticated;

create trigger lola_registrar_inicio_sesion
  after update of last_sign_in_at on auth.users
  for each row
  when (old.last_sign_in_at is distinct from new.last_sign_in_at)
  execute function interno.registrar_inicio_sesion();


-- ---------------------------------------------------------------------
--  cambiar_nombre (reemplaza la anterior): misma firma y mismos errores;
--  registra nombre_cambiado solo cuando el nombre cambia de verdad
--  (cambiar solo mayúsculas/minúsculas cuenta como cambio).
-- ---------------------------------------------------------------------
create or replace function public.cambiar_nombre(nombre text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_filas integer;
  v_antes text;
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

  -- Nombre anterior, para el evento (la fila se bloquea hasta el final).
  select p.nombre into v_antes
    from public.perfiles p
   where p.id = v_uid
   for update;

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

  if v_antes is distinct from nombre then
    insert into public.eventos (usuario_id, tipo, datos)
    values (v_uid, 'nombre_cambiado',
            pg_catalog.jsonb_build_object('antes', v_antes, 'despues', nombre));
  end if;

  return nombre;
end;
$$;

revoke all on function public.cambiar_nombre(text) from public, anon, authenticated;
grant execute on function public.cambiar_nombre(text) to authenticated;


-- ---------------------------------------------------------------------
--  RPC: mi_cuenta() -> jsonb
--  {id, nombre, rol, creado_en, ultimo_ingreso, idioma, sonido,
--   heroes:[id], skins:[{heroe, skin}], equipadas:{heroe: skin}}
--  Una sola ida y vuelta. Nunca incluye el email.
-- ---------------------------------------------------------------------
create function public.mi_cuenta()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_p   public.perfiles;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'sin_sesion',
      detail = 'Hay que iniciar sesión para ver la cuenta.';
  end if;

  select * into v_p from public.perfiles p where p.id = v_uid;
  if not found then
    raise exception using errcode = 'P0001', message = 'perfil_inexistente',
      detail = 'La cuenta no tiene perfil.';
  end if;

  return pg_catalog.jsonb_build_object(
    'id',             v_p.id,
    'nombre',         v_p.nombre,
    'rol',            v_p.rol,
    'creado_en',      v_p.creado_en,
    'ultimo_ingreso', v_p.ultimo_ingreso,
    'idioma',         v_p.idioma,
    'sonido',         v_p.sonido,
    'heroes', (
      select coalesce(pg_catalog.jsonb_agg(jh.heroe_id order by jh.heroe_id), '[]'::jsonb)
        from public.jugador_heroes jh
       where jh.usuario_id = v_uid
    ),
    'skins', (
      select coalesce(pg_catalog.jsonb_agg(
               pg_catalog.jsonb_build_object('heroe', js.heroe_id, 'skin', js.skin_id)
               order by js.heroe_id, js.skin_id), '[]'::jsonb)
        from public.jugador_skins js
       where js.usuario_id = v_uid
    ),
    'equipadas', (
      select coalesce(pg_catalog.jsonb_object_agg(se.heroe_id, se.skin_id), '{}'::jsonb)
        from public.skins_equipadas se
       where se.usuario_id = v_uid
    )
  );
end;
$$;

revoke all on function public.mi_cuenta() from public, anon, authenticated;
grant execute on function public.mi_cuenta() to authenticated;

comment on function public.mi_cuenta() is 'Cuenta completa del jugador con sesión en una sola llamada. Error: sin_sesion, perfil_inexistente.';


-- ---------------------------------------------------------------------
--  RPC: canjear_codigo(codigo) -> jsonb
--  Éxito: {ok:true, premios:[{tipo:'skin', heroe, skin} | {tipo:'heroe', heroe}]}
--  Fallo: {ok:false, error} con error en codigo_invalido, codigo_vencido,
--         codigo_agotado, codigo_ya_canjeado. Sin sesión: raise sin_sesion.
--  Los fallos NO lanzan excepción para que el evento codigo_fallido persista.
--  Sin límite de intentos por ahora (decisión E1): los fallos solo se registran.
-- ---------------------------------------------------------------------
create function public.canjear_codigo(codigo text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_codigo  text := pg_catalog.upper(pg_catalog.btrim(canjear_codigo.codigo));
  v_cod     public.codigos;
  v_premio  record;
  v_premios jsonb := '[]'::jsonb;
  v_motivo  text;
  v_valido  boolean;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'sin_sesion',
      detail = 'Hay que iniciar sesión para canjear un código.';
  end if;

  -- Sin perfil, los inserts de abajo fallarían con un error de FK que filtra nombres internos.
  if not exists (select 1 from public.perfiles p where p.id = v_uid) then
    raise exception using errcode = 'P0001', message = 'perfil_inexistente',
      detail = 'La cuenta no tiene perfil.';
  end if;

  -- Con search_path = '' pg_catalog se busca primero, así que los operadores
  -- planos (~, =, <=) son seguros; se usan en todo el archivo por consistencia.
  v_valido := v_codigo is not null and v_codigo ~ '^[A-Z0-9]{3,32}$';

  if not v_valido then
    v_motivo := 'codigo_invalido';
  else
    -- Bloquea la fila: dos canjes simultáneos del mismo código se serializan,
    -- así usos_max nunca se sobrepasa.
    select * into v_cod from public.codigos c where c.codigo = v_codigo for update;

    if not found or not v_cod.activo then
      v_motivo := 'codigo_invalido';
    elsif v_cod.vence_en is not null and v_cod.vence_en <= pg_catalog.now() then
      v_motivo := 'codigo_vencido';
    elsif exists (select 1 from public.canjes cj
                   where cj.codigo = v_codigo and cj.usuario_id = v_uid) then
      v_motivo := 'codigo_ya_canjeado';
    elsif v_cod.usos_max is not null and v_cod.usos >= v_cod.usos_max then
      v_motivo := 'codigo_agotado';
    end if;
  end if;

  if v_motivo is not null then
    insert into public.eventos (usuario_id, tipo, datos)
    values (v_uid, 'codigo_fallido',
            case when v_valido
                 then pg_catalog.jsonb_build_object('codigo', v_codigo, 'motivo', v_motivo)
                 -- Texto con formato malo: puede ser un dato personal; solo se guarda el largo.
                 else pg_catalog.jsonb_build_object('codigo', null, 'largo',
                        coalesce(pg_catalog.length(canjear_codigo.codigo), 0), 'motivo', v_motivo)
            end);
    return pg_catalog.jsonb_build_object('ok', false, 'error', v_motivo);
  end if;

  insert into public.canjes (codigo, usuario_id) values (v_codigo, v_uid);
  update public.codigos c set usos = c.usos + 1 where c.codigo = v_codigo;

  -- Si el jugador ya tenía el premio, no falla (on conflict do nothing) y se
  -- informa igual en la respuesta.
  for v_premio in
    select cp.tipo, cp.heroe_id, cp.skin_id
      from public.codigo_premios cp
     where cp.codigo = v_codigo
     order by cp.id
  loop
    if v_premio.tipo = 'skin' then
      insert into public.jugador_skins (usuario_id, heroe_id, skin_id, origen)
      values (v_uid, v_premio.heroe_id, v_premio.skin_id, 'codigo')
      on conflict do nothing;
      v_premios := v_premios || pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object('tipo', 'skin', 'heroe', v_premio.heroe_id, 'skin', v_premio.skin_id));
    else
      insert into public.jugador_heroes (usuario_id, heroe_id, origen)
      values (v_uid, v_premio.heroe_id, 'codigo')
      on conflict do nothing;
      v_premios := v_premios || pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object('tipo', 'heroe', 'heroe', v_premio.heroe_id));
    end if;
  end loop;

  insert into public.eventos (usuario_id, tipo, datos)
  values (v_uid, 'codigo_canjeado',
          pg_catalog.jsonb_build_object('codigo', v_codigo, 'premios', v_premios));

  return pg_catalog.jsonb_build_object('ok', true, 'premios', v_premios);
end;
$$;

revoke all on function public.canjear_codigo(text) from public, anon, authenticated;
grant execute on function public.canjear_codigo(text) to authenticated;

comment on function public.canjear_codigo(text) is 'Canjea un código. Devuelve {ok:true, premios} o {ok:false, error}. Solo sin_sesion lanza excepción.';


-- ---------------------------------------------------------------------
--  RPC: equipar_skin(heroe, skin) -> void
--  'base' borra la fila. Si no: la skin existe y es gratis o la tiene el jugador.
-- ---------------------------------------------------------------------
create function public.equipar_skin(heroe text, skin text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_skin  public.skins;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'sin_sesion',
      detail = 'Hay que iniciar sesión para equipar una skin.';
  end if;

  if not exists (select 1 from public.perfiles p where p.id = v_uid) then
    raise exception using errcode = 'P0001', message = 'perfil_inexistente',
      detail = 'La cuenta no tiene perfil.';
  end if;

  if equipar_skin.skin is not distinct from 'base' then
    delete from public.skins_equipadas se
     where se.usuario_id = v_uid
       and se.heroe_id = equipar_skin.heroe;
    return;
  end if;

  select * into v_skin
    from public.skins s
   where s.heroe_id = equipar_skin.heroe
     and s.id = equipar_skin.skin;
  if not found then
    raise exception using errcode = 'P0001', message = 'skin_inexistente',
      detail = 'Esa skin no existe para ese héroe.';
  end if;

  if not v_skin.gratis and not exists (
    select 1 from public.jugador_skins js
     where js.usuario_id = v_uid
       and js.heroe_id = v_skin.heroe_id
       and js.skin_id = v_skin.id
  ) then
    raise exception using errcode = 'P0001', message = 'skin_bloqueada',
      detail = 'Esa skin todavía no está desbloqueada.';
  end if;

  insert into public.skins_equipadas (usuario_id, heroe_id, skin_id)
  values (v_uid, v_skin.heroe_id, v_skin.id)
  on conflict (usuario_id, heroe_id) do update set skin_id = excluded.skin_id;
end;
$$;

revoke all on function public.equipar_skin(text, text) from public, anon, authenticated;
grant execute on function public.equipar_skin(text, text) to authenticated;

comment on function public.equipar_skin(text, text) is 'Equipa una skin ("base" la quita). Errores: sin_sesion, skin_inexistente, skin_bloqueada.';


-- ---------------------------------------------------------------------
--  RPC: guardar_preferencias(idioma, sonido) -> void
--  Un parámetro null no cambia ese campo.
-- ---------------------------------------------------------------------
create function public.guardar_preferencias(idioma text, sonido boolean)
returns void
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
      detail = 'Hay que iniciar sesión para guardar las preferencias.';
  end if;

  if guardar_preferencias.idioma is not null
     and guardar_preferencias.idioma not in ('es', 'en') then
    raise exception using errcode = 'P0001', message = 'preferencia_invalida',
      detail = 'El idioma debe ser es o en.';
  end if;

  update public.perfiles p
     set idioma = coalesce(guardar_preferencias.idioma, p.idioma),
         sonido = coalesce(guardar_preferencias.sonido, p.sonido),
         actualizado_en = pg_catalog.now()
   where p.id = v_uid;
  get diagnostics v_filas = row_count;

  if v_filas = 0 then
    raise exception using errcode = 'P0001', message = 'perfil_inexistente',
      detail = 'La cuenta no tiene perfil.';
  end if;
end;
$$;

revoke all on function public.guardar_preferencias(text, boolean) from public, anon, authenticated;
grant execute on function public.guardar_preferencias(text, boolean) to authenticated;

comment on function public.guardar_preferencias(text, boolean) is 'Guarda idioma (es/en) y sonido; null no cambia el campo. Errores: sin_sesion, preferencia_invalida.';


-- ---------------------------------------------------------------------
--  RPC: cambiar_rol(usuario, rol) -> void
--  SOLO administración (postgres / service_role desde el editor SQL).
--  Sin GRANT para anon ni authenticated: el jugador no puede ascenderse.
-- ---------------------------------------------------------------------
create function public.cambiar_rol(usuario uuid, rol text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_antes text;
begin
  if cambiar_rol.rol is null or cambiar_rol.rol not in ('player', 'admin') then
    raise exception using errcode = 'P0001', message = 'rol_invalido',
      detail = 'El rol debe ser player o admin.';
  end if;

  select p.rol into v_antes
    from public.perfiles p
   where p.id = cambiar_rol.usuario
   for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'perfil_inexistente',
      detail = 'La cuenta no tiene perfil.';
  end if;

  update public.perfiles p
     set rol = cambiar_rol.rol,
         actualizado_en = pg_catalog.now()
   where p.id = cambiar_rol.usuario;

  insert into public.eventos (usuario_id, tipo, datos)
  values (cambiar_rol.usuario, 'rol_cambiado',
          pg_catalog.jsonb_build_object('antes', v_antes, 'despues', cambiar_rol.rol));
end;
$$;

revoke all on function public.cambiar_rol(uuid, text) from public, anon, authenticated;
-- Sin GRANT a propósito: solo postgres y service_role (administración) la ejecutan.

comment on function public.cambiar_rol(uuid, text) is 'Administración: cambia el rol de una cuenta y registra rol_cambiado. No ejecutable desde el juego.';

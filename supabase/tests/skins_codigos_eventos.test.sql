-- =====================================================================
--  Pruebas pgTAP: skins, códigos, eventos, roles y preferencias
--  (spec docs/spec-skins-preferencias-eventos.md, sección 4.6)
--  Se ejecutan con `npx supabase test db`, dentro de una transacción que se deshace.
-- =====================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(124);

-- Valor previo de usos de MAREA: la suite no depende de lo que ya haya en la base.
create temp table t_previo as select usos from public.codigos where codigo = 'MAREA';

-- Dos jugadores de prueba. El trigger de alta crea perfil, héroes iniciales y evento.
insert into auth.users (id, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '{"nombre":"Alice"}'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', '{"nombre":"Bobby"}');

-- ---------------------------------------------------------------------
--  Alta de cuenta
-- ---------------------------------------------------------------------
select is((select rol from public.perfiles where nombre = 'Alice'), 'player', 'el rol por defecto es player');
-- El rol nunca sale de los metadatos: un alta con rol=admin sigue siendo player.
insert into auth.users (id, raw_user_meta_data) values
  ('dddddddd-0000-0000-0000-00000000000d', '{"nombre":"Meta","rol":"admin"}');
select is((select rol from public.perfiles where nombre = 'Meta'), 'player', 'un alta con rol=admin en los metadatos sigue siendo player');
select is((select count(*)::int from public.eventos
            where usuario_id = 'aaaaaaaa-0000-0000-0000-00000000000a' and tipo = 'cuenta_creada'
              and datos ->> 'nombre' = 'Alice' and datos -> 'retroactivo' is null),
          1, 'el alta registra cuenta_creada con el nombre');
select ok((select idioma is null and sonido is null and ultimo_ingreso is null
             from public.perfiles where nombre = 'Alice'),
          'idioma, sonido y ultimo_ingreso empiezan en null');
select throws_ok($$ insert into auth.users (id, raw_user_meta_data) values (gen_random_uuid(), '{"nombre":"alice"}') $$,
                 'P0001', 'nombre_tomado', 'el alta sigue rechazando nombres repetidos');
select throws_ok($$ insert into auth.users (id, raw_user_meta_data) values (gen_random_uuid(), '{"nombre":"a"}') $$,
                 'P0001', 'nombre_invalido', 'el alta sigue rechazando nombres invalidos');

-- ---------------------------------------------------------------------
--  Estructura y permisos (como postgres)
-- ---------------------------------------------------------------------
select is((select count(*)::int from public.skins), 4, 'hay 4 skins sembradas');
select is((select count(*)::int from public.skins where gratis), 2, 'las dos base son gratis');
select is((select count(*)::int from public.codigos where codigo in ('M0NKE','MAREA') and usos_max is null), 2,
          'M0NKE y MAREA existen sin limite de usos');
select is((select skin_id from public.codigo_premios where codigo = 'M0NKE'), 'simio', 'M0NKE entrega ton/simio');
select is((select heroe_id || '/' || skin_id from public.codigo_premios where codigo = 'MAREA'), 'smok/marea', 'MAREA entrega smok/marea');

select ok(not has_function_privilege('anon', 'public.cambiar_rol(uuid,text)', 'execute'), 'anon no ejecuta cambiar_rol');
select ok(not has_function_privilege('authenticated', 'public.cambiar_rol(uuid,text)', 'execute'), 'authenticated no ejecuta cambiar_rol');
select ok(has_function_privilege('service_role', 'public.cambiar_rol(uuid,text)', 'execute'), 'service_role si ejecuta cambiar_rol');
select ok(has_function_privilege('authenticated', 'public.mi_cuenta()', 'execute'), 'authenticated ejecuta mi_cuenta');
select ok(has_function_privilege('authenticated', 'public.canjear_codigo(text)', 'execute'), 'authenticated ejecuta canjear_codigo');
select ok(has_function_privilege('authenticated', 'public.equipar_skin(text,text)', 'execute'), 'authenticated ejecuta equipar_skin');
select ok(has_function_privilege('authenticated', 'public.guardar_preferencias(text,boolean)', 'execute'), 'authenticated ejecuta guardar_preferencias');
select ok(not has_function_privilege('anon', 'public.mi_cuenta()', 'execute'), 'anon no ejecuta mi_cuenta');
select ok(not has_function_privilege('anon', 'public.canjear_codigo(text)', 'execute'), 'anon no ejecuta canjear_codigo');
select ok(not has_function_privilege('anon', 'public.equipar_skin(text,text)', 'execute'), 'anon no ejecuta equipar_skin');
select ok(not has_function_privilege('anon', 'public.guardar_preferencias(text,boolean)', 'execute'), 'anon no ejecuta guardar_preferencias');
select ok(not has_function_privilege('authenticated', 'interno.registrar_inicio_sesion()', 'execute'), 'la funcion del trigger de ingreso no es ejecutable por el juego');

select ok((select bool_and(relrowsecurity) from pg_class
            where oid in ('public.skins'::regclass, 'public.jugador_skins'::regclass, 'public.skins_equipadas'::regclass,
                          'public.codigos'::regclass, 'public.codigo_premios'::regclass, 'public.canjes'::regclass,
                          'public.eventos'::regclass)),
          'RLS activado en las 7 tablas nuevas');

-- ---------------------------------------------------------------------
--  Trigger de inicio de sesión (como postgres)
-- ---------------------------------------------------------------------
update auth.users set last_sign_in_at = '2026-12-01 10:00:00+00' where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
select is((select ultimo_ingreso from public.perfiles where nombre = 'Alice'), '2026-12-01 10:00:00+00'::timestamptz,
          'cambiar last_sign_in_at actualiza ultimo_ingreso');
select is((select count(*)::int from public.eventos where usuario_id = 'aaaaaaaa-0000-0000-0000-00000000000a' and tipo = 'inicio_sesion'),
          1, 'y registra inicio_sesion');
update auth.users set last_sign_in_at = '2026-12-01 10:00:00+00' where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.eventos where usuario_id = 'aaaaaaaa-0000-0000-0000-00000000000a' and tipo = 'inicio_sesion'),
          1, 'repetir el mismo valor no registra otro inicio_sesion');
update auth.users set last_sign_in_at = '2026-12-02 10:00:00+00' where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.eventos where usuario_id = 'aaaaaaaa-0000-0000-0000-00000000000a' and tipo = 'inicio_sesion'),
          2, 'un valor nuevo registra otro inicio_sesion');
update auth.users set raw_user_meta_data = '{"nombre":"Alice","x":1}' where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.eventos where usuario_id = 'aaaaaaaa-0000-0000-0000-00000000000a' and tipo = 'inicio_sesion'),
          2, 'otras actualizaciones de auth.users no registran inicio_sesion');

-- Cuenta sin perfil (borrado a mano): el login nunca debe romperse.
insert into auth.users (id, raw_user_meta_data) values ('cccccccc-0000-0000-0000-00000000000c', '{"nombre":"Ghost"}');
delete from public.perfiles where id = 'cccccccc-0000-0000-0000-00000000000c';
select lives_ok($$ update auth.users set last_sign_in_at = now() where id = 'cccccccc-0000-0000-0000-00000000000c' $$,
                'actualizar last_sign_in_at no falla si falta el perfil');
select is((select count(*)::int from public.eventos where usuario_id = 'cccccccc-0000-0000-0000-00000000000c' and tipo = 'inicio_sesion'),
          1, 'y el inicio_sesion se registra igual');

-- ---------------------------------------------------------------------
--  Sin sesión (anon): nada de las RPC y nada de las tablas privadas
-- ---------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '', true);
select throws_ok($$ select public.mi_cuenta() $$, '42501', null, 'anon: mi_cuenta sin permiso');
select throws_ok($$ select public.cambiar_rol('aaaaaaaa-0000-0000-0000-00000000000a', 'admin') $$, '42501', null, 'anon: cambiar_rol sin permiso');
select throws_ok($$ select * from public.codigos $$, '42501', null, 'anon: no lee codigos');
select throws_ok($$ select * from public.eventos $$, '42501', null, 'anon: no lee eventos');
select throws_ok($$ select * from public.jugador_skins $$, '42501', null, 'anon: no lee jugador_skins');
select is((select count(*)::int from public.skins), 4, 'anon: lee el catalogo de skins');
reset role;

-- ---------------------------------------------------------------------
--  Alice (authenticated)
-- ---------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated","user_metadata":{"rol":"admin"}}', true);

select is((select public.mi_cuenta() ->> 'rol'), 'player', 'mi_cuenta: rol player (no se lee del JWT)');
select is((select public.mi_cuenta() ->> 'nombre'), 'Alice', 'mi_cuenta: nombre');
select ok((select public.mi_cuenta() ? 'creado_en' and public.mi_cuenta() ? 'ultimo_ingreso'
                  and public.mi_cuenta() ? 'idioma' and public.mi_cuenta() ? 'sonido'
                  and not public.mi_cuenta() ? 'email'),
          'mi_cuenta: trae las claves del contrato y no trae email');
select is((select jsonb_typeof(public.mi_cuenta() -> 'heroes')), 'array', 'mi_cuenta: heroes es arreglo');
select is((select public.mi_cuenta() -> 'skins'), '[]'::jsonb, 'mi_cuenta: sin skins al inicio');
select is((select public.mi_cuenta() -> 'equipadas'), '{}'::jsonb, 'mi_cuenta: sin equipadas al inicio');

-- Un jugador no puede cambiar su rol por ninguna vía.
select throws_ok($$ update public.perfiles set rol = 'admin' where nombre = 'Alice' $$, '42501', null, 'no puede hacer UPDATE de perfiles.rol');
select throws_ok($$ select public.cambiar_rol('aaaaaaaa-0000-0000-0000-00000000000a', 'admin') $$, '42501', null, 'no puede ejecutar cambiar_rol');
select throws_ok($$ insert into public.eventos (tipo) values ('rol_cambiado') $$, '42501', null, 'no puede escribir eventos');
select throws_ok($$ insert into public.jugador_skins (usuario_id, heroe_id, skin_id, origen)
                    values ('aaaaaaaa-0000-0000-0000-00000000000a', 'ton', 'simio', 'codigo') $$, '42501', null, 'no puede regalarse skins');
select throws_ok($$ insert into public.skins_equipadas (usuario_id, heroe_id, skin_id)
                    values ('aaaaaaaa-0000-0000-0000-00000000000a', 'ton', 'simio') $$, '42501', null, 'no puede escribir skins_equipadas directo');
select is((select public.mi_cuenta() ->> 'rol'), 'player', 'el rol sigue siendo player');

-- Tablas privadas
select throws_ok($$ select * from public.codigos $$, '42501', null, 'authenticated: no lee codigos');
select throws_ok($$ select * from public.codigo_premios $$, '42501', null, 'authenticated: no lee codigo_premios');
select throws_ok($$ select * from public.canjes $$, '42501', null, 'authenticated: no lee canjes');
select throws_ok($$ select * from public.eventos $$, '42501', null, 'authenticated: no lee eventos');

-- equipar_skin: errores
select throws_ok($$ select public.equipar_skin('ton', 'noexiste') $$, 'P0001', 'skin_inexistente', 'equipar: skin_inexistente');
select throws_ok($$ select public.equipar_skin('noexiste', 'simio') $$, 'P0001', 'skin_inexistente', 'equipar: heroe inexistente es skin_inexistente');
select throws_ok($$ select public.equipar_skin('ton', 'simio') $$, 'P0001', 'skin_bloqueada', 'equipar: skin_bloqueada sin canjear');
select lives_ok($$ select public.equipar_skin('ton', 'base') $$, 'equipar base no falla');

-- guardar_preferencias
select throws_ok($$ select public.guardar_preferencias('fr', true) $$, 'P0001', 'preferencia_invalida', 'preferencias: idioma invalido');
select lives_ok($$ select public.guardar_preferencias('en', false) $$, 'preferencias: guarda idioma y sonido');
select is((select public.mi_cuenta() ->> 'idioma'), 'en', 'idioma guardado');
select is((select (public.mi_cuenta() -> 'sonido')::text), 'false', 'sonido guardado (false se distingue de null)');
select lives_ok($$ select public.guardar_preferencias(null, true) $$, 'preferencias: idioma null no cambia idioma');
select is((select public.mi_cuenta() ->> 'idioma') || '/' || (public.mi_cuenta() ->> 'sonido'), 'en/true', 'solo cambio el sonido');
select lives_ok($$ select public.guardar_preferencias('es', null) $$, 'preferencias: sonido null no cambia sonido');
select is((select public.mi_cuenta() ->> 'idioma') || '/' || (public.mi_cuenta() ->> 'sonido'), 'es/true', 'solo cambio el idioma');

-- canjear_codigo: fallos (devuelven ok:false y no lanzan)
select is((select public.canjear_codigo('NOEXISTE')), '{"ok": false, "error": "codigo_invalido"}'::jsonb, 'canje: codigo inexistente');
select is((select public.canjear_codigo('mal formato!')), '{"ok": false, "error": "codigo_invalido"}'::jsonb, 'canje: formato malo');
select is((select public.canjear_codigo(null)), '{"ok": false, "error": "codigo_invalido"}'::jsonb, 'canje: null');

-- canjear_codigo: éxito normalizando mayúsculas y espacios
select is((select public.canjear_codigo('  marea ')),
          '{"ok": true, "premios": [{"tipo": "skin", "heroe": "smok", "skin": "marea"}]}'::jsonb,
          'canje: MAREA entrega smok/marea (upper + trim)');
select is((select public.canjear_codigo('MAREA')), '{"ok": false, "error": "codigo_ya_canjeado"}'::jsonb, 'canje doble: codigo_ya_canjeado');
select is((select public.canjear_codigo('persona@example.com')), '{"ok": false, "error": "codigo_invalido"}'::jsonb, 'canje: texto con forma de email');
select is((select public.canjear_codigo(repeat('A', 40))), '{"ok": false, "error": "codigo_invalido"}'::jsonb, 'canje: codigo de mas de 32 caracteres');
select is((select public.mi_cuenta() -> 'skins'), '[{"heroe": "smok", "skin": "marea"}]'::jsonb, 'mi_cuenta: lista la skin ganada');

-- equipar con skin ganada
select lives_ok($$ select public.equipar_skin('smok', 'marea') $$, 'equipar: skin ganada');
select is((select public.mi_cuenta() -> 'equipadas'), '{"smok": "marea"}'::jsonb, 'mi_cuenta: equipadas');
select lives_ok($$ select public.equipar_skin('smok', 'base') $$, 'equipar base quita la skin');
select is((select public.mi_cuenta() -> 'equipadas'), '{}'::jsonb, 'equipar base borra la fila');

-- cambiar_nombre registra evento solo si cambia de verdad
select is((select public.cambiar_nombre('Alice')), 'Alice', 'cambiar_nombre al mismo nombre devuelve el nombre');
select is((select public.cambiar_nombre('AliceX')), 'AliceX', 'cambiar_nombre cambia');
select throws_ok($$ select public.cambiar_nombre('Bobby') $$, 'P0001', 'nombre_tomado', 'cambiar_nombre sigue con nombre_tomado');
select throws_ok($$ select public.cambiar_nombre('a') $$, 'P0001', 'nombre_invalido', 'cambiar_nombre sigue con nombre_invalido');

-- RLS: Alice solo ve lo suyo
select is((select count(*)::int from public.perfiles), 1, 'RLS: Alice solo ve su perfil');
reset role;

-- ---------------------------------------------------------------------
--  Eventos registrados (como postgres) y códigos
-- ---------------------------------------------------------------------
select is((select count(*)::int from public.eventos where usuario_id = 'aaaaaaaa-0000-0000-0000-00000000000a' and tipo = 'codigo_fallido'),
          6, 'los 6 canjes fallidos quedaron registrados (sin rollback)');
select is((select datos from public.eventos where usuario_id = 'aaaaaaaa-0000-0000-0000-00000000000a' and tipo = 'codigo_fallido' and datos ->> 'codigo' = 'NOEXISTE'),
          '{"codigo": "NOEXISTE", "motivo": "codigo_invalido"}'::jsonb, 'codigo_fallido guarda codigo y motivo si tiene formato valido');
select is((select datos from public.eventos where tipo = 'codigo_canjeado' and usuario_id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
          '{"codigo": "MAREA", "premios": [{"tipo": "skin", "heroe": "smok", "skin": "marea"}]}'::jsonb, 'codigo_canjeado guarda codigo y premios');
select is((select datos from public.eventos where tipo = 'nombre_cambiado' and usuario_id = 'aaaaaaaa-0000-0000-0000-00000000000a'),
          '{"antes": "Alice", "despues": "AliceX"}'::jsonb, 'nombre_cambiado guarda antes y despues');
select is((select count(*)::int from public.eventos where tipo = 'nombre_cambiado' and usuario_id in ('aaaaaaaa-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-00000000000b')), 1, 'cambiar al mismo nombre no registro evento');
select is((select datos from public.eventos where usuario_id = 'aaaaaaaa-0000-0000-0000-00000000000a' and tipo = 'codigo_fallido' and (datos ->> 'largo')::int = 12),
          '{"codigo": null, "largo": 12, "motivo": "codigo_invalido"}'::jsonb, 'formato malo: codigo null y solo el largo');
select is((select datos from public.eventos where usuario_id = 'aaaaaaaa-0000-0000-0000-00000000000a' and tipo = 'codigo_fallido' and (datos ->> 'largo')::int = 40),
          '{"codigo": null, "largo": 40, "motivo": "codigo_invalido"}'::jsonb, 'mas de 32 caracteres: codigo null y largo 40');
select is((select datos from public.eventos where usuario_id = 'aaaaaaaa-0000-0000-0000-00000000000a' and tipo = 'codigo_fallido' and (datos ->> 'largo')::int = 0),
          '{"codigo": null, "largo": 0, "motivo": "codigo_invalido"}'::jsonb, 'entrada null: largo 0');
select is((select count(*)::int from public.eventos where usuario_id = 'aaaaaaaa-0000-0000-0000-00000000000a' and datos::text ~* '(example|persona@|mal formato)'),
          0, 'ningun evento guarda texto escrito con formato malo (email, etc.)');
select is((select usos - (select usos from t_previo) from public.codigos where codigo = 'MAREA'), 1, 'el canje sumo un uso (relativo al valor previo)');

-- ---------------------------------------------------------------------
--  Bobby: códigos vencido, agotado, inactivo, héroe como premio, premio repetido
-- ---------------------------------------------------------------------
insert into public.codigos (codigo, vence_en, nota) values ('VENCIDO', now() - interval '1 day', 'prueba');
insert into public.codigos (codigo, usos_max, usos, nota) values ('AGOTADO', 1, 1, 'prueba');
insert into public.codigos (codigo, activo, nota) values ('APAGADO', false, 'prueba');
insert into public.codigos (codigo, nota) values ('HEROE1', 'prueba');
insert into public.codigo_premios (codigo, tipo, heroe_id) values ('HEROE1', 'heroe', 'ton');
insert into public.codigo_premios (codigo, tipo, heroe_id, skin_id) values ('HEROE1', 'skin', 'ton', 'simio');
insert into public.codigos (codigo, usos_max, nota) values ('UNICO', 1, 'prueba');
insert into public.codigo_premios (codigo, tipo, heroe_id, skin_id) values ('UNICO', 'skin', 'ton', 'simio');

select throws_ok($$ insert into public.codigo_premios (codigo, tipo, heroe_id, skin_id) values ('MAREA', 'heroe', 'ton', 'simio') $$,
                 '23514', null, 'check: un premio de heroe no lleva skin');
select throws_ok($$ insert into public.codigo_premios (codigo, tipo, heroe_id) values ('MAREA', 'skin', 'ton') $$,
                 '23514', null, 'check: un premio de skin lleva skin');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-00000000000b","role":"authenticated"}', true);

select is((select public.canjear_codigo('VENCIDO')), '{"ok": false, "error": "codigo_vencido"}'::jsonb, 'canje: codigo_vencido');
select is((select public.canjear_codigo('AGOTADO')), '{"ok": false, "error": "codigo_agotado"}'::jsonb, 'canje: codigo_agotado');
select is((select public.canjear_codigo('APAGADO')), '{"ok": false, "error": "codigo_invalido"}'::jsonb, 'canje: inactivo es codigo_invalido');
select is((select jsonb_array_length(public.mi_cuenta() -> 'skins')), 0, 'RLS: Bobby no ve la skin de Alice');
select is((select public.canjear_codigo('HEROE1')),
          '{"ok": true, "premios": [{"tipo": "heroe", "heroe": "ton"}, {"tipo": "skin", "heroe": "ton", "skin": "simio"}]}'::jsonb,
          'canje: premios de heroe y skin');
select is((select public.canjear_codigo('M0NKE')),
          '{"ok": true, "premios": [{"tipo": "skin", "heroe": "ton", "skin": "simio"}]}'::jsonb,
          'canje: premio ya obtenido no falla y se informa');
select is((select count(*)::int from public.jugador_skins), 1, 'el premio repetido no duplica filas');
-- UNICO tiene usos_max=1 y se usa por primera vez: el segundo jugador lo agota (ver abajo con Alice).
select is((select public.canjear_codigo('UNICO'))::jsonb ->> 'ok', 'true', 'canje: ultimo uso disponible');
select lives_ok($$ select public.equipar_skin('ton', 'simio') $$, 'Bobby equipa la skin ganada');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select public.canjear_codigo('UNICO')), '{"ok": false, "error": "codigo_agotado"}'::jsonb, 'canje: usos_max se respeta entre jugadores');
select is((select count(*)::int from public.skins_equipadas), 0, 'RLS: Alice no ve skins_equipadas de Bobby');
-- Bobby ya tiene skins (no es vacuo): Alice no las ve.
select is((select count(*)::int from public.jugador_skins where usuario_id <> 'aaaaaaaa-0000-0000-0000-00000000000a'), 0, 'RLS: Alice no ve jugador_skins ajenas');
reset role;
select ok((select count(*) from public.jugador_skins where usuario_id = 'bbbbbbbb-0000-0000-0000-00000000000b') > 0, 'Bobby si tiene jugador_skins (la prueba anterior no es vacua)');

-- Cuenta sin perfil: error limpio, sin filtrar nombres de constraints.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select throws_ok($$ select public.mi_cuenta() $$, 'P0001', 'perfil_inexistente', 'mi_cuenta sin perfil: perfil_inexistente');
select throws_ok($$ select public.canjear_codigo('MAREA') $$, 'P0001', 'perfil_inexistente', 'canjear_codigo sin perfil: perfil_inexistente');
select throws_ok($$ select public.equipar_skin('ton', 'base') $$, 'P0001', 'perfil_inexistente', 'equipar_skin sin perfil: perfil_inexistente');
select throws_ok($$ select public.guardar_preferencias('es', true) $$, 'P0001', 'perfil_inexistente', 'guardar_preferencias sin perfil: perfil_inexistente');
select throws_ok($$ select public.cambiar_nombre('Ghost2') $$, 'P0001', 'perfil_inexistente', 'cambiar_nombre sin perfil: perfil_inexistente');
reset role;

select is((select usos from public.codigos where codigo = 'UNICO'), 1, 'usos no sobrepasa usos_max');

-- Sin sesión: único caso que lanza excepción
set local role authenticated;
select set_config('request.jwt.claims', '', true);
select throws_ok($$ select public.canjear_codigo('MAREA') $$, 'P0001', 'sin_sesion', 'canjear_codigo sin sesion: sin_sesion');
select throws_ok($$ select public.mi_cuenta() $$, 'P0001', 'sin_sesion', 'mi_cuenta sin sesion: sin_sesion');
select throws_ok($$ select public.equipar_skin('ton', 'base') $$, 'P0001', 'sin_sesion', 'equipar_skin sin sesion: sin_sesion');
select throws_ok($$ select public.guardar_preferencias('es', true) $$, 'P0001', 'sin_sesion', 'guardar_preferencias sin sesion: sin_sesion');
select throws_ok($$ select public.cambiar_nombre('Zzzz') $$, 'P0001', 'sin_sesion', 'cambiar_nombre sin sesion: sin_sesion');
reset role;

-- ---------------------------------------------------------------------
--  cambiar_rol (administración, como postgres)
-- ---------------------------------------------------------------------
select throws_ok($$ select public.cambiar_rol('aaaaaaaa-0000-0000-0000-00000000000a', 'root') $$, 'P0001', 'rol_invalido', 'cambiar_rol: rol_invalido');
select throws_ok($$ select public.cambiar_rol('cccccccc-0000-0000-0000-00000000000c', 'admin') $$, 'P0001', 'perfil_inexistente', 'cambiar_rol: perfil_inexistente');
select lives_ok($$ select public.cambiar_rol('aaaaaaaa-0000-0000-0000-00000000000a', 'admin') $$, 'cambiar_rol: ascender');
select is((select rol from public.perfiles where nombre = 'AliceX'), 'admin', 'el rol cambio');
select is((select datos from public.eventos where tipo = 'rol_cambiado' and usuario_id = 'aaaaaaaa-0000-0000-0000-00000000000a'), '{"antes": "player", "despues": "admin"}'::jsonb, 'rol_cambiado guarda antes y despues');

-- Los eventos sobreviven al borrado de la cuenta (sin FK).
delete from auth.users where id = 'bbbbbbbb-0000-0000-0000-00000000000b';
select ok((select count(*) from public.eventos where usuario_id = 'bbbbbbbb-0000-0000-0000-00000000000b') >= 2,
          'los eventos sobreviven al borrado de la cuenta');

select * from finish();
rollback;

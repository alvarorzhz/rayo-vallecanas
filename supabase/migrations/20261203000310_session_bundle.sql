-- =====================================================================
-- 4.46.4 · La sesión en una sola consulta (auditoría de rendimiento, hallazgo 3)
--
-- Cada pantalla pedía por separado el perfil, los permisos (my_permissions, que hacía
-- 44 comprobaciones sueltas con user_has_perm y era el 19 % del tiempo de la base de datos),
-- «¿sigue viva la sesión?» (session_alive) y los mandos de la app (app_settings).
-- session_bundle() lo devuelve todo junto y calcula los permisos de una vez, con las
-- mismas reglas que user_has_perm (la prueba de la BD comprueba que dan lo mismo).
--
-- No cambia nada de lo que ya hay: my_permissions, session_alive y user_has_perm siguen
-- igual (las usan las políticas y otras pantallas).
-- =====================================================================

create or replace function public.session_bundle()
returns jsonb
language plpgsql volatile security definer set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_alive   boolean;
  v_profile jsonb;
  v_perms   jsonb;
  v_set     jsonb;
begin
  if v_uid is null then
    return null;
  end if;

  -- La misma comprobación de antes (y apunta la última conexión)
  v_alive := public.session_alive();
  if not v_alive then
    return jsonb_build_object('alive', false);
  end if;

  select jsonb_build_object(
           'id', p.id, 'full_name', p.full_name, 'role', p.role, 'custom_role_id', p.custom_role_id,
           'email', p.email, 'phone', p.phone, 'active', p.active, 'avatar_url', p.avatar_url,
           'notify_sales', p.notify_sales, 'must_change_password', p.must_change_password,
           'custom_role_name', cr.name)
    into v_profile
    from public.profiles p
    left join public.custom_roles cr on cr.id = p.custom_role_id
   where p.id = v_uid;

  -- Permisos efectivos: las reglas de user_has_perm, para todos los apartados de una vez
  with me as (
    select role, custom_role_id from public.profiles where id = v_uid and active
  ), rows_ as (
    select m.module, me.role, me.custom_role_id,
           -- Fila que manda: la del usuario; si no hay y tiene perfil a medida, la de ese perfil
           -- (si no la tiene, nada); si no, la de su rol
           case when up.user_id is not null then up.can_read  when me.custom_role_id is not null then crp.can_read  else rp.can_read  end as r,
           case when up.user_id is not null then up.can_create when me.custom_role_id is not null then crp.can_create else rp.can_create end as c,
           case when up.user_id is not null then up.can_update when me.custom_role_id is not null then crp.can_update else rp.can_update end as u,
           case when up.user_id is not null then up.can_delete when me.custom_role_id is not null then crp.can_delete else rp.can_delete end as d
      from unnest(enum_range(null::public.app_module)) as m(module)
      left join me on true
      left join public.user_permissions up on up.user_id = v_uid and up.module = m.module
      left join public.custom_role_permissions crp on crp.role_id = me.custom_role_id and crp.module = m.module
      left join public.role_permissions rp on rp.role = me.role and rp.module = m.module
  ), eff as (
    select module,
           case
             when role is null then 'none'
             when role = 'superadmin' then 'all'
             when module = 'audit' then 'none'
             when module in ('finances', 'squad_private', 'sponsors') and role = 'player' then 'none'
             else 'row'
           end as rule,
           r, c, u, d
      from rows_
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'module', module,
           'can_read',   case rule when 'all' then true when 'none' then false else coalesce(r, false) end,
           'can_create', case rule when 'all' then true when 'none' then false else coalesce(c, false) end,
           'can_update', case rule when 'all' then true when 'none' then false else coalesce(u, false) end,
           'can_delete', case rule when 'all' then true when 'none' then false else coalesce(d, false) end)), '[]'::jsonb)
    into v_perms
    from eff;

  select to_jsonb(s) into v_set from public.app_settings s limit 1;

  return jsonb_build_object('alive', true, 'profile', v_profile, 'perms', v_perms, 'settings', v_set);
end;
$$;
revoke execute on function public.session_bundle() from public, anon;
grant execute on function public.session_bundle() to authenticated;

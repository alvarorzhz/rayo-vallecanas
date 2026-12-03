-- =====================================================================
-- 4.46.1 · Permisos (auditoría de seguridad del 2026-12-02)
--
-- M1  A un gestor solo lo cambia el superadministrador (perfil, acceso, baja y permisos
--     a medida), y nadie salvo el superadministrador se toca a sí mismo el perfil, el
--     acceso o los permisos a medida. Los gestores siguen gestionando a los jugadores.
-- M4  log_export: solo quien puede ver lo que exporta, y como mucho 4 KB de detalle.
-- B2  Desde la app (con sesión) nadie puede cambiar «debe cambiar la contraseña», el email
--     de la ficha de usuario ni la marca de baja; eso lo hace solo el servidor o remove_member.
-- B3  La lista de personas: los jugadores ya no ven las cuentas deshabilitadas ni el perfil
--     de cada uno (siguen viendo los nombres de los activos, de los vendedores sin acceso
--     y de los «Antiguo miembro»). Gestores y superadmin, como antes.
-- B5  time_capsules_guard (disparador) sin permiso de ejecutarse suelto.
-- B8  notifications_update con WITH CHECK.
-- =====================================================================

-- ---------------------------------------------------------------- M1
-- ¿Puede quien llama cambiar el perfil, el acceso o los permisos a medida de esta persona?
create or replace function public.can_manage_user(p_uid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_superadmin()
      or (public.has_perm('users', 'update')
          and p_uid is distinct from auth.uid()
          and coalesce((select role not in ('admin', 'superadmin') from public.profiles where id = p_uid), false))
$$;
revoke execute on function public.can_manage_user(uuid) from public, anon;
grant execute on function public.can_manage_user(uuid) to authenticated;

alter policy user_permissions_insert on public.user_permissions
  with check ((select public.can_manage_user(user_id)));
alter policy user_permissions_update on public.user_permissions
  using ((select public.can_manage_user(user_id)))
  with check ((select public.can_manage_user(user_id)));
alter policy user_permissions_delete on public.user_permissions
  using ((select public.can_manage_user(user_id)));

-- Perfil y acceso (y, con ello, remove_member, que cambia perfil y acceso al dar de baja)
create or replace function public.guard_profile_update()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if current_setting('rayo.external_setup', true) = 'on' and new.active = false
     and new.role is not distinct from old.role and new.custom_role_id is not distinct from old.custom_role_id then
    return new;
  end if;

  -- 4.46.1 · B2: datos que solo cambia el servidor (clave de servicio, sin auth.uid()) o la baja
  if auth.uid() is not null
     and (new.must_change_password is distinct from old.must_change_password
          or new.email is distinct from old.email
          -- (volver a habilitar a alguien dado de baja lo para guard_profile_removed, con su propio mensaje)
          or (old.removed_at is null and new.removed_at is not null)
          or new.id is distinct from old.id
          or new.created_at is distinct from old.created_at)
     and not (old.removed_at is null and new.removed_at is not null
              and public.has_perm('users', 'delete') and public.has_perm('users', 'update')) then
    raise exception 'Ese dato de la cuenta no se puede cambiar desde aquí' using errcode = '42501';
  end if;

  if (new.role is distinct from old.role or new.active is distinct from old.active
      or new.custom_role_id is distinct from old.custom_role_id) then
    if not public.has_perm('users', 'update') then
      raise exception 'No tienes permiso para cambiar roles' using errcode = '42501';
    end if;
    if new.role = 'superadmin' and not public.is_superadmin() then
      raise exception 'Solo un superadministrador puede nombrar otro superadministrador' using errcode = '42501';
    end if;
    if old.role = 'superadmin' and not public.is_superadmin() then
      raise exception 'Solo un superadministrador puede modificar a otro superadministrador' using errcode = '42501';
    end if;
    -- 4.46.1 · M1
    if auth.uid() is not null and not public.is_superadmin() then
      if new.id = auth.uid() then
        raise exception 'No puedes cambiar tu propio perfil ni tu acceso' using errcode = '42501';
      end if;
      if old.role = 'admin' then
        raise exception 'Solo un superadministrador puede cambiar el perfil o el acceso de un gestor' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------- M4
create or replace function public.log_export(p_table text, p_record text, p_data jsonb default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_ok boolean;
begin
  if auth.uid() is null then
    raise exception 'Sin sesión' using errcode = '42501';
  end if;
  if p_table = 'finance_movements' then
    v_ok := public.has_perm('finances', 'read');
  elsif p_table = 'squad_members' then
    v_ok := public.has_perm('squad', 'read');
  else
    v_ok := public.is_superadmin();
  end if;
  if not coalesce(v_ok, false) then
    raise exception 'No tienes permiso para exportar esto' using errcode = '42501';
  end if;
  if pg_column_size(p_data) > 4096 then
    raise exception 'El detalle de la exportación es demasiado grande' using errcode = '22023';
  end if;
  insert into public.audit_log (user_id, action, table_name, record_id, new_data)
  values (auth.uid(), 'EXPORT', left(p_table, 60), left(p_record, 120), p_data);
end;
$$;

-- ---------------------------------------------------------------- B3
create or replace function public.member_list()
returns table (id uuid, full_name text, role public.app_role, active boolean)
language sql stable security definer set search_path = public
as $$
  with me as (
    select public.has_perm('users', 'read') or public.has_perm('lottery_admin', 'read') as full
  )
  select p.id, p.full_name, case when me.full then p.role end, p.active
    from public.profiles p, me
   where auth.uid() is not null
     and (me.full or p.active or p.removed_at is not null or p.id = auth.uid()
          or exists (select 1 from public.lottery_external_sellers e where e.profile_id = p.id))
$$;
revoke execute on function public.member_list() from public, anon;
grant execute on function public.member_list() to authenticated;

-- ---------------------------------------------------------------- B5
revoke execute on function public.time_capsules_guard() from public, anon, authenticated;

-- ---------------------------------------------------------------- B8
alter policy notifications_update on public.notifications
  using (((created_by = (select auth.uid())) or (select has_perm('lottery_admin'::app_module, 'update'::app_action))))
  with check (((created_by = (select auth.uid())) or (select has_perm('lottery_admin'::app_module, 'update'::app_action))));

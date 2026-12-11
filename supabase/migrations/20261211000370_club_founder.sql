-- 4.61.0 · El impulsor del club: un superadministrador que nadie puede quitar.
--
-- profiles.is_founder marca a una sola persona (índice único). Mientras la tenga:
--   · nadie, ni otro superadministrador ni él mismo, le cambia el perfil (sigue siendo superadmin),
--     le quita el acceso ni le da de baja (remove_member toca primero su foto y aquí se para todo);
--   · solo él cambia su nombre, teléfono y foto.
-- La marca solo se pone o se quita con la clave de servicio (SQL Editor): desde la app no se puede.
-- club_founder() dice quién es, para enseñar su insignia a todo el equipo.

alter table public.profiles add column if not exists is_founder boolean not null default false;

create unique index if not exists profiles_one_founder on public.profiles ((true)) where is_founder;

create or replace function public.guard_founder()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  -- Con la clave de servicio (SQL Editor, tareas del servidor) no hay sesión: se deja hacer
  if auth.uid() is null then
    return new;
  end if;
  if new.is_founder is distinct from old.is_founder then
    raise exception 'La insignia de impulsor del club no se cambia desde la app' using errcode = '42501';
  end if;
  if not old.is_founder then
    return new;
  end if;
  if new.role is distinct from old.role or new.custom_role_id is distinct from old.custom_role_id
     or new.active is distinct from old.active or new.removed_at is distinct from old.removed_at then
    raise exception 'Al impulsor del club no se le puede quitar de superadministrador, ni el acceso, ni dar de baja' using errcode = '42501';
  end if;
  if auth.uid() is distinct from old.id
     and (new.full_name is distinct from old.full_name or new.phone is distinct from old.phone
          or new.avatar_url is distinct from old.avatar_url) then
    raise exception 'Solo el impulsor del club cambia sus propios datos' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_founder() from public, anon, authenticated;

drop trigger if exists profiles_founder_guard on public.profiles;
create trigger profiles_founder_guard before update on public.profiles
  for each row execute function public.guard_founder();

-- Tampoco se le cambian permisos a medida (como superadmin no le afectan, pero así no queda nada raro)
create or replace function public.guard_founder_permissions()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
begin
  if auth.uid() is not null and auth.uid() is distinct from v_uid
     and exists (select 1 from public.profiles where id = v_uid and is_founder) then
    raise exception 'Al impulsor del club no se le cambian los permisos' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function public.guard_founder_permissions() from public, anon, authenticated;

drop trigger if exists user_permissions_founder_guard on public.user_permissions;
create trigger user_permissions_founder_guard before insert or update or delete on public.user_permissions
  for each row execute function public.guard_founder_permissions();

-- Quién es el impulsor (para la insignia). Solo con sesión.
create or replace function public.club_founder()
returns uuid
language sql stable security definer set search_path = public
as $$
  select id from public.profiles where is_founder and auth.uid() is not null limit 1
$$;
revoke all on function public.club_founder() from public, anon;
grant execute on function public.club_founder() to authenticated;

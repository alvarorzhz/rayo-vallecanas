-- 4.69.0 · Más estadísticas de uso (Gestión → Uso, solo el superadministrador).
--
-- · usage_hourly: cuántas pantallas se abren cada hora (hora de Madrid) de cada día. Sin persona: solo el contador,
--   para el mapa «a qué horas entra el equipo». La rellena track_usage() a la vez que usage_daily (no cuentan los
--   botones, que empiezan por «b_»). Se guarda un año, como usage_daily.
-- · push_opens: quién ha abierto cada aviso (una fila por aviso y persona, la primera vez). La escribe
--   push_opened(), que llama el service worker al tocar el aviso. Se va con el aviso (push_log guarda 90 días).
--   push_log se apunta ahora antes de mandar el aviso y después se pone a cuántos dispositivos y personas llegó
--   (columna nueva reached).
-- · usage_weeks(): días que ha entrado cada persona cada semana (lunes a domingo) del último año, para ver quién se
--   descuelga y quién es nuevo. Security invoker: solo devuelve algo al superadministrador (RLS de usage_daily).

create table if not exists public.usage_hourly (
  day   date not null,
  hour  smallint not null check (hour between 0 and 23),
  hits  integer not null default 1 check (hits > 0),
  primary key (day, hour)
);
alter table public.usage_hourly enable row level security;
drop policy if exists usage_hourly_select on public.usage_hourly;
create policy usage_hourly_select on public.usage_hourly for select to authenticated
  using ((select public.is_superadmin()));
revoke insert, update, delete on public.usage_hourly from anon, authenticated;
grant select on public.usage_hourly to authenticated;

-- El aviso se apunta antes de salir (para llevar su número) y luego se pone a cuántos dispositivos y a cuántas
-- personas llegó (reached: las que tenían los avisos activados; las demás no podían abrirlo)
alter table public.push_log add column if not exists reached integer;
grant update (devices, reached) on public.push_log to service_role;

create table if not exists public.push_opens (
  log_id     bigint not null references public.push_log (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  opened_at  timestamptz not null default now(),
  primary key (log_id, user_id)
);
create index if not exists push_opens_user_idx on public.push_opens (user_id);
alter table public.push_opens enable row level security;
drop policy if exists push_opens_select on public.push_opens;
create policy push_opens_select on public.push_opens for select to authenticated
  using ((select public.is_superadmin()));
revoke insert, update, delete on public.push_opens from anon, authenticated;
grant select on public.push_opens to authenticated;

create or replace function public.track_usage(p_area text, p_device text default null, p_installed boolean default null)
returns void
language plpgsql volatile security definer set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_now  timestamp := now() at time zone 'Europe/Madrid';
  v_day  date := v_now::date;
  v_hour smallint := extract(hour from v_now)::smallint;
begin
  if v_uid is null or p_area is null or p_area !~ '^[a-z_]{1,32}$' then
    return;
  end if;
  begin
    insert into public.usage_daily as u (day, user_id, area, hits) values (v_day, v_uid, p_area, 1)
    on conflict (day, user_id, area) do update set hits = u.hits + 1 where u.hits < 500;

    -- 4.69.0 · Contador por hora, sin persona (los botones no cuentan)
    if p_area !~ '^b_' then
      insert into public.usage_hourly as h (day, hour, hits) values (v_day, v_hour, 1)
      on conflict (day, hour) do update set hits = h.hits + 1;
    end if;

    if p_device in ('movil', 'tablet', 'ordenador') or p_installed is not null then
      insert into public.user_activity as a (user_id, last_seen_at, device, installed)
        values (v_uid, now(), case when p_device in ('movil', 'tablet', 'ordenador') then p_device end, p_installed)
      on conflict (user_id) do update set
        device = coalesce(excluded.device, a.device),
        installed = coalesce(excluded.installed, a.installed)
        where a.device is distinct from coalesce(excluded.device, a.device)
           or a.installed is distinct from coalesce(excluded.installed, a.installed);
    end if;

    -- Limpieza: de vez en cuando, fuera lo de hace más de un año
    if random() < 0.01 then
      delete from public.usage_daily where day < v_day - 366;
      delete from public.usage_hourly where day < v_day - 366;
    end if;
  exception when others then
    null;  -- apuntar el uso nunca debe impedir usar la app
  end;
end;
$$;
revoke execute on function public.track_usage(text, text, boolean) from public, anon;
grant execute on function public.track_usage(text, text, boolean) to authenticated;

create or replace function public.push_opened(p_log bigint)
returns void
language plpgsql volatile security definer set search_path = public
as $$
begin
  if auth.uid() is null or p_log is null then
    return;
  end if;
  insert into public.push_opens (log_id, user_id)
  select l.id, auth.uid() from public.push_log l where l.id = p_log
  on conflict do nothing;
exception when others then
  null;  -- contar la apertura nunca debe impedir abrir la app
end;
$$;
revoke execute on function public.push_opened(bigint) from public, anon;
grant execute on function public.push_opened(bigint) to authenticated;

create or replace function public.usage_weeks()
returns table (user_id uuid, week date, days int)
language sql stable security invoker set search_path = public
as $$
  select u.user_id, date_trunc('week', u.day)::date as week, count(distinct u.day)::int as days
  from public.usage_daily u
  where u.area !~ '^b_'
  group by 1, 2
  order by 2, 1
$$;
revoke execute on function public.usage_weeks() from public, anon;
grant execute on function public.usage_weeks() to authenticated;

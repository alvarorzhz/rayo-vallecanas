-- =====================================================================
-- v5.35.0 · El tiempo que hizo en cada partido
-- · match_weather: una fila por partido jugado con la temperatura, la lluvia, el viento y el cielo a esa hora en Salamanca.
--   De ahí salen los datos de Estadísticas («Con lluvia no hemos perdido nunca») y el tiempo en la ficha del partido.
-- · La escribe solo el servidor (tarea «Liga al día y resultados», con datos de Open-Meteo). La lee quien puede ver Partidos.
-- =====================================================================

create table if not exists public.match_weather (
  match_id uuid primary key references public.matches(id) on delete cascade,
  -- Día y hora del partido (de Madrid) con los que se pidió: si luego se corrige la hora, se vuelve a pedir
  match_at timestamp not null,
  temp     smallint not null,
  rain_mm  numeric(5,1) not null default 0 check (rain_mm >= 0),
  wind     smallint not null default 0 check (wind >= 0),
  -- Código WMO del cielo
  code     smallint not null check (code between 0 and 99),
  night    boolean not null default false,
  saved_at timestamptz not null default now()
);
alter table public.match_weather enable row level security;
drop policy if exists match_weather_select on public.match_weather;
create policy match_weather_select on public.match_weather for select to authenticated
  using ((select public.has_perm('matches'::public.app_module, 'read'::public.app_action)));
revoke all on public.match_weather from anon, authenticated;
grant select on public.match_weather to authenticated;
grant select, insert, update, delete on public.match_weather to service_role;

-- =====================================================================
-- 4.39.0 · Panel de salud: registro de las tareas automáticas.
--
-- Cada vez que Vercel lanza una tarea (cumpleaños, convocatorias, liga,
-- fichajes, resultado, MVP, cápsula, copia), o el superadministrador la
-- lanza a mano desde Gestión → Salud, el servidor apunta aquí cuándo
-- empezó, cuánto tardó, si fue bien y un resumen corto de lo que hizo.
-- Solo lo ve el superadministrador; solo escribe el servidor (clave de
-- servicio). Se guardan 60 días (el propio servidor borra lo viejo).
-- =====================================================================

create table if not exists public.cron_runs (
  id          bigint generated always as identity primary key,
  job         text not null check (job ~ '^[a-z-]{2,30}$'),
  started_at  timestamptz not null default now(),
  ms          integer not null default 0 check (ms >= 0),
  ok          boolean not null,
  detail      text check (char_length(detail) <= 400),
  manual_by   uuid references public.profiles (id) on delete set null
);
create index if not exists cron_runs_job_idx on public.cron_runs (job, started_at desc);

alter table public.cron_runs enable row level security;
drop policy if exists cron_runs_select on public.cron_runs;
create policy cron_runs_select on public.cron_runs for select to authenticated
  using (public.is_superadmin());
revoke all on public.cron_runs from anon;
revoke insert, update, delete, truncate on public.cron_runs from authenticated;
grant select on public.cron_runs to authenticated;

-- =====================================================================
-- v5.32.0 · La clasificación de cada liga, guardada en la app
-- · league_tables: la última clasificación leída de futormes de cada competición (una fila por liga), con su calendario.
--   Antes solo se leía en directo: si la liga quitaba de su web una competición antigua, su tabla se perdía.
-- · La escribe solo el servidor al leer la web de la liga. La lee quien puede ver Partidos.
-- =====================================================================

create table if not exists public.league_tables (
  competition text primary key references public.league_competitions(competition) on delete cascade,
  data        jsonb not null check (coalesce(jsonb_typeof(data -> 'rows'), '') = 'array'),
  saved_at    timestamptz not null default now()
);
alter table public.league_tables enable row level security;
drop policy if exists league_tables_select on public.league_tables;
create policy league_tables_select on public.league_tables for select to authenticated
  using ((select public.has_perm('matches'::public.app_module, 'read'::public.app_action)));
revoke all on public.league_tables from anon, authenticated;
grant select on public.league_tables to authenticated;
grant select, insert, update, delete on public.league_tables to service_role;

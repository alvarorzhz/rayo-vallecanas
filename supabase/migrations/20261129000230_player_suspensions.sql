-- =====================================================================
-- v4.38.1 · Sanciones del comité apuntadas a mano
-- La web de la liga ya no publica las sanciones, así que un gestor o el
-- superadministrador las apunta en la ficha del jugador: cuántos partidos y
-- por qué. La app descuenta sola los partidos oficiales (liga y copa) que se
-- juegan después de apuntarla; cuando los cumple, deja de salir.
-- La ven todos los que ven la plantilla; solo gestores y superadmin la tocan
-- (por perfil, no por permiso: así lo pidió Alvaro).
-- =====================================================================

create table if not exists public.player_suspensions (
  id          uuid primary key default gen_random_uuid(),
  player_id   uuid not null references public.players(id) on delete cascade,
  matches     int not null check (matches between 1 and 20),
  reason      text check (char_length(reason) <= 200),
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists player_suspensions_player_idx on public.player_suspensions (player_id, created_at desc);

create or replace function public.is_manager_role()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select role in ('superadmin', 'admin') from public.profiles where id = auth.uid() and active), false)
$$;
revoke execute on function public.is_manager_role() from public, anon;
grant execute on function public.is_manager_role() to authenticated;

alter table public.player_suspensions enable row level security;
drop policy if exists player_suspensions_select on public.player_suspensions;
create policy player_suspensions_select on public.player_suspensions for select to authenticated
  using ((select public.has_perm('squad', 'read')));
drop policy if exists player_suspensions_write on public.player_suspensions;
create policy player_suspensions_write on public.player_suspensions for all to authenticated
  using ((select public.is_manager_role())) with check ((select public.is_manager_role()));

drop trigger if exists audit_player_suspensions on public.player_suspensions;
create trigger audit_player_suspensions after insert or update or delete on public.player_suspensions
  for each row execute function public.audit_trigger();

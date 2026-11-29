-- =====================================================================
-- v4.33.0 · Cumpleaños con más fiesta
-- · Dedicatorias: al felicitar se puede dejar una frase corta (como mucho
--   140 letras). Se puede cambiar o borrar el mismo día; quitar la
--   felicitación la borra con ella.
-- · birthday_wishers devuelve también la frase (cambia lo que devuelve, por
--   eso se borra y se vuelve a crear).
-- · Don Rayo felicita: la felicitación del presidente (texto de la IA y su
--   voz) se guarda una vez por jugador y año en birthday_greetings. La
--   escribe solo el servidor; la lee quien ve la plantilla.
-- =====================================================================

-- Dedicatorias
alter table public.birthday_wishes
  add column if not exists message text check (message is null or length(btrim(message)) between 1 and 140);

drop policy if exists birthday_wishes_update on public.birthday_wishes;
create policy birthday_wishes_update on public.birthday_wishes for update to authenticated
  using ((user_id = (select auth.uid())))
  with check (((user_id = (select auth.uid())) and public.has_perm('squad'::app_module, 'read'::app_action)));
grant update (message) on public.birthday_wishes to authenticated;

drop function if exists public.birthday_wishers(uuid[], int);
create function public.birthday_wishers(p_players uuid[], p_year int)
returns table (player_id uuid, user_id uuid, first_name text, created_at timestamptz, message text)
language sql stable security definer set search_path = public as $$
  select w.player_id, w.user_id, split_part(p.full_name, ' ', 1), w.created_at, w.message
    from public.birthday_wishes w
    join public.profiles p on p.id = w.user_id
   where w.player_id = any (p_players) and w.year = p_year
     and auth.uid() is not null and public.has_perm('squad', 'read')
   order by w.created_at;
$$;
revoke all on function public.birthday_wishers(uuid[], int) from public, anon;
grant execute on function public.birthday_wishers(uuid[], int) to authenticated;

-- La felicitación de Don Rayo
create table if not exists public.birthday_greetings (
  player_id   uuid not null references public.players (id) on delete cascade,
  year        smallint not null check (year between 2024 and 2200),
  text        text check (text is null or length(text) between 20 and 800),
  audio_url   text check (audio_url is null or length(audio_url) <= 500),
  cues        jsonb,
  -- Cuándo se intentó por última vez (para no pedírsela a la IA dos veces a la vez)
  tried_at    timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  primary key (player_id, year)
);

alter table public.birthday_greetings enable row level security;
drop policy if exists birthday_greetings_select on public.birthday_greetings;
create policy birthday_greetings_select on public.birthday_greetings for select to authenticated
  using (public.has_perm('squad', 'read'));
grant select on public.birthday_greetings to authenticated;

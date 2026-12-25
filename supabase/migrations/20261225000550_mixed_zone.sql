-- =====================================================================
-- v5.42.0 · La Voz del Rayo: zona mixta
-- · Al guardar el acta por primera vez, la app hace una pregunta a dos o
--   tres de los que jugaron (los elige el servidor con la clave de servicio).
--   La redacción puede preguntar a más o retirar una pregunta sin contestar.
-- · El jugador contesta en 140 letras o dice que hoy no habla. Puede cambiarlo
--   hasta que se cierra (closes_at).
-- · Lo contestado sale en la crónica de ese partido, dentro de la app. La
--   redacción puede quitarlo, pero nadie puede cambiar las palabras de otro.
-- · Para que una respuesta salga también en la web, la tiene que pasar un
--   superadministrador (igual que las noticias públicas).
-- =====================================================================

create table public.mixed_zone (
  id           uuid primary key default gen_random_uuid(),
  match_id     uuid not null references public.matches (id) on delete cascade,
  player_id    uuid not null references public.players (id) on delete cascade,
  question     text not null check (length(btrim(question)) between 3 and 160),
  answer       text check (length(answer) between 1 and 140),
  status       text not null default 'pending' check (status in ('pending', 'answered', 'declined')),
  hidden       boolean not null default false,
  web          boolean not null default false,
  asked_by     uuid references public.profiles (id) on delete set null,   -- null: la app sola
  created_at   timestamptz not null default now(),
  closes_at    timestamptz not null default now() + interval '3 days',
  answered_at  timestamptz,
  unique (match_id, player_id),
  check ((status = 'answered') = (answer is not null))
);
create index mixed_zone_player_idx on public.mixed_zone (player_id, status);

create trigger audit_mixed_zone after insert or update or delete on public.mixed_zone
  for each row execute function public.audit_trigger();

alter table public.mixed_zone enable row level security;
-- La redacción las ve todas; cada jugador, las suyas; el resto, solo lo contestado que no se ha quitado
create policy mixed_zone_select on public.mixed_zone for select to authenticated
  using ((select public.news_writer()) or public.is_my_player(player_id)
         or (status = 'answered' and not hidden and (select public.has_perm('news', 'read'))));
-- Preguntar: la redacción, y siempre sin respuesta puesta
create policy mixed_zone_insert on public.mixed_zone for insert to authenticated
  with check ((select public.news_writer()) and asked_by = (select auth.uid()) and status = 'pending' and not hidden and not web);
-- Retirar una pregunta: solo si no la ha contestado
create policy mixed_zone_delete on public.mixed_zone for delete to authenticated
  using ((select public.news_writer()) and status <> 'answered');
revoke all on public.mixed_zone from anon, authenticated;
grant select, insert, delete on public.mixed_zone to authenticated;
grant all on public.mixed_zone to service_role;

-- ---------------------------------------------------------------------
-- El jugador contesta. Sin texto: «Hoy no hablo con la prensa».
-- Si cambia lo que dijo, vuelve a hacer falta el visto bueno para la web.
-- ---------------------------------------------------------------------
create or replace function public.answer_mixed_zone(p_id uuid, p_answer text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v public.mixed_zone;
  v_text text := nullif(btrim(regexp_replace(coalesce(p_answer, ''), '\s+', ' ', 'g')), '');
begin
  select * into v from public.mixed_zone where id = p_id for update;
  if not found or not public.is_my_player(v.player_id) then
    raise exception 'Esta pregunta no es para ti' using errcode = '42501';
  end if;
  if v.closes_at <= now() then
    raise exception 'La zona mixta de este partido ya se ha cerrado';
  end if;
  if length(v_text) > 140 then
    raise exception 'La respuesta no puede pasar de 140 letras';
  end if;
  update public.mixed_zone
     set answer = v_text,
         status = case when v_text is null then 'declined' else 'answered' end,
         answered_at = now(),
         web = web and answer is not distinct from v_text
   where id = p_id;
  return case when v_text is null then 'declined' else 'answered' end;
end;
$$;
revoke all on function public.answer_mixed_zone(uuid, text) from public, anon;
grant execute on function public.answer_mixed_zone(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- La redacción quita o repone una respuesta; el superadministrador la saca a la web.
-- p_answer es lo que tenía delante: si el jugador la ha cambiado mientras, no vale.
-- ---------------------------------------------------------------------
create or replace function public.review_mixed_zone(p_id uuid, p_answer text, p_hidden boolean, p_web boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v public.mixed_zone;
begin
  if not public.news_writer() then
    raise exception 'No tienes permiso para llevar la zona mixta' using errcode = '42501';
  end if;
  select * into v from public.mixed_zone where id = p_id for update;
  if not found or v.status <> 'answered' then
    raise exception 'Aún no ha contestado';
  end if;
  if v.answer is distinct from p_answer then
    raise exception 'Ha cambiado su respuesta: léela otra vez';
  end if;
  if p_web and not p_hidden and not v.web and not public.is_superadmin() then
    raise exception 'Solo un superadministrador decide qué sale en la web' using errcode = '42501';
  end if;
  update public.mixed_zone set hidden = p_hidden, web = p_web and not p_hidden where id = p_id;
end;
$$;
revoke all on function public.review_mixed_zone(uuid, text, boolean, boolean) from public, anon;
grant execute on function public.review_mixed_zone(uuid, text, boolean, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- Para la web: las respuestas con visto bueno de las crónicas públicas.
-- Solo el nombre deportivo, la pregunta y la respuesta.
-- ---------------------------------------------------------------------
create or replace function public.news_public_zone(p_slugs text[])
returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', a.public_slug, 'name', public.player_public_name(p),
                                               'question', z.question, 'answer', z.answer) order by a.published_at desc, z.answered_at, z.id), '[]'::jsonb)
    from public.news_articles a
    join public.mixed_zone z on z.match_id = a.match_id
    join public.players p on p.id = z.player_id
   where a.public_slug = any (p_slugs[1:10]) and a.is_public and a.status = 'published' and a.kind = 'cronica'
     and z.status = 'answered' and z.web and not z.hidden;
$$;
revoke all on function public.news_public_zone(text[]) from public;
grant execute on function public.news_public_zone(text[]) to anon, authenticated;

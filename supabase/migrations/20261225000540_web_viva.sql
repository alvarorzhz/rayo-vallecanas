-- =====================================================================
-- v5.40.0 · La web del club con más vida y «Juega con nosotros»
-- · club_public(): además del próximo partido y del resultado de las últimas 24 horas, los cinco últimos resultados
--   (recent) y quien más goles lleva esta temporada (scorers). Del goleador, solo el mote, el dorsal y los goles:
--   quien no tiene mote no sale, para no publicar nunca un nombre ni un apellido.
-- · web_messages: lo que escribe la gente en /club/juega (probar, amistoso o patrocinar). Solo lo ven, lo marcan y lo
--   borran quienes pueden editar usuarios. A los 3 meses deja de verse y se borra solo.
-- · send_web_message(): la única forma de escribir ahí, con sus topes. La llama el servidor con la clave de servicio.
-- =====================================================================

create or replace function public.club_public()
returns jsonb
language sql stable security definer set search_path = public
as $$
  with m as (
    select x.status, x.match_date, x.kickoff,
           -- Sin hora puesta se cuenta desde las 12:00, como en la app (kickoffDate)
           (x.match_date + coalesce(x.kickoff, time '12:00')) at time zone 'Europe/Madrid' as starts,
           jsonb_build_object(
             'match_date', x.match_date, 'kickoff', x.kickoff, 'is_home', x.is_home, 'competition', x.competition, 'round', x.round,
             'venue', x.venue, 'maps_url', x.maps_url, 'status', x.status, 'goals_for', x.goals_for, 'goals_against', x.goals_against,
             'rival', jsonb_build_object('name', r.name, 'short_name', r.short_name, 'crest_url', r.crest_url, 'color', r.color)) as card
    from public.matches x join public.rivals r on r.id = x.rival_id
    where x.status in ('scheduled', 'played')
  ), s as (
    select max(season) as season from public.matches where status <> 'cancelled'
  ), g as (
    -- Los mismos goles que en Plantilla. Con uno solo todavía no hay goleador; si empatan, salen todos
    select nullif(btrim(p.nickname), '') as nickname, f.number, f.goals, rank() over (order by f.goals desc) as pos
    from public.squad_members_full f join public.players p on p.id = f.player_id
    where f.season = (select season from s) and f.status <> 'left' and f.goals >= 2
  )
  select jsonb_build_object(
    'next', (select card from m
             where status = 'scheduled' and match_date >= (now() at time zone 'Europe/Madrid')::date
             order by match_date, kickoff nulls last limit 1),
    -- 2 horas de partido + 24 de portada (lo mismo que el post partido de Inicio)
    'last', (select card from m
             where status = 'played' and match_date <= (now() at time zone 'Europe/Madrid')::date and now() < starts + interval '26 hours'
             order by starts desc limit 1),
    -- Del más antiguo al más reciente, como se lee una racha
    'recent', coalesce((select jsonb_agg(t.card order by t.starts) from (
             select card, starts from m
             where status = 'played' and match_date <= (now() at time zone 'Europe/Madrid')::date
             order by starts desc limit 5) t), '[]'::jsonb),
    'scorers', coalesce((select jsonb_agg(jsonb_build_object('nickname', nickname, 'number', number, 'goals', goals) order by number nulls last, nickname)
             from g where pos = 1 and nickname is not null), '[]'::jsonb));
$$;
revoke execute on function public.club_public() from public;
grant execute on function public.club_public() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- Mensajes de la web
-- ---------------------------------------------------------------------
create table if not exists public.web_messages (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('probar', 'amistoso', 'patrocinar')),
  name        text not null check (char_length(name) between 2 and 60),
  -- Un teléfono (con prefijo y solo cifras) o un email
  contact     text not null check (char_length(contact) between 6 and 120),
  position    text check (position in ('portero', 'defensa', 'medio', 'delantero')),
  -- El equipo que pide el amistoso o el negocio que quiere patrocinar
  org         text check (char_length(org) <= 80),
  proposal    text check (char_length(proposal) <= 160),
  message     text check (char_length(message) <= 600),
  -- Huella de la conexión, solo para el tope de envíos: no se puede leer desde la app y se borra al día siguiente
  ip_hash     text check (char_length(ip_hash) <= 64),
  created_at  timestamptz not null default now(),
  answered_at timestamptz,
  answered_by uuid references public.profiles(id) on delete set null
);
create index if not exists web_messages_created_idx on public.web_messages (created_at desc);
alter table public.web_messages enable row level security;

drop policy if exists web_messages_select on public.web_messages;
create policy web_messages_select on public.web_messages for select to authenticated
  using ((select public.has_perm('users', 'update')) and created_at > now() - interval '3 months');
drop policy if exists web_messages_delete on public.web_messages;
create policy web_messages_delete on public.web_messages for delete to authenticated
  using ((select public.has_perm('users', 'update')));

revoke all on public.web_messages from anon, authenticated;
grant select (id, kind, name, contact, position, org, proposal, message, created_at, answered_at, answered_by) on public.web_messages to authenticated;
grant delete on public.web_messages to authenticated;
grant select, insert, update, delete on public.web_messages to service_role;

-- Borra lo de hace más de 3 meses y las huellas de conexión que ya no hacen falta (cada mañana y con cada mensaje nuevo)
create or replace function public.purge_web_messages()
returns void
language sql volatile security definer set search_path = public
as $$
  delete from public.web_messages where created_at <= now() - interval '3 months';
  update public.web_messages set ip_hash = null where ip_hash is not null and created_at <= now() - interval '1 hour';
$$;
revoke execute on function public.purge_web_messages() from public, anon, authenticated;
grant execute on function public.purge_web_messages() to service_role;

-- Guarda un mensaje: 'ok', 'repeat' (el mismo contacto ya ha escrito para lo mismo hace menos de 10 minutos) o
-- 'busy' (3 por conexión y hora, 10 entre todos por hora o 40 al día)
create or replace function public.send_web_message(p_kind text, p_name text, p_contact text, p_position text, p_org text, p_proposal text, p_message text, p_ip_hash text)
returns text
language plpgsql volatile security definer set search_path = public
as $$
begin
  -- De uno en uno: así los topes se cumplen aunque lleguen muchos a la vez
  perform pg_advisory_xact_lock(hashtext('web_messages'));
  perform public.purge_web_messages();
  if p_ip_hash is not null and (select count(*) from public.web_messages where ip_hash = p_ip_hash) >= 3 then
    return 'busy';
  end if;
  if exists (select 1 from public.web_messages where contact = p_contact and kind = p_kind and created_at > now() - interval '10 minutes') then
    return 'repeat';
  end if;
  if (select count(*) from public.web_messages where created_at > now() - interval '1 hour') >= 10
     or (select count(*) from public.web_messages where created_at > now() - interval '1 day') >= 40 then
    return 'busy';
  end if;
  insert into public.web_messages (kind, name, contact, position, org, proposal, message, ip_hash)
    values (p_kind, p_name, p_contact, p_position, p_org, p_proposal, p_message, p_ip_hash);
  return 'ok';
end;
$$;
revoke execute on function public.send_web_message(text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.send_web_message(text, text, text, text, text, text, text, text) to service_role;

-- «Contestado» (y deshacerlo): queda apuntado quién
create or replace function public.answer_web_message(p_id uuid, p_done boolean)
returns void
language plpgsql volatile security definer set search_path = public
as $$
begin
  if not public.has_perm('users', 'update') then
    raise exception 'No tienes permiso para gestionar los mensajes de la web';
  end if;
  update public.web_messages
     set answered_at = case when p_done then now() end, answered_by = case when p_done then auth.uid() end
   where id = p_id;
  if not found then
    raise exception 'Ese mensaje ya no está';
  end if;
end;
$$;
revoke execute on function public.answer_web_message(uuid, boolean) from public, anon;
grant execute on function public.answer_web_message(uuid, boolean) to authenticated;

-- Las visitas de la página nueva también se cuentan
create or replace function public.track_web_visit(p_page text, p_source text, p_device text, p_entry boolean, p_new boolean)
returns void
language plpgsql volatile security definer set search_path = public
as $$
declare
  v_day    date := (now() at time zone 'Europe/Madrid')::date;
  v_source text := p_source;
begin
  if p_page is null or p_source is null or p_source !~ '^[a-z0-9._-]{1,60}$'
     or p_device is null or p_device not in ('movil', 'tablet', 'ordenador') then
    return;
  end if;
  -- Las páginas de la web o una noticia pública de verdad: nada de direcciones inventadas
  if p_page not in ('club', 'partidos', 'clasificacion', 'juega', 'la_voz')
     and not exists (select 1 from public.news_articles a where a.public_slug = p_page and a.is_public and a.status = 'published') then
    return;
  end if;
  -- Tope de webs distintas al día, por si alguien se dedica a inventarlas
  if strpos(v_source, '.') > 0
     and not exists (select 1 from public.web_visits w where w.day = v_day and w.source = v_source)
     and (select count(distinct w.source) from public.web_visits w where w.day = v_day) >= 40 then
    v_source := 'otras';
  end if;

  insert into public.web_visits as w (day, page, source, device, views, visits, people)
    values (v_day, p_page, v_source, p_device, 1, coalesce(p_entry, false)::int, coalesce(p_new, false)::int)
  on conflict (day, page, source, device) do update
    set views = w.views + 1, visits = w.visits + excluded.visits, people = w.people + excluded.people;

  -- Limpieza: de vez en cuando, fuera lo de hace más de un año
  if random() < 0.01 then
    delete from public.web_visits where day < v_day - 366;
  end if;
end;
$$;
revoke execute on function public.track_web_visit(text, text, text, boolean, boolean) from public, anon, authenticated;
grant execute on function public.track_web_visit(text, text, text, boolean, boolean) to service_role;

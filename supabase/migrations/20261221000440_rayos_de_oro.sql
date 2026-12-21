-- =====================================================================
-- v5.4.0 · Gala «Rayos de Oro» de fin de año
-- · gala_editions: una gala por año, con cuándo se cierra la votación y cuándo se abre la gala.
-- · gala_votes: siete premios, un voto por persona y premio, con una frase opcional. Votan todos los
--   usuarios activos, nunca a sí mismos, y se puede cambiar hasta el cierre.
-- · SECRETO: cada uno solo lee sus votos. Nadie más, tampoco gestores ni superadministradores desde la
--   app, ni antes ni después de la gala. Al abrirse, gala_results() da finalistas y ganadores SIN
--   número de votos y, como mucho, una frase por ganador sin decir de quién es.
-- · El superadministrador revisa las frases (sin autor) y quita las que no deban salir.
-- · gala_scripts: lo que dice Don Rayo y los premios de las cifras. Se prepara con la votación ya
--   cerrada y no se puede leer hasta que se abre la gala.
-- · gala_people(): quién participa más en la app y quién pone las notas medias más altas y más bajas. Solo
--   da esos nombres y su cifra, con la misma llave que los resultados: nunca una nota suelta ni la lista.
-- · El golazo se guarda como «partido + goleador + su gol número N de ese partido»: al volver a guardar
--   un acta los goles se crean de nuevo y su identificador cambia.
-- =====================================================================

create table if not exists public.gala_editions (
  year           smallint primary key check (year between 2026 and 2100),
  season         text not null check (season ~ '^\d{4}/\d{2}$'),   -- plantilla de la que salen los candidatos
  closes_at      timestamptz not null,                              -- fin de la votación
  opens_at       timestamptz not null,                              -- se abre la gala
  announced      boolean not null default false,                    -- ya se avisó de que se puede votar
  reminded       boolean not null default false,                    -- ya se recordó a quien le faltaba votar
  review_asked   boolean not null default false,                    -- ya se pidió revisar las frases
  opened         boolean not null default false,                    -- ya se avisó de que empieza la gala
  created_at     timestamptz not null default now(),
  check (opens_at > closes_at)
);

create table if not exists public.gala_votes (
  id             uuid primary key default gen_random_uuid(),
  year           smallint not null references public.gala_editions (year) on delete cascade,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  award          text not null check (award in ('golazo', 'fallo', 'tercer_tiempo', 'despertador', 'companero', 'revelacion', 'rayo_oro')),
  player_id      uuid not null references public.players (id) on delete cascade,
  match_id       uuid references public.matches (id) on delete cascade,
  nth            smallint check (nth between 1 and 99),
  reason         text check (length(reason) between 1 and 140),
  reason_hidden  boolean not null default false,
  voted_at       timestamptz not null default now(),
  unique (year, user_id, award),
  check ((award = 'golazo') = (match_id is not null)),
  check ((match_id is null) = (nth is null))
);
create index if not exists gala_votes_user_idx on public.gala_votes (user_id);
create index if not exists gala_votes_player_idx on public.gala_votes (player_id);
create index if not exists gala_votes_match_idx on public.gala_votes (match_id);

create table if not exists public.gala_scripts (
  year           smallint primary key references public.gala_editions (year) on delete cascade,
  lines          jsonb not null default '{}'::jsonb,   -- bienvenida, una línea por premio y discurso
  numbers        jsonb not null default '[]'::jsonb,   -- premios de las cifras, congelados
  welcome_url    text,
  welcome_cues   jsonb,
  closing_url    text,
  closing_cues   jsonb,
  tried_at       timestamptz not null default now()
);

create or replace function public.gala_is_open(p_year int)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.gala_editions where year = p_year and opens_at <= now());
$$;
revoke execute on function public.gala_is_open(int) from public, anon;
grant execute on function public.gala_is_open(int) to authenticated, service_role;

alter table public.gala_editions enable row level security;
alter table public.gala_votes enable row level security;
alter table public.gala_scripts enable row level security;

drop policy if exists gala_editions_select on public.gala_editions;
create policy gala_editions_select on public.gala_editions for select to authenticated using (true);
drop policy if exists gala_votes_select on public.gala_votes;
create policy gala_votes_select on public.gala_votes for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists gala_scripts_select on public.gala_scripts;
create policy gala_scripts_select on public.gala_scripts for select to authenticated using (public.gala_is_open(year));

-- Solo se escribe con las funciones de abajo o desde el servidor
revoke all on public.gala_editions, public.gala_votes, public.gala_scripts from anon, authenticated;
grant select on public.gala_editions, public.gala_votes, public.gala_scripts to authenticated;
grant all on public.gala_editions, public.gala_votes, public.gala_scripts to service_role;

-- Votar un premio (o cambiar el voto). En el golazo, además, qué gol.
create or replace function public.gala_vote(p_year int, p_award text, p_player uuid, p_match uuid default null, p_nth int default null, p_reason text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ed public.gala_editions;
  v_owner uuid;
  v_reason text := nullif(trim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), '');
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid and active) then
    raise exception 'No tienes permiso para votar' using errcode = '42501';
  end if;
  select * into v_ed from public.gala_editions where year = p_year;
  if not found then
    raise exception 'No hay gala ese año' using errcode = 'P0002';
  end if;
  if v_ed.closes_at <= now() then
    raise exception 'La votación ya está cerrada' using errcode = '42501';
  end if;
  if length(v_reason) > 140 then
    raise exception 'La frase puede tener como mucho 140 letras' using errcode = '22023';
  end if;
  select user_id into v_owner from public.players where id = p_player;
  if not found then
    raise exception 'Ese jugador no existe' using errcode = '22023';
  end if;
  if v_owner = v_uid then
    raise exception 'No puedes votarte a ti mismo' using errcode = '42501';
  end if;
  if p_award = 'golazo' then
    if p_match is null or p_nth is null or p_nth < 1 or p_nth > (
      select count(*) from public.match_goals g join public.matches m on m.id = g.match_id
       where g.match_id = p_match and g.scorer_id = p_player and m.status = 'played'
         and extract(year from m.match_date) = p_year) then
      raise exception 'Ese gol no está en las actas de este año' using errcode = '22023';
    end if;
  else
    if p_match is not null or p_nth is not null then
      raise exception 'Voto no válido' using errcode = '22023';
    end if;
    if not exists (select 1 from public.squad_members where player_id = p_player and season = v_ed.season and status <> 'left') then
      raise exception 'Ese jugador no está en la plantilla' using errcode = '22023';
    end if;
  end if;
  insert into public.gala_votes as v (year, user_id, award, player_id, match_id, nth, reason)
  values (p_year, v_uid, p_award, p_player, p_match, p_nth, v_reason)
  on conflict (year, user_id, award) do update
    set player_id = excluded.player_id, match_id = excluded.match_id, nth = excluded.nth, voted_at = now(),
        -- Una frase quitada sigue quitada mientras no la cambie; si la cambia, se vuelve a revisar
        reason_hidden = v.reason_hidden and v.reason is not distinct from excluded.reason,
        reason = excluded.reason;
end;
$$;
revoke execute on function public.gala_vote(int, text, uuid, uuid, int, text) from public, anon;
grant execute on function public.gala_vote(int, text, uuid, uuid, int, text) to authenticated;

-- Cuántas personas han votado ya algún premio (solo el número)
create or replace function public.gala_voters(p_year int)
returns int
language sql stable security definer set search_path = public
as $$
  select count(distinct user_id)::int from public.gala_votes where year = p_year;
$$;
revoke execute on function public.gala_voters(int) from public, anon;
grant execute on function public.gala_voters(int) to authenticated, service_role;

-- Finalistas (los 3 más votados) y ganadores (todos los empatados arriba) de cada premio, sin recuento.
-- Para todos, con la gala abierta; para el servidor (Don Rayo prepara el guion), con la votación cerrada.
create or replace function public.gala_results(p_year int)
returns table (award text, player_id uuid, match_id uuid, nth smallint, winner boolean, reason text)
language sql stable security definer set search_path = public
as $$
  with allowed as (
    select 1 from public.gala_editions e
     where e.year = p_year
       and (e.opens_at <= now() or (e.closes_at <= now() and coalesce(auth.role(), '') = 'service_role'))
  ), tally as (
    select v.award, v.player_id, v.match_id, v.nth, count(*) as n
      from public.gala_votes v
     where v.year = p_year and exists (select 1 from allowed)
     group by v.award, v.player_id, v.match_id, v.nth
  ), ranked as (
    select t.*, rank() over (partition by t.award order by t.n desc) as pos,
           row_number() over (partition by t.award order by t.n desc, md5(t.player_id::text || t.award || coalesce(t.match_id::text, '') || coalesce(t.nth, 0)::text)) as rn
      from tally t
  )
  select r.award, r.player_id, r.match_id, r.nth, r.pos = 1,
         case when r.pos = 1 then (
           select v.reason from public.gala_votes v
            where v.year = p_year and v.award = r.award and v.player_id = r.player_id
              and v.match_id is not distinct from r.match_id and v.nth is not distinct from r.nth
              and v.reason is not null and not v.reason_hidden
            order by md5(v.id::text) limit 1) end
    from ranked r
   where r.pos = 1 or r.rn <= 3
   -- En un orden que no da pistas de quién va primero
   order by r.award, md5(r.award || r.player_id::text || coalesce(r.nth, 0)::text);
$$;
revoke execute on function public.gala_results(int) from public, anon;
grant execute on function public.gala_results(int) to authenticated, service_role;

-- Premios de la app: el que más participa y los que ponen la nota media más alta y más baja del año.
-- · Participar: contestar a tu convocatoria, votar el MVP, poner notas (cuenta 1 por partido), la porra, las
--   votaciones, reaccionar en La Voz, felicitar un cumple y contestar una entrevista. No mira qué pantallas se abren.
-- · Notas: las de partidos cerrados que no son amistosos, de quien ha puntuado al menos en 3 partidos. Si todos
--   ponen la misma media, no hay premio.
create or replace function public.gala_people(p_year int)
returns table (award text, player_id uuid, name text, value numeric)
language sql stable security definer set search_path = public
as $$
  with ed as (
    select e.year, make_timestamptz(e.year, 1, 1, 0, 0, 0, 'Europe/Madrid') as since, e.closes_at as until
      from public.gala_editions e
     where e.year = p_year
       and (e.opens_at <= now() or (e.closes_at <= now() and coalesce(auth.role(), '') = 'service_role'))
  ), acts as (
    select c.replied_by as user_id, c.replied_at as at from public.match_callups c
      join public.players p on p.id = c.player_id and p.user_id = c.replied_by where c.reply <> 'pending'
    union all select voter_id, voted_at from public.mvp_votes
    union all select voter_id, min(rated_at) from public.player_ratings group by voter_id, match_id
    union all select user_id, created_at from public.match_predictions
    union all select user_id, voted_at from public.poll_votes
    union all select user_id, created_at from public.news_reactions
    union all select user_id, created_at from public.birthday_wishes
    union all select p.user_id, i.answered_at from public.news_interviews i join public.players p on p.id = i.player_id where i.status = 'answered'
  ), active as (
    select a.user_id, count(*)::numeric as v from acts a, ed where a.at >= ed.since and a.at < ed.until group by a.user_id
  ), raters as (
    select r.voter_id as user_id, round(avg(r.score), 1) as v
      from public.player_ratings r
      join public.mvp_polls q on q.match_id = r.match_id
      join public.matches m on m.id = r.match_id
      cross join ed
     where extract(year from m.match_date) = ed.year and m.competition <> 'friendly' and (q.closed_at is not null or q.closes_at <= now())
     group by r.voter_id
    having count(distinct r.match_id) >= 3
  ), all_rows as (
    select 'participa' as award, a.user_id, a.v, a.v as pts from active a
    union all select 'notas_altas', r.user_id, r.v, r.v from raters r where (select max(v) > min(v) from raters)
    union all select 'notas_bajas', r.user_id, r.v, -r.v from raters r where (select max(v) > min(v) from raters)
  ), ranked as (
    select x.award, x.v, pr.id as user_id, pr.full_name, rank() over (partition by x.award order by x.pts desc) as pos
      from all_rows x join public.profiles pr on pr.id = x.user_id and pr.active
  )
  select k.award, p.id, split_part(k.full_name, ' ', 1), k.v
    from ranked k left join public.players p on p.user_id = k.user_id
   where k.pos = 1
   order by k.award, k.full_name;
$$;
revoke execute on function public.gala_people(int) from public, anon;
grant execute on function public.gala_people(int) to authenticated, service_role;

-- Revisar las frases: solo el superadministrador, sin decir quién la escribió ni a quién votó
create or replace function public.gala_reasons(p_year int)
returns table (id uuid, award text, reason text, hidden boolean)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_superadmin() then
    raise exception 'Solo el superadministrador revisa las frases' using errcode = '42501';
  end if;
  return query
    select v.id, v.award, v.reason, v.reason_hidden from public.gala_votes v
     where v.year = p_year and v.reason is not null
     order by v.award, md5(v.id::text);
end;
$$;
revoke execute on function public.gala_reasons(int) from public, anon;
grant execute on function public.gala_reasons(int) to authenticated;

create or replace function public.gala_reason_hide(p_id uuid, p_hidden boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_superadmin() then
    raise exception 'Solo el superadministrador revisa las frases' using errcode = '42501';
  end if;
  update public.gala_votes set reason_hidden = coalesce(p_hidden, true) where id = p_id and reason is not null;
  if not found then
    raise exception 'Esa frase ya no existe' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.gala_reason_hide(uuid, boolean) from public, anon;
grant execute on function public.gala_reason_hide(uuid, boolean) to authenticated;

-- La gala de 2026: se vota hasta el 30 a las 23:59 y se abre el 31 a las 13:00 (hora de Madrid)
insert into public.gala_editions (year, season, closes_at, opens_at)
values (2026, '2026/27', '2026-12-31 00:00:00+01', '2026-12-31 13:00:00+01')
on conflict (year) do nothing;

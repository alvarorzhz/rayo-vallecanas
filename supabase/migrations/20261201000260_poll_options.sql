-- =====================================================================
-- 4.43.0 · Votaciones con varias opciones
--
-- Además de las de sí/no, una votación puede tener de 2 a 6 opciones
-- (elegir día de la cena, equipación, premio de la gala…). Cada persona
-- elige una opción y puede cambiarla hasta el cierre.
-- · polls.options: null = sí/no (como siempre); si no, la lista de opciones.
-- · poll_votes.choice: la opción elegida (posición desde 0). En las de sí/no
--   sigue siendo `vote` (true/false). Cada voto lleva uno de los dos.
-- · Las opciones no se pueden cambiar si ya hay votos.
-- · poll_board() devuelve también las opciones, el recuento de cada una
--   (con las mismas reglas de siempre: al cerrar, en directo o para quien
--   gestiona), la opción de cada uno y la de cada votante.
-- Las votaciones que ya existen no cambian.
-- =====================================================================

create or replace function public.poll_options_ok(p text[])
returns boolean
language sql immutable set search_path = public
as $$
  select p is null or (
    coalesce(array_length(p, 1), 0) between 2 and 6
    and not exists (select 1 from unnest(p) o where o is null or length(trim(o)) not between 1 and 60)
    and (select count(distinct lower(trim(o))) from unnest(p) o) = array_length(p, 1));
$$;

alter table public.polls add column if not exists options text[];
alter table public.polls drop constraint if exists polls_options_check;
alter table public.polls add constraint polls_options_check check (public.poll_options_ok(options));

alter table public.poll_votes alter column vote drop not null;
alter table public.poll_votes add column if not exists choice smallint check (choice is null or choice between 0 and 5);
alter table public.poll_votes drop constraint if exists poll_votes_one_kind;
alter table public.poll_votes add constraint poll_votes_one_kind check ((vote is null) <> (choice is null));

-- Las opciones no cambian si ya hay votos (cambiaría lo que votó cada uno)
create or replace function public.polls_options_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.options is distinct from old.options and exists (select 1 from public.poll_votes v where v.poll_id = old.id) then
    raise exception 'Las opciones no se pueden cambiar porque ya hay votos' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.polls_options_guard() from public, anon, authenticated;
drop trigger if exists polls_options_guard on public.polls;
create trigger polls_options_guard before update of options on public.polls
  for each row execute function public.polls_options_guard();

-- ---------------------------------------------------------------------
-- Votar sí/no: ahora rechaza las votaciones de varias opciones
-- ---------------------------------------------------------------------
create or replace function public.poll_cast(p_user uuid, p_poll uuid, p_vote boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_poll public.polls;
begin
  if p_vote is null then
    raise exception 'Voto no válido' using errcode = '22023';
  end if;
  select * into v_poll from public.polls where id = p_poll;
  if not found then
    raise exception 'Esta votación ya no existe' using errcode = 'P0002';
  end if;
  if v_poll.options is not null then
    raise exception 'En esta votación hay que elegir una de las opciones' using errcode = '22023';
  end if;
  if v_poll.closes_at <= now() then
    raise exception 'La votación ya está cerrada' using errcode = '42501';
  end if;
  if not public.poll_for_user(v_poll.audience, p_user) then
    raise exception 'Esta votación no va dirigida a ti' using errcode = '42501';
  end if;
  insert into public.poll_votes (poll_id, user_id, vote, choice, voted_at)
  values (p_poll, p_user, p_vote, null, now())
  on conflict (poll_id, user_id) do update set vote = excluded.vote, choice = null, voted_at = excluded.voted_at;
end;
$$;
revoke all on function public.poll_cast(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.poll_cast(uuid, uuid, boolean) to service_role;

-- ---------------------------------------------------------------------
-- Elegir una opción. poll_cast_choice hace las comprobaciones; la usan
-- poll_vote_choice (desde la app) y el botón del aviso (servidor).
-- ---------------------------------------------------------------------
create or replace function public.poll_cast_choice(p_user uuid, p_poll uuid, p_choice int)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_poll public.polls;
begin
  select * into v_poll from public.polls where id = p_poll;
  if not found then
    raise exception 'Esta votación ya no existe' using errcode = 'P0002';
  end if;
  if v_poll.options is null then
    raise exception 'Esta votación es de sí o no' using errcode = '22023';
  end if;
  if p_choice is null or p_choice < 0 or p_choice >= array_length(v_poll.options, 1) then
    raise exception 'Esa opción no existe' using errcode = '22023';
  end if;
  if v_poll.closes_at <= now() then
    raise exception 'La votación ya está cerrada' using errcode = '42501';
  end if;
  if not public.poll_for_user(v_poll.audience, p_user) then
    raise exception 'Esta votación no va dirigida a ti' using errcode = '42501';
  end if;
  insert into public.poll_votes (poll_id, user_id, vote, choice, voted_at)
  values (p_poll, p_user, null, p_choice, now())
  on conflict (poll_id, user_id) do update set vote = null, choice = excluded.choice, voted_at = excluded.voted_at;
end;
$$;
revoke all on function public.poll_cast_choice(uuid, uuid, int) from public, anon, authenticated;
grant execute on function public.poll_cast_choice(uuid, uuid, int) to service_role;

create or replace function public.poll_vote_choice(p_poll uuid, p_choice int)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión para votar' using errcode = '42501';
  end if;
  perform public.poll_cast_choice(auth.uid(), p_poll, p_choice);
end;
$$;
revoke all on function public.poll_vote_choice(uuid, int) from public, anon;
grant execute on function public.poll_vote_choice(uuid, int) to authenticated;

-- ---------------------------------------------------------------------
-- Tablero: como en 4.29.1, más options, tally (recuento por opción),
-- my_choice y la opción de cada votante.
-- ---------------------------------------------------------------------
create or replace function public.poll_board(p_poll uuid default null, p_limit int default 30)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_mgr boolean := public.can_send_notices();
begin
  if v_uid is null then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(row_to_json(t)::jsonb order by t.open desc, t.closes_at desc)
    from (
      select
        p.id, p.question, p.details, p.audience, p.anonymous, p.live, p.options, p.closes_at, p.created_at, p.reminded_at,
        p.closes_at > now() as open,
        cp.full_name as created_by_name,
        (select count(*) from public.poll_votes v where v.poll_id = p.id)                as votes,
        -- Recuento: al cerrar, en directo o para quien gestiona
        case when p.closes_at <= now() or p.live or v_mgr then
          (select count(*) from public.poll_votes v where v.poll_id = p.id and v.vote) end      as yes,
        case when p.closes_at <= now() or p.live or v_mgr then
          (select count(*) from public.poll_votes v where v.poll_id = p.id and not v.vote) end  as no,
        case when p.options is not null and (p.closes_at <= now() or p.live or v_mgr) then
          (select jsonb_agg((select count(*) from public.poll_votes v where v.poll_id = p.id and v.choice = i) order by i)
             from generate_series(0, array_length(p.options, 1) - 1) i) end                  as tally,
        (select count(*) from public.profiles x
          where x.active and (p.audience = 'all'
                 or (p.audience = 'player' and x.role = 'player')
                 or (p.audience = 'admin' and x.role <> 'player')))                     as eligible,
        (select v.vote from public.poll_votes v where v.poll_id = p.id and v.user_id = v_uid)   as my_vote,
        (select v.choice from public.poll_votes v where v.poll_id = p.id and v.user_id = v_uid) as my_choice,
        public.poll_for_user(p.audience, v_uid) as can_vote,
        -- Quién ha votado qué: nunca si es secreta; si no, al cerrar o en directo
        case when p.anonymous or (p.closes_at > now() and not p.live) then null else coalesce((
          select jsonb_agg(jsonb_build_object('name', x.full_name, 'vote', v.vote, 'choice', v.choice, 'avatar_url', x.avatar_url, 'voted_at', v.voted_at) order by v.voted_at desc)
            from public.poll_votes v join public.profiles x on x.id = v.user_id
           where v.poll_id = p.id), '[]'::jsonb) end as voters,
        -- Quién falta por votar: solo para quien gestiona y si no es secreta
        case when v_mgr and not p.anonymous then coalesce((
          select jsonb_agg(x.full_name order by x.full_name)
            from public.profiles x
           where x.active and (p.audience = 'all'
                  or (p.audience = 'player' and x.role = 'player')
                  or (p.audience = 'admin' and x.role <> 'player'))
             and not exists (select 1 from public.poll_votes v where v.poll_id = p.id and v.user_id = x.id)), '[]'::jsonb) end as missing
      from public.polls p
      left join public.profiles cp on cp.id = p.created_by
      where (p_poll is null or p.id = p_poll)
        and (v_mgr or public.poll_for_user(p.audience, v_uid))
      order by (p.closes_at > now()) desc, p.closes_at desc
      limit greatest(1, least(coalesce(p_limit, 30), 100))
    ) t
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.poll_board(uuid, int) from public, anon;
grant execute on function public.poll_board(uuid, int) to authenticated;

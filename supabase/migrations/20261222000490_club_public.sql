-- =====================================================================
-- v5.15.0 · Web pública del club (/club)
-- · club_public(): lo único que enseña la web a quien no ha entrado: el próximo partido y, durante un día
--   desde que acaba, el último resultado. Pasado ese día el resultado deja de salir también de aquí.
-- · Solo lo que ya se cuenta en la calle: rival, día, hora, campo y marcador. Nada de convocatoria, quedada,
--   vestuario, notas, goleadores ni ningún jugador.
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
    where x.match_date >= (now() at time zone 'Europe/Madrid')::date - 2
  )
  select jsonb_build_object(
    'next', (select card from m
             where status = 'scheduled' and match_date >= (now() at time zone 'Europe/Madrid')::date
             order by match_date, kickoff nulls last limit 1),
    -- 2 horas de partido + 24 de portada (lo mismo que el post partido de Inicio)
    'last', (select card from m
             where status = 'played' and match_date <= (now() at time zone 'Europe/Madrid')::date and now() < starts + interval '26 hours'
             order by starts desc limit 1));
$$;
revoke execute on function public.club_public() from public;
grant execute on function public.club_public() to anon, authenticated, service_role;

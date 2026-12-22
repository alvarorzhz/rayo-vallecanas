-- =====================================================================
-- v5.18.0 · Calendario, resultados y clasificación en la web del club (/club/partidos y /club/clasificacion)
-- · club_season_public(): los partidos de la última temporada con partidos (los cancelados no) y qué liga hay que
--   leer para la clasificación, con los escudos de los rivales.
-- · Lo mismo que ya enseña club_public() de cada partido: rival, día, hora, campo y marcador. Nada de convocatoria,
--   quedada, vestuario, notas, goleadores ni ningún jugador.
-- =====================================================================

create or replace function public.club_season_public()
returns jsonb
language sql stable security definer set search_path = public
as $$
  with s as (select max(season) as season from public.matches where status <> 'cancelled')
  select jsonb_build_object(
    'season', (select season from s),
    'matches', coalesce((
      select jsonb_agg(jsonb_build_object(
          'match_date', x.match_date, 'kickoff', x.kickoff, 'is_home', x.is_home, 'competition', x.competition, 'round', x.round,
          'venue', x.venue, 'maps_url', x.maps_url, 'status', x.status, 'goals_for', x.goals_for, 'goals_against', x.goals_against,
          'rival', jsonb_build_object('name', r.name, 'short_name', r.short_name, 'crest_url', r.crest_url, 'color', r.color))
        order by x.match_date, x.kickoff nulls last)
      from public.matches x join public.rivals r on r.id = x.rival_id
      where x.season = (select season from s) and x.status <> 'cancelled'), '[]'::jsonb),
    'league', (select jsonb_build_object('competition', l.competition, 'team', l.team) from public.league_sync l where l.id = 1),
    'rivals', coalesce((
      select jsonb_agg(jsonb_build_object('ext_id', r.ext_id, 'name', r.name, 'short_name', r.short_name, 'crest_url', r.crest_url, 'color', r.color) order by r.name)
      from public.rivals r where r.ext_id like 'futormes:%'), '[]'::jsonb));
$$;
revoke execute on function public.club_season_public() from public;
grant execute on function public.club_season_public() to anon, authenticated, service_role;

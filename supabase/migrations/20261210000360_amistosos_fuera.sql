-- =====================================================================
-- 4.59.4 · Los amistosos no cuentan en las estadísticas de la temporada
--
-- Los amistosos tienen convocatoria, acta, MVP y notas como cualquier partido,
-- pero sus goles, partidos jugados, tarjetas, MVP y notas no se suman a las
-- cifras de la temporada: ni en el cromo (squad_members_full) ni en la nota
-- media (rating_season). Se siguen viendo en la ficha de cada amistoso.
-- Copa y torneo sí cuentan. Solo cambian la vista y la función; los datos no se tocan.
-- =====================================================================

create or replace view public.squad_members_full with (security_invoker = true) as
with ap as (
  select a.player_id, m.season,
         count(*)                                                        as apps,
         count(*) filter (where a.started)                               as starts,
         coalesce(sum(a.yellows), 0)                                     as yellows,
         count(*) filter (where a.red)                                   as reds,
         coalesce(sum(a.conceded), 0)                                    as conceded,
         count(*) filter (where a.goalkeeper and a.started and m.goals_against = 0) as clean_sheets,
         count(*) filter (where m.ext_id is not null)                    as lg_apps,
         coalesce(sum(a.yellows) filter (where m.ext_id is not null), 0) as lg_yellows,
         count(*) filter (where a.red and m.ext_id is not null)          as lg_reds,
         coalesce(sum(a.conceded) filter (where m.ext_id is not null), 0) as lg_conceded
    from public.match_appearances a
    join public.matches m on m.id = a.match_id and m.status = 'played' and m.competition <> 'friendly'
   group by a.player_id, m.season
), gl as (
  select g.scorer_id as player_id, m.season, count(*) as goals, count(*) filter (where m.ext_id is not null) as lg_goals
    from public.match_goals g
    join public.matches m on m.id = g.match_id and m.status = 'played' and m.competition <> 'friendly'
   where g.scorer_id is not null
   group by g.scorer_id, m.season
), asi as (
  select g.assist_id as player_id, m.season, count(*) as assists
    from public.match_goals g
    join public.matches m on m.id = g.match_id and m.status = 'played' and m.competition <> 'friendly'
   where g.assist_id is not null
   group by g.assist_id, m.season
), mv as (
  select m.mvp_player_id as player_id, m.season, count(*) as mvps
    from public.matches m
   where m.status = 'played' and m.competition <> 'friendly' and m.mvp_player_id is not null
   group by m.mvp_player_id, m.season
), sa as (
  -- 4.59.3 · Partidos de liga jugados que aún no tienen acta en la app
  select m.season, count(*) as missing
    from public.matches m
   where m.status = 'played' and m.ext_id is not null and m.report_saved_at is null
   group by m.season
), lg as (
  -- Lo que la web de la liga tiene de más que las actas, solo si quedan partidos de liga sin acta
  select sm.id,
         least(greatest(coalesce((sm.league_stats ->> 'apps')::int, 0) - coalesce(ap.lg_apps, 0), 0), coalesce(sa.missing, 0)) as apps,
         case when coalesce(sa.missing, 0) > 0 then greatest(coalesce((sm.league_stats ->> 'goals')::int, 0) - coalesce(gl.lg_goals, 0), 0) else 0 end as goals,
         case when coalesce(sa.missing, 0) > 0 then greatest(coalesce((sm.league_stats ->> 'yellows')::int, 0) - coalesce(ap.lg_yellows, 0), 0) else 0 end as yellows,
         case when coalesce(sa.missing, 0) > 0 then greatest(coalesce((sm.league_stats ->> 'reds')::int, 0) - coalesce(ap.lg_reds, 0), 0) else 0 end as reds,
         case when coalesce(sa.missing, 0) > 0 then greatest(coalesce((sm.league_stats ->> 'conceded')::int, 0) - coalesce(ap.lg_conceded, 0), 0) else 0 end as conceded
    from public.squad_members sm
    left join ap on ap.player_id = sm.player_id and ap.season = sm.season
    left join gl on gl.player_id = sm.player_id and gl.season = sm.season
    left join sa on sa.season = sm.season
)
select sm.id, sm.player_id, sm.season, sm.number, sm.position, sm.status, sm.armband, sm.joined_on, sm.left_on,
       sm.created_at, sm.updated_at,
       (sm.apps + coalesce(ap.apps, 0) + lg.apps)::int                  as apps,
       (sm.starts + coalesce(ap.starts, 0))::int                        as starts,
       (sm.goals + coalesce(gl.goals, 0) + lg.goals)::int               as goals,
       (sm.assists + coalesce(asi.assists, 0))::int                     as assists,
       (sm.yellows + coalesce(ap.yellows, 0) + lg.yellows)::int         as yellows,
       (sm.reds + coalesce(ap.reds, 0) + lg.reds)::int                  as reds,
       (sm.mvps + coalesce(mv.mvps, 0))::int                            as mvps,
       (sm.conceded + coalesce(ap.conceded, 0) + lg.conceded)::int      as conceded,
       (sm.clean_sheets + coalesce(ap.clean_sheets, 0))::int            as clean_sheets
  from public.squad_members sm
  join lg       on lg.id = sm.id
  left join ap  on ap.player_id  = sm.player_id and ap.season  = sm.season
  left join gl  on gl.player_id  = sm.player_id and gl.season  = sm.season
  left join asi on asi.player_id = sm.player_id and asi.season = sm.season
  left join mv  on mv.player_id  = sm.player_id and mv.season  = sm.season;

grant select on public.squad_members_full to authenticated;

-- Nota media de la temporada: sin amistosos
create or replace function public.rating_season(p_season text)
returns table (player_id uuid, avg_score numeric, matches int, best numeric)
language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.has_perm('matches', 'read') then
    return;
  end if;
  return query
    select t.player_id, round(avg(t.m_avg), 2), count(*)::int, max(t.m_avg)
      from (
        select r.player_id, r.match_id, round(avg(r.score), 2) as m_avg
          from public.player_ratings r
          join public.mvp_polls p on p.match_id = r.match_id
          join public.matches m on m.id = r.match_id
         where m.season = p_season and m.competition <> 'friendly' and (p.closed_at is not null or p.closes_at <= now())
         group by r.player_id, r.match_id
        having count(*) >= 2
      ) t
     group by t.player_id;
end;
$$;
revoke all on function public.rating_season(text) from public, anon;
grant execute on function public.rating_season(text) to authenticated;

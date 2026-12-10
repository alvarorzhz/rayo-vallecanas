-- =====================================================================
-- 4.59.3 · Los partidos jugados del cromo salen de las actas
--
-- squad_members_full suma, de cada dato, «lo que la web de la liga tenga de más
-- que las actas» (para los partidos de antes de usar la app). Pero si un partido
-- de liga ya tiene acta en la app, lo que manda es el acta: si un gestor quita a
-- un jugador del acta porque no jugó (aunque la liga lo ponga en la suya), ese
-- partido no debe volver a entrar por la web de la liga.
--
-- Ahora lo de la liga solo se suma si en esa temporada hay partidos de liga
-- jugados SIN acta en la app, y los partidos jugados que se añaden nunca son más
-- que esos partidos sin acta. Con todos los partidos con acta, el cromo cuenta
-- exactamente las actas (más las «Estadísticas previas» apuntadas a mano).
-- Solo cambia la vista; los datos no se tocan.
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
    join public.matches m on m.id = a.match_id and m.status = 'played'
   group by a.player_id, m.season
), gl as (
  select g.scorer_id as player_id, m.season, count(*) as goals, count(*) filter (where m.ext_id is not null) as lg_goals
    from public.match_goals g
    join public.matches m on m.id = g.match_id and m.status = 'played'
   where g.scorer_id is not null
   group by g.scorer_id, m.season
), asi as (
  select g.assist_id as player_id, m.season, count(*) as assists
    from public.match_goals g
    join public.matches m on m.id = g.match_id and m.status = 'played'
   where g.assist_id is not null
   group by g.assist_id, m.season
), mv as (
  select m.mvp_player_id as player_id, m.season, count(*) as mvps
    from public.matches m
   where m.status = 'played' and m.mvp_player_id is not null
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

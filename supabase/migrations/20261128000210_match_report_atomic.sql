-- 4.32.5 · El acta del partido se guarda (y se borra) de una sola vez.
-- Antes la app borraba los goles y las apariciones y luego los volvía a escribir en pasos
-- separados: si la conexión se cortaba en medio, el acta se quedaba vacía. Ahora todo va en
-- una sola transacción: o entra entera o no cambia nada.
-- SECURITY INVOKER: se aplican los mismos permisos (RLS) y la misma auditoría que antes.

create or replace function public.save_match_report(p_match uuid, p_apps jsonb, p_goals jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not (select has_perm('matches'::app_module, 'update'::app_action)) then
    raise exception 'No tienes permiso para hacer esto' using errcode = '42501';
  end if;
  if not exists (select 1 from matches where id = p_match and status = 'played') then
    raise exception 'Primero pon el resultado del partido';
  end if;

  delete from match_goals where match_id = p_match;
  delete from match_appearances where match_id = p_match;

  insert into match_appearances (match_id, player_id, started, goalkeeper, conceded, yellows, red)
  select p_match, a.player_id, coalesce(a.started, false), coalesce(a.goalkeeper, false),
         coalesce(a.conceded, 0), coalesce(a.yellows, 0), coalesce(a.red, false)
  from jsonb_to_recordset(coalesce(p_apps, '[]'::jsonb))
    as a(player_id uuid, started boolean, goalkeeper boolean, conceded smallint, yellows smallint, red boolean);

  insert into match_goals (match_id, scorer_id, assist_id, own_goal, sort)
  select p_match, g.scorer_id, g.assist_id, coalesce(g.own_goal, false), coalesce(g.sort, 0)
  from jsonb_to_recordset(coalesce(p_goals, '[]'::jsonb))
    as g(scorer_id uuid, assist_id uuid, own_goal boolean, sort smallint);

  update matches set report_saved_at = now(), report_by = auth.uid() where id = p_match;
end;
$$;

create or replace function public.delete_match_report(p_match uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not (select has_perm('matches'::app_module, 'update'::app_action)) then
    raise exception 'No tienes permiso para hacer esto' using errcode = '42501';
  end if;
  delete from match_goals where match_id = p_match;
  delete from match_appearances where match_id = p_match;
  -- El MVP votado se queda aunque se borre el acta
  update matches
     set mvp_player_id = case when exists (select 1 from mvp_polls where match_id = p_match) then mvp_player_id else null end,
         report_saved_at = null,
         report_by = null
   where id = p_match;
end;
$$;

revoke execute on function public.save_match_report(uuid, jsonb, jsonb) from public, anon;
revoke execute on function public.delete_match_report(uuid) from public, anon;
grant execute on function public.save_match_report(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.delete_match_report(uuid) to authenticated;

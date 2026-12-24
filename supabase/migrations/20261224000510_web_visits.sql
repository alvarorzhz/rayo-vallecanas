-- =====================================================================
-- v5.22.0 · Visitas de la web del club (Gestión → Uso → Web, solo el superadministrador)
-- · web_visits: contadores por día (Madrid), página, de dónde llega y dispositivo. Sin persona, sin IP y sin ningún
--   identificador: solo sumas. views = páginas vistas; visits = llegadas a la web; people = la primera de ese
--   navegador en el día (lo sabe el propio navegador con una cookie que caduca a medianoche, no el servidor).
-- · track_web_visit(): suma una. Solo la llama el servidor de la app (/api/visita) con la clave de servicio.
-- · Se guarda un año, como el uso de la app (la guía de la AEPD de medición de audiencia deja 25 meses como máximo).
-- =====================================================================

create table if not exists public.web_visits (
  day     date not null,
  page    text not null,
  source  text not null,
  device  text not null check (device in ('movil', 'tablet', 'ordenador')),
  views   integer not null default 0 check (views >= 0),
  visits  integer not null default 0 check (visits >= 0),
  people  integer not null default 0 check (people >= 0),
  primary key (day, page, source, device)
);
alter table public.web_visits enable row level security;
drop policy if exists web_visits_select on public.web_visits;
create policy web_visits_select on public.web_visits for select to authenticated
  using ((select public.is_superadmin()));
revoke all on public.web_visits from anon, authenticated;
grant select on public.web_visits to authenticated;
grant select, insert, update, delete on public.web_visits to service_role;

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
  if p_page not in ('club', 'partidos', 'clasificacion', 'la_voz')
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

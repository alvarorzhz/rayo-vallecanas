-- =====================================================================
-- v4.68.0 · Quién ha leído cada artículo de La Voz
-- Una fila por artículo y persona: la primera vez que lo abre en la app
-- (y la última). Abrirlo diez veces sigue siendo un lector.
-- Solo lo ve el superadministrador (cifra «Leído por X de Y» y la lista
-- de quién lo ha leído y quién no). Solo escribe mark_news_read().
-- Se cuenta desde esta versión: lo leído antes no se sabe. Se guarda un
-- año (como el registro de uso); lo más antiguo se borra solo.
-- La web pública (/noticias) no cuenta nada.
-- =====================================================================

create table if not exists public.news_reads (
  article_id     uuid not null references public.news_articles (id) on delete cascade,
  user_id        uuid not null references auth.users (id) on delete cascade,
  first_read_at  timestamptz not null default now(),
  last_read_at   timestamptz not null default now(),
  primary key (article_id, user_id)
);
create index if not exists news_reads_user_idx on public.news_reads (user_id);

alter table public.news_reads enable row level security;
drop policy if exists news_reads_select on public.news_reads;
create policy news_reads_select on public.news_reads for select to authenticated
  using ((select public.is_superadmin()));
-- Solo escribe mark_news_read() (security definer)
revoke insert, update, delete on public.news_reads from anon, authenticated;

-- Apunta que la persona ha leído un artículo publicado. Nunca falla.
create or replace function public.mark_news_read(p_article uuid)
returns void
language plpgsql volatile security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or p_article is null then
    return;
  end if;
  begin
    insert into public.news_reads as r (article_id, user_id)
      select a.id, v_uid from public.news_articles a
      where a.id = p_article and a.status = 'published'
    on conflict (article_id, user_id) do update set last_read_at = now()
      -- como mucho una vez cada 10 minutos, para no escribir de más
      where r.last_read_at < now() - interval '10 minutes';

    -- Limpieza: de vez en cuando, fuera lo leído hace más de un año
    if random() < 0.01 then
      delete from public.news_reads where first_read_at < now() - interval '366 days';
    end if;
  exception when others then
    null;  -- apuntar la lectura nunca debe impedir leer
  end;
end;
$$;
revoke execute on function public.mark_news_read(uuid) from public, anon;
grant execute on function public.mark_news_read(uuid) to authenticated;

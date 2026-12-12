-- 4.63.0 · Un solo buscador en Sorteos → Ventas.
--
-- Antes se buscaba o por referencia (si había cifras) o por el nombre del comprador, y con tildes: «Jose» no
-- encontraba a «José». Ahora una caja busca a la vez en la referencia, el comprador, el vendedor y los números de
-- la venta, sin tildes ni mayúsculas; con varias palabras tienen que salir todas («jose 42»).
--
-- · search_text(): texto en minúsculas y sin tildes (unaccent con su diccionario fijo, para poder marcarla immutable).
-- · lottery_sales_search(): ids de las ventas que coinciden, de la más nueva a la más antigua, con el total para
--   paginar. Es security invoker: cada uno solo encuentra las ventas que ya podía ver (RLS de lottery_sales).
--   Una palabra que es solo un número vale si es uno de los números de la venta o el final de la referencia.

create extension if not exists unaccent with schema extensions;

create or replace function public.search_text(p_text text)
returns text
language sql immutable parallel safe
set search_path = ''
as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p_text, '')))
$$;
revoke all on function public.search_text(text) from public, anon;
grant execute on function public.search_text(text) to authenticated;

create or replace function public.lottery_sales_search(
  p_campaign_id uuid,
  p_q           text,
  p_status      text default null,
  p_seller_id   uuid default null,
  p_limit       int  default 50,
  p_offset      int  default 0
)
returns table (id uuid, total bigint)
language sql stable security invoker
set search_path = ''
as $$
  with words as (
    select distinct w
    from regexp_split_to_table(public.search_text(left(coalesce(p_q, ''), 60)), '\s+') as w
    where w <> ''
    limit 6
  ),
  sales as (
    select s.id, s.created_at, s.reference,
           public.search_text(concat_ws(' ', s.reference, b.full_name, m.full_name)) as txt
    from public.lottery_sales s
    join public.buyers b on b.id = s.buyer_id
    left join public.member_directory m on m.id = s.seller_id
    where s.campaign_id = p_campaign_id
      and (p_status is null or s.payment_status::text = p_status)
      and (p_seller_id is null or s.seller_id = p_seller_id)
  )
  select s.id, count(*) over () as total
  from sales s
  where not exists (
    select 1 from words
    where case
      -- Un número suelto: uno de los números de la venta, o el final de la referencia («42» → RV-2026-0042).
      -- No se busca dentro del texto: «26» saldría en todas las referencias de 2026.
      when words.w ~ '^\d{1,9}$' then not (
        ltrim(substring(s.reference from '(\d+)$'), '0') = ltrim(words.w, '0')
        or exists (
          select 1 from public.lottery_shares sh
          where sh.sale_id = s.id and sh.share_number = words.w::int
        )
      )
      else strpos(s.txt, words.w) = 0
    end
  )
  order by s.created_at desc, s.id
  limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0)
$$;
revoke all on function public.lottery_sales_search(uuid, text, text, uuid, int, int) from public, anon;
grant execute on function public.lottery_sales_search(uuid, text, text, uuid, int, int) to authenticated;

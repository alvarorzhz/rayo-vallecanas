-- =====================================================================
-- 4.45.1 · La página pública de la rifa enseña los números reservados
-- Los de un vendedor sin acceso (un bar patrocinador) salen «En venta en Bar …»;
-- los reservados a mano, «Reservado». Antes salían como libres. Solo cambia la función.
-- =====================================================================
create or replace function public.raffle_public(p_slug text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  c        public.lottery_campaigns;
  v_closed public.lottery_raffle_events;
  v_sold   int[];
begin
  select * into c from public.lottery_campaigns
   where public_slug = lower(trim(p_slug)) and public_enabled and kind = 'raffle' and status <> 'draft';
  if not found then return null; end if;

  -- Con las ventas cerradas manda la lista congelada; en venta, la actual.
  if c.status in ('closed', 'drawn') then
    select * into v_closed from public.lottery_raffle_events
     where campaign_id = c.id and kind = 'closed' order by id desc limit 1;
  end if;
  v_sold := coalesce(v_closed.sold_numbers, public.raffle_sold_numbers(c.id));

  return jsonb_build_object(
    'name', c.name,
    'year', c.year,
    'draw_date', c.draw_date,
    'price_cents', c.price_cents,
    'total', c.total_shares,
    'status', c.status,
    'prize', c.prize_text,
    'purpose', c.public_purpose,
    'sold_numbers', to_jsonb(v_sold),
    'voided_numbers', (select coalesce(jsonb_agg(share_number order by share_number), '[]')
                         from public.lottery_shares where campaign_id = c.id and status = 'voided'),
    -- 4.45.1 · Reservados (solo a la venta): con el nombre si son de un vendedor sin acceso
    'reserved', case when c.status = 'active' then (
                  select coalesce(jsonb_agg(jsonb_build_object('seller', g.seller, 'numbers', g.nums) order by g.first), '[]')
                    from (select p.full_name as seller, jsonb_agg(s.share_number order by s.share_number) as nums, min(s.share_number) as first
                            from public.lottery_shares s
                            left join public.lottery_booklets b on b.id = s.booklet_id
                            left join public.lottery_external_sellers e on e.profile_id = b.seller_id
                            left join public.profiles p on p.id = e.profile_id
                           where s.campaign_id = c.id and s.status = 'reserved'
                           group by p.full_name) g)
                else '[]'::jsonb end,
    'winning_number', c.winning_number,
    'raised_cents', case when c.status = 'drawn' then
                      (select coalesce(sum(paid_cents), 0) from public.lottery_sales
                        where campaign_id = c.id and cancelled_at is null) end,
    'events', (select coalesce(jsonb_agg(jsonb_build_object(
                  'kind', e.kind, 'at', e.created_at, 'sold_count', e.sold_count,
                  'sold_numbers', e.sold_numbers, 'fingerprint', e.fingerprint,
                  'winning_number', e.winning_number, 'draw_mode', e.draw_mode,
                  'actor', e.actor_name) order by e.id), '[]')
                 from public.lottery_raffle_events e where e.campaign_id = c.id)
  );
end;
$$;


revoke execute on function public.raffle_public(text) from public;
grant execute on function public.raffle_public(text) to anon, authenticated;

-- =====================================================================
-- 4.51.0 · Anunciar el ganador de la rifa
--
-- · raffle_draws(): las rifas sorteadas para todo el equipo (tarjeta de Inicio durante 48 h e imagen
--   del ganador). Solo el número, la rifa, el premio, quién lo vendió (compañero) y lo recaudado; el
--   nombre del comprador solo a quien gestiona sorteos (como hasta ahora).
-- · Premio entregado: fecha y foto opcional de la entrega (cajón público raffle-photos), que salen
--   en la página pública de la rifa.
-- =====================================================================

alter table public.lottery_campaigns
  add column prize_delivered_at timestamptz,
  add column prize_photo_url    text check (length(prize_photo_url) <= 500);

-- Solo una rifa sorteada puede tener el premio entregado
create or replace function public.raffle_delivery_guard()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if new.prize_delivered_at is not null and (new.kind <> 'raffle' or new.status <> 'drawn') then
    raise exception 'Solo se puede entregar el premio de una rifa ya sorteada';
  end if;
  if new.prize_delivered_at is null then new.prize_photo_url := null; end if;
  return new;
end;
$$;
revoke execute on function public.raffle_delivery_guard() from public, anon, authenticated;
create trigger lottery_campaign_delivery_guard before insert or update of prize_delivered_at, prize_photo_url on public.lottery_campaigns
  for each row execute function public.raffle_delivery_guard();

-- Fotos de la entrega del premio (públicas: salen en la página de la rifa)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('raffle-photos', 'raffle-photos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy raffle_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'raffle-photos' and public.has_perm('lottery_admin', 'update'));
create policy raffle_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'raffle-photos' and public.has_perm('lottery_admin', 'update'))
  with check (bucket_id = 'raffle-photos' and public.has_perm('lottery_admin', 'update'));
create policy raffle_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'raffle-photos' and public.has_perm('lottery_admin', 'update'));
create policy raffle_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'raffle-photos' and public.has_perm('lottery_admin', 'update'));

-- ---------------------------------------------------------------------
-- Rifas sorteadas, para todo el equipo
-- Con p_campaign_id: esa rifa (si está sorteada). Sin él: las sorteadas en las últimas 48 horas.
-- ---------------------------------------------------------------------
create or replace function public.raffle_draws(p_campaign_id uuid default null)
returns table (
  id uuid, name text, total int, winning_number int, prize text, public_slug text, drawn_at timestamptz,
  sold boolean, seller_name text, buyer_name text, sold_count int, raised_cents bigint,
  prize_delivered_at timestamptz, prize_photo_url text
)
language sql stable security definer set search_path = public
as $$
  select c.id, c.name, c.total_shares, c.winning_number, c.prize_text,
         case when c.public_enabled then c.public_slug end,
         d.created_at,
         s.id is not null,
         case when s.id is null then null
              when exists (select 1 from public.lottery_external_sellers e where e.profile_id = s.seller_id) then p.full_name
              else split_part(p.full_name, ' ', 1) end,
         case when s.id is not null and public.has_perm('lottery_admin', 'read') then b.full_name end,
         (select count(*)::int from public.lottery_shares x where x.campaign_id = c.id and x.status = 'sold'),
         (select coalesce(sum(paid_cents), 0) from public.lottery_sales y where y.campaign_id = c.id and y.cancelled_at is null),
         c.prize_delivered_at, c.prize_photo_url
    from public.lottery_campaigns c
    join lateral (select e.created_at from public.lottery_raffle_events e
                   where e.campaign_id = c.id and e.kind = 'drawn' order by e.id desc limit 1) d on true
    left join public.lottery_shares sh on sh.campaign_id = c.id and sh.share_number = c.winning_number and sh.status = 'sold'
    left join public.lottery_sales s on s.id = sh.sale_id and s.cancelled_at is null
    left join public.profiles p on p.id = s.seller_id
    left join public.buyers b on b.id = s.buyer_id
   where auth.uid() is not null
     and c.kind = 'raffle' and c.status = 'drawn' and c.winning_number is not null
     and (case when p_campaign_id is null
               then c.archived_at is null and d.created_at > now() - interval '48 hours'
               else c.id = p_campaign_id end)
   order by d.created_at desc;
$$;
revoke execute on function public.raffle_draws(uuid) from public, anon;
grant execute on function public.raffle_draws(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Página pública: también si el premio ya se entregó (y su foto)
-- ---------------------------------------------------------------------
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
    -- 4.51.0 · Premio entregado (fecha y foto de la entrega)
    'prize_delivered_at', c.prize_delivered_at,
    'prize_photo_url', c.prize_photo_url,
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

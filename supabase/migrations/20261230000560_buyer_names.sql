-- 5.47.4 · Cada papeleta conserva el nombre de su comprador
--
-- Al vender con un teléfono o un correo que ya existía, lottery_register_sale() ponía el nombre nuevo en la ficha del
-- comprador, y todas sus papeletas anteriores pasaban a ese nombre (también en el acta y al dar el ganador).
--  1. La ficha solo se reutiliza si coincide también el nombre (sin mirar tildes, mayúsculas ni espacios).
--  2. Las ventas ya hechas recuperan el nombre que tenían ese día, que está en la auditoría.
-- No cambia números, importes, cobros ni referencias.

create or replace function public.buyer_name_key(p_name text)
returns text language sql immutable parallel safe set search_path to ''
as $$ select trim(regexp_replace(public.search_text(p_name), '\s+', ' ', 'g')) $$;
revoke all on function public.buyer_name_key(text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.lottery_register_sale(p_campaign_id uuid, p_buyer_name text, p_buyer_phone text, p_buyer_email text, p_quantity integer, p_share_numbers integer[] DEFAULT NULL::integer[], p_paid_cents integer DEFAULT 0, p_payment_method payment_method DEFAULT 'cash'::payment_method, p_seller_id uuid DEFAULT NULL::uuid, p_preferred_channel notification_channel DEFAULT NULL::notification_channel, p_notes text DEFAULT NULL::text, p_marketing_consent boolean DEFAULT false)
 RETURNS lottery_sales
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_campaign  public.lottery_campaigns;
  v_seller    uuid := coalesce(p_seller_id, auth.uid());
  v_is_admin  boolean := public.has_perm('lottery_admin', 'create');
  v_external  boolean := public.lottery_is_external(coalesce(p_seller_id, auth.uid()));
  v_buyer_id  uuid;
  v_sale      public.lottery_sales;
  v_ids       bigint[];
  v_seq       int;
  v_ref       text;
  v_email     text := nullif(lower(trim(p_buyer_email)), '');
  v_phone     text := nullif(regexp_replace(coalesce(p_buyer_phone, ''), '[^0-9+]', '', 'g'), '');
begin
  if auth.uid() is null then
    raise exception 'Sesión no válida' using errcode = '42501';
  end if;
  if not (public.has_perm('lottery_sell', 'create') or v_is_admin) then
    raise exception 'No tienes permiso para registrar ventas' using errcode = '42501';
  end if;
  if v_seller <> auth.uid() and not v_is_admin then
    raise exception 'Solo la directiva puede registrar ventas a nombre de otro vendedor' using errcode = '42501';
  end if;
  if coalesce(trim(p_buyer_name), '') = '' then
    raise exception 'El nombre del comprador es obligatorio';
  end if;
  if v_email is null and v_phone is null and not v_external then
    raise exception 'Indica un teléfono o un correo del comprador';
  end if;
  if p_quantity is null or p_quantity < 1 then
    raise exception 'La cantidad debe ser al menos 1';
  end if;

  -- Bloqueo de la campaña: serializa la numeración de referencias
  select * into v_campaign from public.lottery_campaigns where id = p_campaign_id for update;
  if not found then
    raise exception 'Campaña no encontrada';
  end if;
  if v_campaign.status <> 'active' then
    raise exception 'La campaña no está activa';
  end if;
  if not v_is_admin and not exists (
    select 1 from public.lottery_campaign_sellers where campaign_id = p_campaign_id and user_id = v_seller
  ) then
    raise exception 'No estás asignado como vendedor en esta campaña' using errcode = '42501';
  end if;

  -- Selección y bloqueo de participaciones
  if v_external then
    -- 4.45.0 · Vendedor sin acceso: los números que ha vendido, de su talonario
    if p_share_numbers is null or cardinality(p_share_numbers) <> p_quantity then
      raise exception 'Marca exactamente % números', p_quantity;
    end if;
    if (select count(distinct x) from unnest(p_share_numbers) x) <> p_quantity then
      raise exception 'Hay números repetidos en la selección';
    end if;
    if exists (
      select 1 from unnest(p_share_numbers) x
       where not exists (
         select 1 from public.lottery_shares sh join public.lottery_booklets b on b.id = sh.booklet_id
          where sh.campaign_id = p_campaign_id and sh.share_number = x and b.seller_id = v_seller)
    ) then
      raise exception 'Esos números no son de su talonario: %', (
        select string_agg(x::text, ', ' order by x) from unnest(p_share_numbers) x
         where not exists (
           select 1 from public.lottery_shares sh join public.lottery_booklets b on b.id = sh.booklet_id
            where sh.campaign_id = p_campaign_id and sh.share_number = x and b.seller_id = v_seller));
    end if;
    select array_agg(id order by share_number) into v_ids from (
      select sh.id, sh.share_number from public.lottery_shares sh
       where sh.campaign_id = p_campaign_id and sh.share_number = any (p_share_numbers)
         and sh.status in ('available', 'reserved')
       order by sh.share_number
       for update of sh
    ) s;
    if coalesce(cardinality(v_ids), 0) < p_quantity then
      raise exception 'Alguno de esos números ya está vendido: %', (
        select string_agg(sh.share_number::text, ', ' order by sh.share_number) from public.lottery_shares sh
         where sh.campaign_id = p_campaign_id and sh.share_number = any (p_share_numbers)
           and sh.status not in ('available', 'reserved'));
    end if;
  elsif v_campaign.numbering_mode = 'manual' then
    if p_share_numbers is null or cardinality(p_share_numbers) <> p_quantity then
      raise exception 'Indica exactamente % participaciones', p_quantity;
    end if;
    if (select count(distinct x) from unnest(p_share_numbers) x) <> p_quantity then
      raise exception 'Hay participaciones repetidas en la selección';
    end if;
    select array_agg(id order by share_number) into v_ids from (
      select id, share_number from public.lottery_shares
       where campaign_id = p_campaign_id and share_number = any (p_share_numbers) and status = 'available'
       for update
    ) s;
    if coalesce(cardinality(v_ids), 0) < p_quantity then
      if exists (select 1 from unnest(p_share_numbers) x
                  where not exists (select 1 from public.lottery_shares where campaign_id = p_campaign_id and share_number = x)) then
        raise exception 'Esos números no existen en este sorteo: %', (
          select string_agg(x::text, ', ' order by x) from unnest(p_share_numbers) x
           where not exists (select 1 from public.lottery_shares where campaign_id = p_campaign_id and share_number = x));
      end if;
      if exists (select 1 from public.lottery_shares
                  where campaign_id = p_campaign_id and share_number = any (p_share_numbers) and status = 'reserved') then
        raise exception 'Alguno de esos números está reservado: %', (
          select string_agg(share_number::text, ', ' order by share_number) from public.lottery_shares
           where campaign_id = p_campaign_id and share_number = any (p_share_numbers) and status = 'reserved');
      end if;
      raise exception 'Alguno de esos números ya está vendido: %', (
        select string_agg(share_number::text, ', ' order by share_number) from public.lottery_shares
         where campaign_id = p_campaign_id and share_number = any (p_share_numbers) and status <> 'available');
    end if;
  elsif v_campaign.numbering_mode = 'booklet' and p_share_numbers is not null and cardinality(p_share_numbers) > 0 then
    -- 4.31.1 · El vendedor elige dentro de SU talonario
    if cardinality(p_share_numbers) <> p_quantity then
      raise exception 'Indica exactamente % números', p_quantity;
    end if;
    if (select count(distinct x) from unnest(p_share_numbers) x) <> p_quantity then
      raise exception 'Hay números repetidos en la selección';
    end if;
    if exists (
      select 1 from unnest(p_share_numbers) x
       where not exists (
         select 1 from public.lottery_shares sh join public.lottery_booklets b on b.id = sh.booklet_id
          where sh.campaign_id = p_campaign_id and sh.share_number = x and b.seller_id = v_seller)
    ) then
      raise exception 'Solo puedes vender números de tu talonario (%)', (
        select string_agg(x::text, ', ' order by x) from unnest(p_share_numbers) x
         where not exists (
           select 1 from public.lottery_shares sh join public.lottery_booklets b on b.id = sh.booklet_id
            where sh.campaign_id = p_campaign_id and sh.share_number = x and b.seller_id = v_seller));
    end if;
    select array_agg(id order by share_number) into v_ids from (
      select sh.id, sh.share_number from public.lottery_shares sh
       where sh.campaign_id = p_campaign_id and sh.share_number = any (p_share_numbers) and sh.status = 'available'
       order by sh.share_number
       for update of sh
    ) s;
    if coalesce(cardinality(v_ids), 0) < p_quantity then
      raise exception 'Alguno de esos números ya está vendido: %', (
        select string_agg(sh.share_number::text, ', ' order by sh.share_number) from public.lottery_shares sh
         where sh.campaign_id = p_campaign_id and sh.share_number = any (p_share_numbers) and sh.status <> 'available');
    end if;
  elsif v_campaign.numbering_mode = 'booklet' then
    select array_agg(id order by share_number) into v_ids from (
      select sh.id, sh.share_number from public.lottery_shares sh
        join public.lottery_booklets b on b.id = sh.booklet_id
       where sh.campaign_id = p_campaign_id and sh.status = 'available' and b.seller_id = v_seller
       order by sh.share_number
       limit p_quantity
       for update of sh skip locked
    ) s;
  else
    select array_agg(id order by share_number) into v_ids from (
      select id, share_number from public.lottery_shares
       where campaign_id = p_campaign_id and status = 'available'
       order by share_number
       limit p_quantity
       for update skip locked
    ) s;
  end if;

  if coalesce(cardinality(v_ids), 0) < p_quantity then
    raise exception 'No hay suficientes participaciones disponibles (solicitadas %, disponibles %)',
      p_quantity, coalesce(cardinality(v_ids), 0) using errcode = 'P0001';
  end if;

  -- Comprador: se reutiliza si coinciden el nombre y el teléfono o el correo (sin ninguno, siempre uno nuevo).
  -- 5.47.4 · Con el mismo teléfono y otro nombre es otra persona: antes se renombraba la ficha y cambiaban de
  -- dueño todas las papeletas que ya tenía.
  select id into v_buyer_id from public.buyers
   where ((v_email is not null and lower(email) = v_email)
       or (v_phone is not null and phone = v_phone))
     and public.buyer_name_key(full_name) = public.buyer_name_key(p_buyer_name)
   order by created_at limit 1;
  if v_buyer_id is null then
    insert into public.buyers (full_name, phone, email, marketing_consent)
    values (trim(p_buyer_name), v_phone, v_email, coalesce(p_marketing_consent, false))
    returning id into v_buyer_id;
  else
    update public.buyers
       set phone = coalesce(v_phone, phone),
           email = coalesce(v_email, email),
           marketing_consent = marketing_consent or coalesce(p_marketing_consent, false)
     where id = v_buyer_id;
  end if;

  -- La referencia es única en todo el club: sorteos con el mismo prefijo y año se esperan
  -- unos a otros y, si el número ya lo usó otro sorteo, se pasa al siguiente libre.
  perform pg_advisory_xact_lock(hashtext('lottery_sale_ref:' || v_campaign.ref_prefix || '-' || v_campaign.year));
  loop
    update public.lottery_campaigns set sale_seq = sale_seq + 1 where id = p_campaign_id
    returning sale_seq into v_seq;
    v_ref := format('%s-%s-%s', v_campaign.ref_prefix, v_campaign.year, lpad(v_seq::text, 4, '0'));
    exit when not exists (select 1 from public.lottery_sales where reference = v_ref);
  end loop;

  insert into public.lottery_sales (
    campaign_id, reference, buyer_id, seller_id, quantity, unit_price_cents, total_cents,
    preferred_channel, notes
  ) values (
    p_campaign_id,
    v_ref,
    v_buyer_id, v_seller, p_quantity, v_campaign.price_cents, v_campaign.price_cents * p_quantity,
    p_preferred_channel, nullif(trim(p_notes), '')
  ) returning * into v_sale;

  update public.lottery_shares set status = 'sold', sale_id = v_sale.id where id = any (v_ids);

  if coalesce(p_paid_cents, 0) > 0 then
    insert into public.lottery_payments (sale_id, amount_cents, method)
    values (v_sale.id, least(p_paid_cents, v_sale.total_cents), p_payment_method);
  end if;

  select * into v_sale from public.lottery_sales where id = v_sale.id;
  return v_sale;
end;
$function$;

-- Reparación: qué nombre y teléfono tenía la ficha cuando se hizo cada venta
do $$
declare
  r record;
  v_new uuid;
begin
  for r in
    with h as (
      select id, record_id::uuid as buyer_id, created_at, old_data, new_data
        from public.audit_log
       where table_name = 'buyers' and action = 'UPDATE' and new_data ? 'full_name'
    ), at_sale as (
      select s.id as sale_id, s.created_at, b.id as buyer_id, b.full_name as now_name,
             -- el último cambio hasta la venta (el de la propia venta incluido); si no hay, lo de antes del primero posterior
             coalesce(
               (select h.new_data->>'full_name' from h where h.buyer_id = b.id and h.created_at <= s.created_at order by h.id desc limit 1),
               (select h.old_data->>'full_name' from h where h.buyer_id = b.id and h.created_at > s.created_at order by h.id limit 1),
               b.full_name) as sale_name,
             coalesce(
               (select h.new_data->>'phone' from h where h.buyer_id = b.id and h.created_at <= s.created_at and h.new_data ? 'phone' order by h.id desc limit 1),
               (select h.old_data->>'phone' from h where h.buyer_id = b.id and h.created_at > s.created_at and h.old_data ? 'phone' order by h.id limit 1),
               b.phone) as sale_phone
        from public.lottery_sales s
        join public.buyers b on b.id = s.buyer_id
    )
    select buyer_id, public.buyer_name_key(sale_name) as key, (array_agg(sale_name order by created_at))[1] as name,
           (array_agg(sale_phone order by created_at desc))[1] as phone, min(created_at) as since, array_agg(sale_id) as sales
      from at_sale
     where public.buyer_name_key(sale_name) <> public.buyer_name_key(now_name)
     group by buyer_id, public.buyer_name_key(sale_name)
  loop
    insert into public.buyers (full_name, phone, email, marketing_consent, created_by, created_at)
    select r.name, r.phone, b.email, b.marketing_consent, b.created_by, r.since from public.buyers b where b.id = r.buyer_id
    returning id into v_new;
    update public.lottery_sales set buyer_id = v_new where id = any (r.sales);
  end loop;
end $$;

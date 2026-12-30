-- 5.48.0 · Ventas que no se repiten, partidos jugados que no elimina un gestor y fecha de Madrid al pasar a Finanzas
--
--  1. Cada envío del formulario de venta lleva su identificador (request_id). Si la red se corta después de guardar y el
--     vendedor vuelve a pulsar, lottery_register_sale() devuelve la venta que ya estaba en vez de hacer otra.
--     El parámetro es opcional: la versión de la app que no lo manda sigue funcionando.
--  2. Eliminar un partido jugado, o con acta, es solo del superadministrador.
--  3. finance_import_campaign() y la fecha por defecto de un movimiento usan el día de Madrid.

alter table public.lottery_sales add column if not exists request_id uuid;
create unique index if not exists lottery_sales_request_idx on public.lottery_sales (request_id) where request_id is not null;

-- Con un parámetro más es otra función: se quita la de antes para que no haya dos
drop function if exists public.lottery_register_sale(uuid, text, text, text, integer, integer[], integer, public.payment_method, uuid, public.notification_channel, text, boolean);
drop function if exists public.lottery_register_sale(uuid, text, text, text, integer, integer[], integer, public.payment_method, uuid, public.notification_channel, text, boolean, uuid);
CREATE FUNCTION public.lottery_register_sale(p_campaign_id uuid, p_buyer_name text, p_buyer_phone text, p_buyer_email text, p_quantity integer, p_share_numbers integer[] DEFAULT NULL::integer[], p_paid_cents integer DEFAULT 0, p_payment_method payment_method DEFAULT 'cash'::payment_method, p_seller_id uuid DEFAULT NULL::uuid, p_preferred_channel notification_channel DEFAULT NULL::notification_channel, p_notes text DEFAULT NULL::text, p_marketing_consent boolean DEFAULT false, p_request_id uuid DEFAULT NULL::uuid)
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

  -- 5.48.0 · El mismo envío otra vez (se cortó la red y no llegó la respuesta): se devuelve la venta que ya se guardó.
  -- Va después del bloqueo del sorteo: dos envíos a la vez se esperan y el segundo encuentra la del primero.
  if p_request_id is not null then
    select * into v_sale from public.lottery_sales where request_id = p_request_id;
    if found then
      if v_sale.created_by is distinct from auth.uid() or v_sale.campaign_id <> p_campaign_id then
        raise exception 'Esta venta no se puede guardar así. Vuelve a abrir «Vender» y apúntala de nuevo';
      end if;
      if v_sale.quantity <> p_quantity or v_sale.seller_id <> v_seller
         or not exists (select 1 from public.buyers b where b.id = v_sale.buyer_id
                          and public.buyer_name_key(b.full_name) = public.buyer_name_key(p_buyer_name))
         or (p_share_numbers is not null and exists (
              select 1 from unnest(p_share_numbers) x where not exists (
                select 1 from public.lottery_shares sh where sh.sale_id = v_sale.id and sh.share_number = x))) then
        raise exception 'La venta % ya se guardó antes de estos cambios. Mírala en «Mis ventas»; si es otra venta, vuelve a abrir «Vender»', v_sale.reference;
      end if;
      return v_sale;
    end if;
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
    preferred_channel, notes, request_id
  ) values (
    p_campaign_id,
    v_ref,
    v_buyer_id, v_seller, p_quantity, v_campaign.price_cents, v_campaign.price_cents * p_quantity,
    p_preferred_channel, nullif(trim(p_notes), ''), p_request_id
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
revoke execute on function public.lottery_register_sale(uuid, text, text, text, integer, integer[], integer, public.payment_method, uuid, public.notification_channel, text, boolean, uuid) from public, anon;
grant execute on function public.lottery_register_sale(uuid, text, text, text, integer, integer[], integer, public.payment_method, uuid, public.notification_channel, text, boolean, uuid) to authenticated, service_role;

drop policy if exists matches_delete on public.matches;
create policy matches_delete on public.matches for delete to authenticated
  using (
    (select public.has_perm('matches', 'delete'))
    and (
      (select public.is_superadmin())
      or (status <> 'played' and not exists (select 1 from public.match_appearances a where a.match_id = matches.id))
    )
  );

alter table public.finance_movements alter column op_date set default (now() at time zone 'Europe/Madrid')::date;
CREATE OR REPLACE FUNCTION public.finance_import_campaign(p_campaign_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c        public.lottery_campaigns;
  v_paid   bigint;
  v_done   bigint;
  v_diff   bigint;
  v_cat    uuid;
  v_id     uuid;
begin
  if not public.has_perm('finances', 'create') then
    raise exception 'No tienes permiso para apuntar movimientos' using errcode = '42501';
  end if;
  select * into c from public.lottery_campaigns where id = p_campaign_id for update;
  if not found then
    raise exception 'El sorteo no existe';
  end if;
  if not c.to_finances then
    raise exception 'Este sorteo no se lleva a Finanzas (se cambia en «Editar»)';
  end if;
  select coalesce(sum(paid_cents), 0) into v_paid from public.lottery_sales
   where campaign_id = p_campaign_id and cancelled_at is null;
  select coalesce(sum(case kind when 'income' then amount_cents else -amount_cents end), 0) into v_done
    from public.finance_movements where campaign_id = p_campaign_id and voided_at is null;
  v_diff := v_paid - v_done;
  if v_diff = 0 then
    raise exception 'Todo lo cobrado en este sorteo ya está en Finanzas';
  end if;

  if v_diff > 0 then
    select id into v_cat from public.finance_categories where kind = 'income' and active
     order by (name ilike 'loter%' or name ilike '%rifa%') desc, sort limit 1;
  else
    select id into v_cat from public.finance_categories where kind = 'expense' and active
     order by (name ilike 'otros%') desc, sort limit 1;
  end if;

  insert into public.finance_movements (kind, op_date, concept, category_id, amount_cents, method, counterparty, notes, campaign_id, created_by)
  values (
    case when v_diff > 0 then 'income'::public.finance_kind else 'expense'::public.finance_kind end,
    (now() at time zone 'Europe/Madrid')::date, -- 5.48.0 · la base de datos va en UTC: de madrugada salía el día anterior
    case when v_diff > 0 then 'Recaudación · ' else 'Devoluciones · ' end || c.name,
    v_cat, abs(v_diff), 'cash', 'Sorteos',
    case when v_done = 0 then 'Pasado desde Sorteos.'
         else 'Pasado desde Sorteos (diferencia con lo ya apuntado: ' || to_char(v_done / 100.0, 'FM999G999G990D00') || ' €).' end,
    p_campaign_id, auth.uid()
  ) returning id into v_id;
  return v_id;
end;
$function$;

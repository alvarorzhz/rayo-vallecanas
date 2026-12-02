-- =====================================================================
-- 4.45.0 · Vendedores sin acceso (por ejemplo, un bar patrocinador)
--
-- Un vendedor externo es una persona o negocio que vende papeletas impresas
-- pero no entra en la app. Por dentro es un usuario normal (así las ventas,
-- talonarios, cuentas y el ranking funcionan igual), pero con el acceso
-- deshabilitado para siempre y apuntado en `lottery_external_sellers`.
--
-- · Sus talonarios RESERVAN los números: nadie más puede venderlos.
-- · Un gestor apunta lo que ha vendido (sin teléfono del comprador si no lo hay).
-- · «Devolver los no vendidos» deja libres los que le sobran.
-- =====================================================================

-- 1) Quién es vendedor externo
create table if not exists public.lottery_external_sellers (
  profile_id  uuid primary key references public.profiles (id) on delete cascade,
  sponsor_id  uuid references public.sponsors (id) on delete set null,
  phone       text check (phone is null or length(phone) <= 30),
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
alter table public.lottery_external_sellers enable row level security;
drop policy if exists external_sellers_select on public.lottery_external_sellers;
create policy external_sellers_select on public.lottery_external_sellers for select to authenticated
  using ((select public.has_perm('lottery_admin', 'read')));
-- Escritura solo con la función de abajo
revoke insert, update, delete on public.lottery_external_sellers from anon, authenticated;

drop trigger if exists audit_lottery_external_sellers on public.lottery_external_sellers;
create trigger audit_lottery_external_sellers after insert or update or delete on public.lottery_external_sellers
  for each row execute function public.audit_trigger();

create or replace function public.lottery_is_external(p_profile uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.lottery_external_sellers where profile_id = p_profile)
$$;

-- 2) Talonario devuelto: los números que no vendió ya no son suyos
alter table public.lottery_booklets add column if not exists released_at timestamptz;

-- 3) Compradores sin teléfono ni correo (los de las papeletas del bar).
--    La obligación sigue en lottery_register_sale para el resto de ventas.
do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
     where conrelid = 'public.buyers'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%phone%' and pg_get_constraintdef(oid) ilike '%email%'
  loop
    execute format('alter table public.buyers drop constraint %I', r.conname);
  end loop;
end $$;

-- 4) Los números de un talonario de vendedor externo quedan reservados.
--    Un disparador en las participaciones lo mantiene solo: al crear el talonario,
--    al anular una venta suya (vuelve a reservado, no a libre) y al quitar o devolver
--    el talonario (vuelve a libre).
create or replace function public.lottery_share_external_reserve()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_ext_new boolean := false;
begin
  if new.status not in ('available', 'reserved') then
    return new;
  end if;
  if new.booklet_id is not null then
    select true into v_ext_new
      from public.lottery_booklets b
      join public.lottery_external_sellers e on e.profile_id = b.seller_id
     where b.id = new.booklet_id and b.released_at is null;
    v_ext_new := coalesce(v_ext_new, false);
  end if;
  if new.status = 'available' and v_ext_new then
    new.status := 'reserved';
  elsif new.status = 'reserved' and old.status = 'reserved' and not v_ext_new
        and old.booklet_id is not null and old.booklet_id is distinct from new.booklet_id
        and exists (select 1 from public.lottery_booklets b
                      join public.lottery_external_sellers e on e.profile_id = b.seller_id
                     where b.id = old.booklet_id) then
    new.status := 'available';
  end if;
  return new;
end;
$$;
drop trigger if exists lottery_shares_external_reserve on public.lottery_shares;
create trigger lottery_shares_external_reserve before update on public.lottery_shares
  for each row execute function public.lottery_share_external_reserve();

-- 4b) El talonario de un vendedor externo solo puede llevar números libres
create or replace function public.lottery_booklet_assign()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_total int;
  v_busy  text;
begin
  select total_shares into v_total from public.lottery_campaigns where id = new.campaign_id;
  if new.to_number > v_total then
    raise exception 'El talonario supera el total de participaciones (%)', v_total;
  end if;
  if exists (select 1 from public.lottery_shares
              where campaign_id = new.campaign_id
                and share_number between new.from_number and new.to_number
                and booklet_id is not null) then
    raise exception 'El rango %-% se solapa con otro talonario', new.from_number, new.to_number;
  end if;
  if public.lottery_is_external(new.seller_id) then
    select string_agg(share_number::text, ', ' order by share_number) into v_busy
      from public.lottery_shares
     where campaign_id = new.campaign_id and share_number between new.from_number and new.to_number
       and status <> 'available';
    if v_busy is not null then
      raise exception 'En ese rango hay números ya vendidos o reservados: %', v_busy;
    end if;
  end if;
  update public.lottery_shares set booklet_id = new.id
   where campaign_id = new.campaign_id and share_number between new.from_number and new.to_number;
  insert into public.lottery_campaign_sellers (campaign_id, user_id)
  values (new.campaign_id, new.seller_id) on conflict do nothing;
  return new;
end;
$$;

-- 5) Talonarios: el de un vendedor externo no se cambia de vendedor ni de rango
--    (se quita o se devuelve y se crea otro). Así nunca quedan reservas sueltas.
create or replace function public.lottery_update_booklet(
  p_id uuid, p_seller_id uuid, p_from int, p_to int, p_label text default null
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_b      public.lottery_booklets;
  v_total  int;
  v_sold   int;
  v_out    text;
begin
  if not public.has_perm('lottery_admin', 'update') then
    raise exception 'No tienes permiso para cambiar talonarios' using errcode = '42501';
  end if;
  select * into v_b from public.lottery_booklets where id = p_id for update;
  if not found then raise exception 'El talonario no existe'; end if;
  if public.lottery_is_external(v_b.seller_id) or public.lottery_is_external(p_seller_id) then
    if v_b.seller_id is distinct from p_seller_id or v_b.from_number <> p_from or v_b.to_number <> p_to then
      raise exception 'Los talonarios de vendedores sin acceso no se cambian: quítalo (o devuelve los no vendidos) y crea otro';
    end if;
  end if;
  if v_b.released_at is not null then
    raise exception 'Este talonario ya se devolvió: crea uno nuevo';
  end if;
  select total_shares into v_total from public.lottery_campaigns where id = v_b.campaign_id for update;
  if p_from is null or p_to is null or p_from < 1 or p_to < p_from then
    raise exception 'El rango no es válido';
  end if;
  if p_to > v_total then
    raise exception 'El talonario supera el total de números (%)', v_total;
  end if;

  select count(*) into v_sold from public.lottery_shares where booklet_id = p_id and status = 'sold';
  if v_sold > 0 and p_seller_id is distinct from v_b.seller_id then
    raise exception 'Ya tiene % vendidos: no se puede pasar a otro vendedor (anula esas ventas antes)', v_sold;
  end if;
  select string_agg(share_number::text, ', ' order by share_number) into v_out
    from public.lottery_shares where booklet_id = p_id and status = 'sold' and share_number not between p_from and p_to;
  if v_out is not null then
    raise exception 'Hay números vendidos que se quedarían fuera del talonario: %', v_out;
  end if;
  if exists (select 1 from public.lottery_shares
              where campaign_id = v_b.campaign_id and share_number between p_from and p_to
                and booklet_id is not null and booklet_id <> p_id) then
    raise exception 'El rango %-% se solapa con otro talonario', p_from, p_to;
  end if;

  update public.lottery_shares set booklet_id = null
   where booklet_id = p_id and share_number not between p_from and p_to;
  update public.lottery_shares set booklet_id = p_id
   where campaign_id = v_b.campaign_id and share_number between p_from and p_to;
  update public.lottery_booklets
     set seller_id = p_seller_id, from_number = p_from, to_number = p_to, label = nullif(left(trim(p_label), 80), '')
   where id = p_id;
  insert into public.lottery_campaign_sellers (campaign_id, user_id)
  values (v_b.campaign_id, p_seller_id) on conflict do nothing;
  perform public.log_action('UPDATE', 'lottery_booklets', p_id::text, jsonb_build_object(
    'antes', jsonb_build_object('vendedor', v_b.seller_id, 'desde', v_b.from_number, 'hasta', v_b.to_number),
    'ahora', jsonb_build_object('vendedor', p_seller_id, 'desde', p_from, 'hasta', p_to)));
end;
$$;

-- 6) Devolver lo que no ha vendido un vendedor externo: esos números vuelven a estar libres
create or replace function public.lottery_release_booklet(p_id uuid)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  v_b     public.lottery_booklets;
  v_count int;
begin
  if not public.has_perm('lottery_admin', 'update') then
    raise exception 'No tienes permiso para devolver talonarios' using errcode = '42501';
  end if;
  select * into v_b from public.lottery_booklets where id = p_id for update;
  if not found then raise exception 'El talonario no existe'; end if;
  if not public.lottery_is_external(v_b.seller_id) then
    raise exception 'Solo se devuelven los talonarios de vendedores sin acceso';
  end if;
  if v_b.released_at is not null then
    raise exception 'Este talonario ya se devolvió';
  end if;
  update public.lottery_booklets set released_at = now() where id = p_id;
  update public.lottery_shares set booklet_id = null
   where booklet_id = p_id and status in ('available', 'reserved');
  get diagnostics v_count = row_count;
  perform public.log_action('RELEASE', 'lottery_booklets', p_id::text, jsonb_build_object(
    'vendedor', v_b.seller_id, 'desde', v_b.from_number, 'hasta', v_b.to_number, 'liberados', v_count));
  return v_count;
end;
$$;

-- 7a) El alta de un vendedor externo deshabilita su acceso aunque quien lo hace no
--     gestione usuarios: la función de abajo lo avisa con una marca de la transacción.
create or replace function public.guard_profile_update()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if current_setting('rayo.external_setup', true) = 'on' and new.active = false
     and new.role is not distinct from old.role and new.custom_role_id is not distinct from old.custom_role_id then
    return new;
  end if;
  if (new.role is distinct from old.role or new.active is distinct from old.active
      or new.custom_role_id is distinct from old.custom_role_id) then
    if not public.has_perm('users', 'update') then
      raise exception 'No tienes permiso para cambiar roles' using errcode = '42501';
    end if;
    if new.role = 'superadmin' and not public.is_superadmin() then
      raise exception 'Solo un superadministrador puede nombrar otro superadministrador' using errcode = '42501';
    end if;
    if old.role = 'superadmin' and not public.is_superadmin() then
      raise exception 'Solo un superadministrador puede modificar a otro superadministrador' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- 7) Dar de alta un vendedor externo. El usuario (sin contraseña conocida y con el
--    acceso bloqueado) lo crea antes el servidor; aquí se marca como externo.
--    Solo vale para un usuario recién creado que nunca ha entrado, para que nadie
--    pueda convertir a un compañero en «externo».
create or replace function public.lottery_setup_external_seller(
  p_profile_id uuid, p_name text, p_phone text default null, p_sponsor_id uuid default null, p_campaign_id uuid default null
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_name text := left(trim(coalesce(p_name, '')), 80);
begin
  if not public.has_perm('lottery_admin', 'update') then
    raise exception 'No tienes permiso para añadir vendedores' using errcode = '42501';
  end if;
  if length(v_name) < 2 then
    raise exception 'Escribe el nombre del vendedor';
  end if;
  if not exists (
    select 1 from auth.users u
     where u.id = p_profile_id and u.last_sign_in_at is null
       and u.created_at > now() - interval '10 minutes'
       and u.email like 'vendedor-%@externos.invalid'
  ) then
    raise exception 'Ese usuario no se puede convertir en vendedor sin acceso';
  end if;
  perform set_config('rayo.external_setup', 'on', true);
  update public.profiles set full_name = v_name, active = false, phone = nullif(trim(p_phone), '')
   where id = p_profile_id;
  perform set_config('rayo.external_setup', 'off', true);
  insert into public.lottery_external_sellers (profile_id, sponsor_id, phone)
  values (p_profile_id, p_sponsor_id, nullif(left(trim(p_phone), 30), ''))
  on conflict (profile_id) do nothing;
  if p_campaign_id is not null then
    insert into public.lottery_campaign_sellers (campaign_id, user_id)
    values (p_campaign_id, p_profile_id) on conflict do nothing;
  end if;
end;
$$;

-- 8) Ventas: las de un vendedor externo las apunta un gestor, con los números de su
--    talonario (reservados) y sin obligar a dar teléfono o correo del comprador.
create or replace function public.lottery_register_sale(
  p_campaign_id        uuid,
  p_buyer_name         text,
  p_buyer_phone        text,
  p_buyer_email        text,
  p_quantity           int,
  p_share_numbers      int[] default null,     -- modo manual, o talonario si el vendedor elige
  p_paid_cents         int default 0,
  p_payment_method     public.payment_method default 'cash',
  p_seller_id          uuid default null,      -- la directiva puede registrar en nombre de otro
  p_preferred_channel  public.notification_channel default null,
  p_notes              text default null,
  p_marketing_consent  boolean default false
)
returns public.lottery_sales
language plpgsql security definer set search_path = public
as $$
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

  -- Comprador: reutiliza si ya existe con el mismo email o teléfono (sin ninguno, siempre uno nuevo)
  select id into v_buyer_id from public.buyers
   where (v_email is not null and lower(email) = v_email)
      or (v_phone is not null and phone = v_phone)
   order by created_at limit 1;
  if v_buyer_id is null then
    insert into public.buyers (full_name, phone, email, marketing_consent)
    values (trim(p_buyer_name), v_phone, v_email, coalesce(p_marketing_consent, false))
    returning id into v_buyer_id;
  else
    update public.buyers
       set full_name = trim(p_buyer_name),
           phone = coalesce(v_phone, phone),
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
$$;

revoke execute on function public.lottery_is_external(uuid) from public, anon;
revoke execute on function public.guard_profile_update() from public, anon, authenticated;
revoke execute on function public.lottery_booklet_assign() from public, anon, authenticated;
revoke execute on function public.lottery_share_external_reserve() from public, anon, authenticated;
revoke execute on function public.lottery_update_booklet(uuid, uuid, int, int, text) from public, anon;
revoke execute on function public.lottery_release_booklet(uuid) from public, anon;
revoke execute on function public.lottery_setup_external_seller(uuid, text, text, uuid, uuid) from public, anon;
revoke execute on function public.lottery_register_sale from public, anon;
grant execute on function public.lottery_is_external(uuid) to authenticated;
grant execute on function public.lottery_update_booklet(uuid, uuid, int, int, text) to authenticated;
grant execute on function public.lottery_release_booklet(uuid) to authenticated;
grant execute on function public.lottery_setup_external_seller(uuid, text, text, uuid, uuid) to authenticated;
grant execute on function public.lottery_register_sale to authenticated;

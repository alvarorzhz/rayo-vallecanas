-- =====================================================================
-- 4.42.0 · Sorteos que no van a Finanzas.
--
-- Cada sorteo dice si su recaudación se lleva a Finanzas (lo normal, y lo
-- que tienen todos los que ya existen). Si no, el sorteo sigue contando
-- sus ventas, cobros y vendedores como siempre, pero no se ofrece
-- «Pasar a Finanzas» y la función que lo pasa lo rechaza. Lo que ya se
-- hubiera pasado antes de quitarlo se queda en Finanzas tal cual.
-- =====================================================================

alter table public.lottery_campaigns
  add column if not exists to_finances boolean not null default true;

comment on column public.lottery_campaigns.to_finances is
  'Si la recaudación del sorteo se pasa a Finanzas (botón «Pasar a Finanzas»). false: el dinero no es del club o se lleva aparte.';

create or replace function public.finance_campaign_status(p_campaign_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.has_perm('finances', 'read') then
    raise exception 'No tienes permiso' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'to_finances', coalesce((select to_finances from public.lottery_campaigns where id = p_campaign_id), true),
    'paid_cents', (select coalesce(sum(paid_cents), 0) from public.lottery_sales
                    where campaign_id = p_campaign_id and cancelled_at is null),
    'transferred_cents', (select coalesce(sum(case kind when 'income' then amount_cents else -amount_cents end), 0)
                    from public.finance_movements where campaign_id = p_campaign_id and voided_at is null),
    'last_at', (select max(created_at) from public.finance_movements where campaign_id = p_campaign_id and voided_at is null)
  );
end;
$$;

create or replace function public.finance_import_campaign(p_campaign_id uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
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
    current_date,
    case when v_diff > 0 then 'Recaudación · ' else 'Devoluciones · ' end || c.name,
    v_cat, abs(v_diff), 'cash', 'Sorteos',
    case when v_done = 0 then 'Pasado desde Sorteos.'
         else 'Pasado desde Sorteos (diferencia con lo ya apuntado: ' || to_char(v_done / 100.0, 'FM999G999G990D00') || ' €).' end,
    p_campaign_id, auth.uid()
  ) returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.finance_campaign_status(uuid) from anon;
revoke execute on function public.finance_import_campaign(uuid) from anon;

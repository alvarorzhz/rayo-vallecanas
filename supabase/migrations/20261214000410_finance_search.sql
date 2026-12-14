-- 4.70.0 · Buscador de Finanzas → Movimientos sin tildes y por importe.
--
-- Antes se buscaba con ilike en el concepto, la persona y las observaciones, con tildes: «Jose» no encontraba a
-- «José» y no había forma de buscar «25 €». Ahora:
-- · finance_search(movimiento): texto sin tildes ni mayúsculas del concepto, la persona o proveedor, las
--   observaciones y el nombre de la categoría. Es un «campo calculado» de PostgREST: se puede filtrar con
--   ?finance_search=ilike.*palabra* sin ser una columna (no sale en select *, ni en la auditoría, ni en las copias).
-- · Un importe («25», «25,50», «25€») lo resuelve la app: busca ese importe exacto o ese texto.
-- Security invoker: cada uno solo encuentra los movimientos que ya podía ver (RLS de finance_movements).

create or replace function public.finance_search(m public.finance_movements)
returns text
language sql stable parallel safe
set search_path = ''
as $$
  select public.search_text(concat_ws(' ', m.concept, m.counterparty, m.notes,
    (select c.name from public.finance_categories c where c.id = m.category_id)))
$$;
revoke all on function public.finance_search(public.finance_movements) from public, anon;
grant execute on function public.finance_search(public.finance_movements) to authenticated;

-- 4.46.6 · Huella de la base de datos para comparar producción con el repositorio.
--
-- Las migraciones de producción se ejecutan a mano en el SQL Editor, así que Supabase no las apunta solo.
-- schema_fingerprint() devuelve una huella (md5) de cada pieza del esquema: funciones (con sus permisos),
-- políticas, columnas, disparadores, índices, tipos, tablas y cajones de archivos, más la lista de
-- migraciones apuntadas. Se compara con la del Supabase local (scripts/comparar-bd.mjs) para saber si
-- producción tiene exactamente lo que dice el repositorio.
--
-- Solo lee el catálogo (no lee datos) y solo la puede llamar la clave de servicio.
-- Para verla a mano: select kind || '|' || name || '|' || hash from jsonb_to_recordset(public.schema_fingerprint()) as x(kind text, name text, hash text);

-- Devuelve un solo valor jsonb ([{kind, name, hash}, …]) y no una tabla: la API corta las tablas en 1000 filas
-- y la huella tiene más de 1300.
create or replace function public.schema_fingerprint()
returns jsonb
language sql stable security definer set search_path = public, pg_catalog
as $$
select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'name', name, 'hash', hash) order by kind, name), '[]'::jsonb)
from (
  -- Las funciones se comparan sin los comentarios «--» ni los \r del SQL Editor (Windows), que no cambian nada
  select 'funcion', p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
         md5(regexp_replace(regexp_replace(replace(pg_get_functiondef(p.oid), chr(13), ''), '^\s*--[^\n]*\n', '', 'gn'),
                            '[ \t]*--[^\n'']*$', '', 'gn') || coalesce(p.proacl::text, ''))
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind in ('f', 'p')
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  union all
  select 'politica', schemaname || '.' || tablename || '.' || policyname,
         md5(cmd || roles::text || coalesce(qual, '') || coalesce(with_check, '') || permissive)
  from pg_policies where schemaname in ('public', 'storage')
  union all
  select 'columna', table_name || '.' || column_name,
         md5(data_type || coalesce(udt_name, '') || is_nullable || coalesce(column_default, ''))
  from information_schema.columns where table_schema = 'public'
  union all
  select 'disparador', c.relname || '.' || t.tgname, md5(pg_get_triggerdef(t.oid))
  from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and not t.tgisinternal
  union all
  select 'indice', indexname, md5(indexdef) from pg_indexes where schemaname = 'public'
  union all
  select 'tipo', t.typname, md5(string_agg(e.enumlabel, ',' order by e.enumsortorder))
  from pg_type t join pg_enum e on e.enumtypid = t.oid join pg_namespace n on n.oid = t.typnamespace
  where n.nspname = 'public' group by t.typname
  union all
  select 'tabla', c.relname, md5(c.relrowsecurity::text || coalesce(c.relacl::text, ''))
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'v')
  union all
  select 'cajon', b.id, md5(b.public::text) from storage.buckets b
  union all
  -- Migraciones apuntadas, como el nombre del archivo sin «.sql». Las primeras de producción (noviembre de 2026)
  -- se apuntaron con la hora de ejecución y el archivo en el nombre: salen aparte como «antiguas»
  select case when m.name like '2026%' then 'migracion-antigua' else 'migracion' end,
         case when m.name like '2026%' then m.name else m.version || '_' || m.name end, ''
  from supabase_migrations.schema_migrations m
) as piezas (kind, name, hash)
$$;

revoke execute on function public.schema_fingerprint() from public, anon, authenticated;
grant execute on function public.schema_fingerprint() to service_role;

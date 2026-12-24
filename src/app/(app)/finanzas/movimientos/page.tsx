import Link from "next/link";
import { FileSpreadsheet, FileText } from "lucide-react";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { euros } from "@/lib/comun/format";
import { Empty, PageHeader } from "@/components/ui";
import { Pager } from "@/components/pager";
import { MovementsTable } from "@/components/finance/movements-table";
import { MOVEMENT_SELECT, type Category, type MovementRow } from "@/lib/finanzas/finance";
import { seasonOf } from "@/lib/comun/season";
import { applyFilters, filtersQuery, parseFilters, periodLabel, type FinanceFilterParams } from "@/lib/finanzas/finance-filters";
import { must } from "@/lib/comun/db-result";
import { FilterToggle, SearchResultLine } from "@/components/search-toggle";

export const metadata = { title: "Movimientos" };
const PAGE = 50;

export default async function MovementsPage({ searchParams }: { searchParams: Promise<FinanceFilterParams & { p?: string }> }) {
  const sp = await searchParams;
  await requirePerm("finances");
  const supabase = await createClient();
  const f = parseFilters(sp);
  const page = Math.max(1, Number(sp.p) || 1);

  const query = applyFilters(
    supabase.from("finance_movements").select(MOVEMENT_SELECT, { count: "exact" }),
    f,
  ).order("op_date", { ascending: false }).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  const totals = applyFilters(supabase.from("finance_movements").select("kind, amount_cents"), f, { includeVoided: false });

  const [{ data: rows, count }, { data: tot }, { data: cats }, { data: seasons }] = await Promise.all([
    query.returns<MovementRow[]>().then((r) => must(r, "No se han podido leer los movimientos")),
    totals.returns<{ kind: string; amount_cents: number }[]>().then((r) => must(r, "No se han podido sumar los movimientos")),
    supabase.from("finance_categories").select("*").order("kind").order("sort").order("name").returns<Category[]>(),
    supabase.rpc("finance_seasons"),
  ]);
  let inc = 0, exp = 0;
  for (const r of tot ?? []) {
    if (r.kind === "income") inc += r.amount_cents;
    else exp += r.amount_cents;
  }
  // 4.70.0 · El cuadro de filtros va plegado tras la lupa; sale abierto si hay algún filtro puesto
  const filtering = !!(sp.q?.trim() || sp.tipo || sp.cat || sp.desde || sp.hasta || sp.anulados || sp.t);
  const seasonValue = f.from || f.to ? "" : f.season ?? "todas";

  return (
    <>
      <PageHeader title="Movimientos" subtitle={periodLabel(f)} back={{ href: "/finanzas", label: "Finanzas" }}
        actions={
          <>
            <FilterToggle target="filtros" active={filtering} />
            <a href={`/api/finanzas/exportar?${filtersQuery(sp, { formato: "xlsx" })}`} className="btn-ghost"><FileSpreadsheet size={16} /> Excel</a>
            <a href={`/api/finanzas/exportar?${filtersQuery(sp, { formato: "pdf" })}`} target="_blank" rel="noopener" className="btn-ghost"><FileText size={16} /> PDF</a>
          </>
        } />
      <form id="filtros" hidden={!filtering} role="search" className="card search-pop mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end [&[hidden]]:hidden">
        <div>
          <label className="label" htmlFor="t">Temporada</label>
          <select id="t" name="t" defaultValue={seasonValue} className="input">
            {seasonValue === "" && <option value="">Por fechas</option>}
            {[...new Set([...((seasons as string[]) ?? []), seasonOf()])].sort().reverse().map((x) => <option key={x} value={x}>{x}</option>)}
            <option value="todas">Todas</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="desde">Desde</label>
          <input id="desde" name="desde" type="date" defaultValue={f.from ?? ""} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="hasta">Hasta</label>
          <input id="hasta" name="hasta" type="date" defaultValue={f.to ?? ""} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="tipo">Tipo</label>
          <select id="tipo" name="tipo" defaultValue={sp.tipo ?? ""} className="input">
            <option value="">Ingresos y gastos</option>
            <option value="ingreso">Solo ingresos</option>
            <option value="gasto">Solo gastos</option>
          </select>
        </div>
        <div className="sm:col-span-2 lg:col-span-2">
          <label className="label" htmlFor="cat">Categoría</label>
          <select id="cat" name="cat" defaultValue={f.cat ?? ""} className="input">
            <option value="">Todas</option>
            <optgroup label="Ingresos">{cats?.filter((c) => c.kind === "income").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
            <optgroup label="Gastos">{cats?.filter((c) => c.kind === "expense").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
          </select>
        </div>
        <div className="sm:col-span-2 lg:col-span-4">
          <label className="label" htmlFor="q">Buscar</label>
          <input id="q" name="q" type="search" enterKeyHint="search" defaultValue={f.q} maxLength={60} className="input" placeholder="Concepto, persona, categoría o importe (25,50)…" />
        </div>
        <div className="flex items-center gap-3 sm:col-span-2">
          <label className="flex items-center gap-1.5 text-sm text-negro/70">
            <input type="checkbox" name="anulados" value="1" defaultChecked={f.voided} className="accent-rojo" /> Ver anulados
          </label>
          <button className="btn-dark flex-1">Filtrar</button>
          <Link href="/finanzas/movimientos" className="text-sm font-semibold text-negro/65 hover:text-rojo">Limpiar</Link>
        </div>
        <p className="text-xs text-negro/65 sm:col-span-2 lg:col-span-6">Si pones fechas, se usan en lugar de la temporada.</p>
      </form>
      {f.q && (
        <SearchResultLine clearHref={`/finanzas/movimientos?${filtersQuery({ ...sp, q: undefined, p: undefined } as typeof sp)}`}>
          {count === 1 ? "1 movimiento" : `${count ?? 0} movimientos`} con «{f.q}»
        </SearchResultLine>
      )}

      {/* 5.26.0 · El resumen, como el marcador de la taquilla */}
      <dl className="mb-4 grid grid-cols-3 divide-x divide-white/10 overflow-hidden rounded-2xl border-t-4 border-rojo bg-negro text-white shadow-lg">
        {[
          { k: "Ingresos", v: euros(inc), tone: "text-green-400" },
          { k: "Gastos", v: `−${euros(exp)}`, tone: "text-red-400" },
          { k: "Resultado", v: euros(inc - exp), tone: inc >= exp ? "text-dorado" : "text-red-400" },
        ].map((x) => (
          <div key={x.k} className="min-w-0 px-3 py-3 sm:px-5">
            <dt className={`text-[11px] font-bold uppercase tracking-wider ${x.tone}`}>{x.k}</dt>
            <dd className="sport mt-0.5 text-lg leading-tight font-black tabular-nums sm:text-2xl">{x.v}</dd>
          </div>
        ))}
      </dl>

      <section className="card">
        {rows?.length ? <MovementsTable rows={rows} /> : <Empty art="flag" title="El linier no ve nada">No hay movimientos con estos filtros.</Empty>}
        <Pager page={page} pageSize={PAGE} total={count ?? 0} href={(p) => `/finanzas/movimientos?${filtersQuery(sp, { p: String(p) })}`} />
      </section>
    </>
  );
}

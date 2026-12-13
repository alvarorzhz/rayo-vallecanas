import Link from "next/link";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { MovementForm } from "@/components/finance/movement-form";
import { fetchMovementLinks } from "@/lib/finanzas/finance-links";
import { kindFromSlug, type Category } from "@/lib/finanzas/finance";
import { today } from "@/lib/comun/dates";
import { createMovement } from "../actions";
import { PiggyFlash } from "@/components/fx/piggy-flash";

export const metadata = { title: "Nuevo movimiento" };

export default async function NewMovementPage({ searchParams }: { searchParams: Promise<{ tipo?: string; ok?: string; concepto?: string; categoria?: string }> }) {
  const sp = await searchParams;
  await requirePerm("finances", "create");
  const kind = kindFromSlug(sp.tipo) ?? "expense";
  const supabase = await createClient();
  const [{ data: cats }, links] = await Promise.all([
    supabase.from("finance_categories").select("*").eq("kind", kind).order("sort").order("name").returns<Category[]>(),
    kind === "income" ? fetchMovementLinks(supabase) : Promise.resolve(undefined),
  ]);
  const income = kind === "income";
  // 4.29.0 · Desde Material («Apuntar la compra»): concepto y categoría ya puestos (solo la primera vez, no tras «Guardar»)
  const prefill = sp.ok ? undefined : {
    concept: sp.concepto?.slice(0, 200),
    categoryId: sp.categoria ? (cats ?? []).find((c) => c.active && c.name.toLowerCase() === sp.categoria!.toLowerCase())?.id : undefined,
  };
  return (
    <>
      <PageHeader title={income ? "Nuevo ingreso" : "Nuevo gasto"} back={{ href: "/finanzas", label: "Finanzas" }}
        actions={
          <Link href={`/finanzas/nuevo?tipo=${income ? "gasto" : "ingreso"}`} className="btn-ghost">
            Cambiar a {income ? "gasto" : "ingreso"}
          </Link>
        } />
      {sp.ok && <PiggyFlash kind={kind} text="Guardado. Puedes apuntar el siguiente." playKey={null} />}
      <MovementForm key={`${kind}-${sp.ok ?? ""}`} kind={kind} categories={cats ?? []} action={createMovement} today={today()} links={links} prefill={prefill} />
    </>
  );
}

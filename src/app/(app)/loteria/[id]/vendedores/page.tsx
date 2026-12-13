import { notFound } from "next/navigation";
import { X } from "lucide-react";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABEL } from "@/lib/sistema/roles";
import { Empty, PageHeader } from "@/components/ui";
import { BookletForm, BookletRow } from "@/components/lottery/client-forms";
import { ConfirmRemove } from "@/components/confirm-remove";
import { ExternalSellerForm } from "@/components/lottery/external-seller";
import { addBooklet, addExternalSeller, assignSellers, deleteBooklet, removeSeller, updateBooklet } from "../../actions";

export const metadata = { title: "Vendedores" };

export default async function SellersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requirePerm("lottery_admin", "read");
  const canEdit = s.can("lottery_admin", "update");
  const supabase = await createClient();
  const { data: c } = await supabase.from("lottery_campaigns").select("id, name, numbering_mode, total_shares").eq("id", id).single();
  if (!c) notFound();

  const [{ data: assigned }, { data: everyone }, { data: booklets }, { data: externals }, { data: sponsors }] = await Promise.all([
    supabase.from("lottery_campaign_sellers").select("user_id").eq("campaign_id", id),
    supabase.from("member_directory").select("id, full_name, role, active").order("full_name"),
    supabase.from("lottery_booklets").select("*").eq("campaign_id", id).order("from_number"),
    // 4.45.0 · Vendedores sin acceso (un bar patrocinador…): usuarios con el acceso bloqueado
    supabase.from("lottery_external_sellers").select("profile_id"),
    canEdit ? supabase.from("sponsors").select("id, name, contact_phone").eq("active", true).order("sort").order("name") : Promise.resolve({ data: [] }),
  ]);
  const externalIds = new Set((externals ?? []).map((e) => e.profile_id as string));
  const members = (everyone ?? []).filter((m) => m.active || externalIds.has(m.id));
  const assignedIds = new Set((assigned ?? []).map((a) => a.user_id));
  const sellers = members.filter((m) => assignedIds.has(m.id));
  const others = members.filter((m) => !assignedIds.has(m.id));
  const nameOf = new Map((everyone ?? []).map((m) => [m.id, m.full_name]));
  // 4.31.1 · Lo que lleva vendido cada talonario
  const soldCounts = await Promise.all((booklets ?? []).map((b) =>
    supabase.from("lottery_shares").select("id", { count: "exact", head: true }).eq("booklet_id", b.id).eq("status", "sold").then((r) => r.count ?? 0)));

  return (
    <>
      <PageHeader title="Vendedores" subtitle={c.name} back={{ href: `/loteria/${id}`, label: c.name }} />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-bold">Asignados ({sellers.length})</h2>
          {sellers.length ? (
            <ul className="divide-y divide-black/5">
              {sellers.map((m) => (
                <li key={m.id} className="flex items-center justify-between py-2">
                  <div>
                    <div className="font-semibold">{m.full_name}</div>
                    <div className="text-xs text-negro/65">{externalIds.has(m.id) ? "Sin acceso a la app · papeletas impresas" : ROLE_LABEL[m.role]}</div>
                  </div>
                  {canEdit && (
                    <ConfirmRemove action={removeSeller.bind(null, id, m.id)} question={`¿Quitar a ${m.full_name} de los vendedores de este sorteo?`} label={`Quitar a ${m.full_name}`}
                      className="rounded-lg p-2 text-negro/60 hover:bg-rojo/10 hover:text-rojo"><X size={16} /></ConfirmRemove>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty art="bench" title="Banquillo vacío">Nadie asignado todavía.</Empty>
          )}
        </section>
        {canEdit && (
          <section className="card">
            <h2 className="mb-3 font-bold">Añadir vendedores</h2>
            {others.length ? (
              <form action={assignSellers.bind(null, id)} className="space-y-3">
                <div className="max-h-80 space-y-1 overflow-y-auto">
                  {others.map((m) => (
                    <label key={m.id} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-gris">
                      <input type="checkbox" name="user_id" value={m.id} className="h-4 w-4 accent-rojo" />
                      <span className="flex-1">{m.full_name}</span>
                      <span className="text-xs text-negro/65">{externalIds.has(m.id) ? "Sin acceso" : ROLE_LABEL[m.role]}</span>
                    </label>
                  ))}
                </div>
                <button className="btn-primary w-full">Asignar seleccionados</button>
              </form>
            ) : (
              <p className="text-sm text-negro/65">Todos los usuarios activos ya están asignados. Da de alta más en Usuarios.</p>
            )}
          </section>
        )}
      </div>

      {canEdit && (
        <section className="card mt-6">
          <h2 className="mb-1 font-bold">Vendedor sin acceso a la app</h2>
          <p className="mb-4 text-sm text-negro/65">
            Para un patrocinador o un bar que vende papeletas impresas. No entra en la app: le reservas sus números en Talonarios,
            imprimes las papeletas y, cuando te diga qué ha vendido, lo apuntas tú.
          </p>
          <ExternalSellerForm action={addExternalSeller.bind(null, id)} sponsors={(sponsors ?? []) as { id: string; name: string; contact_phone: string | null }[]} />
        </section>
      )}

      <section className="card mt-6">
        <h2 className="mb-1 font-bold">Talonarios</h2>
        <p className="mb-4 text-sm text-negro/65">
          {c.numbering_mode === "booklet"
            ? "Cada vendedor solo vende números de sus talonarios: puede dejar que salgan solos en orden o elegirlos dentro de su talonario."
            : "Esta campaña no usa talonarios (puedes cambiarlo en Editar). Aun así puedes registrar qué rangos físicos tiene cada vendedor."}
        </p>
        {booklets?.length ? (
          <ul className="mb-4 grid gap-3 md:grid-cols-2">
            {booklets.map((b, i) => (
              <BookletRow key={`${b.id}-${b.from_number}-${b.to_number}-${b.seller_id}-${soldCounts[i]}-${b.released_at ?? ""}`} booklet={b} sellerName={nameOf.get(b.seller_id) ?? "—"} sold={soldCounts[i]}
                sellers={members} canEdit={canEdit} update={updateBooklet.bind(null, id, b.id)} remove={deleteBooklet.bind(null, id, b.id)}
                external={externalIds.has(b.seller_id) ? { printHref: `/api/loteria/${id}/papeletas/${b.id}`, settleHref: `/loteria/${id}/vendedores/${b.id}` } : undefined} />
            ))}
          </ul>
        ) : null}
        {canEdit && <BookletForm action={addBooklet.bind(null, id)} sellers={members} />}
      </section>
    </>
  );
}

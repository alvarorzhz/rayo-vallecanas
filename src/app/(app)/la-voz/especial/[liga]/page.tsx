import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Masthead } from "@/components/news/masthead";
import { SpecialView } from "@/components/news/special";
import { NEWS_NAME } from "@/lib/noticias/news";
import { findSpecial, loadSpecial } from "@/lib/noticias/special-server";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: `Número especial · ${NEWS_NAME}` };

/** 5.46.0 · El número especial de una liga. Sale solo dos días después del último partido; antes, solo lo ensaya el superadministrador. */
export default async function SpecialPage({ params }: { params: Promise<{ liga: string }> }) {
  const [{ liga }, s] = await Promise.all([params, requirePerm("news")]);
  await requirePerm("matches");
  const ref = await findSpecial(liga, s.profile.role === "superadmin");
  if (!ref) notFound();
  const d = await loadSpecial(await createClient(), ref);
  return (
    <div className="paper -mx-4 -mt-5 px-[var(--paper-x)] sm:mx-0 sm:mt-0 sm:pb-8 sm:shadow-[0_18px_40px_-24px_rgba(0,0,0,0.45)]">
      <Masthead size="sm" href="/la-voz" />
      {!ref.out && (
        <p className="my-3 rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-600/20">
          Ensayo: así va quedando, y solo lo ves tú. {ref.left ? `${ref.left === 1 ? "Falta 1 partido" : `Faltan ${ref.left} partidos`}. Saldrá solo dos días después del último.` : "Sale solo dos días después del último partido, con el MVP ya decidido."}
        </p>
      )}
      <SpecialView d={d} />
    </div>
  );
}

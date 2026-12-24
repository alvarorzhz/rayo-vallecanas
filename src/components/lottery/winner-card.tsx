import { ExternalLink } from "lucide-react";
import { BomboReplay } from "@/components/lottery/bombo";
import { ShareImageButton } from "@/components/matches/share-image";
import { padNumber, type RaffleDraw } from "@/lib/loteria/winner";

/**
 * 4.51.0 · Tarjeta del número ganador en Inicio (48 h tras el sorteo), para todo el equipo:
 * el número, quién lo vendió, el bombo para verlo otra vez y la imagen para compartir.
 * El nombre del comprador solo sale a quien gestiona sorteos (raffle_draws lo trae vacío al resto).
 */
export function RaffleWinnerCard({ r }: { r: RaffleDraw }) {
  const num = padNumber(r.winning_number, r.total);
  return (
    <section aria-label={`Número ganador de ${r.name}`} className="franja-datos relative mb-6 overflow-hidden rounded-2xl bg-negro p-4 text-white shadow-lg">
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(213,175,50,0.25),transparent_60%)]" />
      <div className="relative flex items-center gap-4">
        {/* La bola del bombo */}
        <span className="relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full bg-white text-negro ring-4 ring-dorado">
          <span aria-hidden className="absolute inset-x-0 top-1/2 h-6 -translate-y-1/2 bg-rojo" />
          <span className={`sport relative rounded-full bg-white px-1 font-mono font-black tabular-nums ${num.length > 3 ? "text-lg" : "text-2xl"}`}>{num}</span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="sport truncate text-xs font-black tracking-[0.2em] text-dorado">{r.name.toUpperCase()}</p>
          <p className="sport text-2xl font-black leading-tight">{r.sold ? `¡Ha salido el ${num}!` : `Ha salido el ${num}`}</p>
          <p className="text-sm text-white/75">
            {r.sold
              ? <>{r.buyer_name ? <>Le ha tocado a <b className="text-white">{r.buyer_name}</b>. </> : null}{r.seller_name ? <>Lo vendió <b className="text-dorado">{r.seller_name}</b>. ¡Bien vendido! ⚡</> : "¡Enhorabuena al ganador!"}</>
              : "Ese número no se había vendido."}
          </p>
        </div>
      </div>
      <div className="relative mt-3 flex flex-wrap gap-2">
        <BomboReplay campaignId={r.id} number={r.winning_number} total={r.total} campaign={r.name} sold={r.sold}
          buyer={r.buyer_name} seller={r.seller_name} className="btn-primary px-3 py-1.5 text-sm" />
        <ShareImageButton url={`/api/loteria/${r.id}/ganador`} name={`rifa-ganador-${r.winning_number}.png`} title="Imagen del ganador"
          label="Compartir" className="btn-ghost bg-white px-3 py-1.5 text-sm text-negro" />
        {r.public_slug && (
          <a href={`/rifa/${r.public_slug}`} className="inline-flex items-center gap-1 px-2 py-1.5 text-sm font-semibold text-white/80 hover:text-white">
            Página de la rifa <ExternalLink size={13} />
          </a>
        )}
      </div>
    </section>
  );
}

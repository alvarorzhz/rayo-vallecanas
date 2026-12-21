/**
 * 5.5.0 · Avisos al móvil con el marcador durante el partido (acta en vivo): goles, descanso y marcador corregido.
 * Solo los textos, sin servidor, para poder probarlos. El del final es el de siempre (resultNotice).
 */
import { byTime, clockText, liveScore, type LiveEvent } from "./live.ts";

export type LiveNoticeCtx = {
  club: string;
  rival: string;
  name: (id: string | null) => string | null;
};
type Ev = Pick<LiveEvent, "kind" | "player_id" | "assist_id" | "own_goal" | "half" | "minute" | "created_at">;

/**
 * «Rayo 2-1 Racing Puente»: el Rayo siempre primero, también fuera, como en el aviso del final. En la pantalla
 * bloqueada el título se corta por la derecha: así, con un rival de nombre largo, el marcador se lee igual.
 */
export function scoreLine(events: Pick<LiveEvent, "kind">[], c: Pick<LiveNoticeCtx, "club" | "rival">) {
  const { gf, ga } = liveScore(events);
  return `${c.club} ${gf}-${ga} ${c.rival}`;
}

/** Aviso de un gol recién apuntado. `events` son todos los del partido, con ese incluido. */
export function goalNotice(e: Ev, events: Ev[], c: LiveNoticeCtx) {
  const when = e.half && e.minute != null ? ` · ${clockText({ half: e.half, minute: e.minute })}` : "";
  const score = scoreLine(events, c);
  if (e.kind === "goal_against") return { title: `🥅 ${score}`, body: `Gol del rival${when}` };
  const title = `⚽ ¡GOL! ${score}`;
  if (e.own_goal) return { title, body: `En propia puerta del rival${when}` };
  const who = c.name(e.player_id);
  if (!who) return { title, body: `Gol del Rayo${when}` };
  const nth = events.filter((x) => x.kind === "goal" && !x.own_goal && x.player_id === e.player_id).length;
  const assist = c.name(e.assist_id);
  return { title, body: `${who}${nth > 1 ? ` (lleva ${nth})` : ""}${assist ? `, a pase de ${assist}` : ""}${when}` };
}

/** Aviso del descanso, con los goleadores del Rayo. */
export function breakNotice(events: Ev[], c: LiveNoticeCtx) {
  const tally = new Map<string, number>();
  for (const e of [...events].sort(byTime)) {
    if (e.kind !== "goal") continue;
    const who = e.own_goal ? "en propia puerta" : c.name(e.player_id);
    if (who) tally.set(who, (tally.get(who) ?? 0) + 1);
  }
  const scorers = [...tally].map(([n, x]) => (x > 1 ? `${n} (${x})` : n)).join(", ");
  return { title: `⏸️ Descanso: ${scoreLine(events, c)}`, body: scorers ? `Goles del Rayo: ${scorers}` : "Queda la segunda parte. ¡Vamos, Rayo!" };
}

/** Aviso cuando se borra un gol apuntado por error: sustituye al del gol, que ya no vale. */
export function fixedNotice(events: Ev[], c: LiveNoticeCtx) {
  return { title: `✏️ Corregido: ${scoreLine(events, c)}`, body: "Se ha quitado un gol apuntado por error." };
}

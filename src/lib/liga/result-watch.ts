/**
 * Vigilancia del resultado el día del partido (v3.19.0).
 *
 * Varias veces al día (ver vercel.json) se mira si hay un partido de liga de hoy, o de ayer,
 * que ya debería haber acabado y aún no tiene resultado. Solo entonces se lee la web de la
 * liga: en cuanto aparece el resultado se guarda y sale el aviso «Ya están los datos del partido».
 * 5.29.0 · Además, una vez cada mañana se lee aunque no haya partido, para traer cambios de hora y de campo.
 * Sin dependencias, para poder probarlo con `npm test`.
 */
import { madridNow } from "../comun/dates.ts";

/** Minutos desde el pitido a partir de los que se empieza a mirar (partido de F7 + margen). */
const WAIT_AFTER_KICKOFF = 90;
/** Si el partido aún no tiene hora, se empieza a mirar a partir de esta hora de Madrid. */
const NO_KICKOFF_FROM = "14:00";

export type WatchMatch = {
  id: string;
  match_date: string; // "2026-11-08"
  kickoff: string | null; // "18:30:00"
  status: string;
  competition: string;
  ext_id: string | null;
};

const addMinutes = (date: string, hm: string, min: number) => {
  const [h, m] = hm.split(":").map(Number);
  const d = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h, m + min));
  return d.toISOString().slice(0, 16).replace("T", " ");
};

const dayBefore = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/** Partidos de liga de hoy o de ayer que ya deberían tener resultado y todavía no lo tienen. */
export function awaitingResult(matches: WatchMatch[], now = madridNow()) {
  const today = now.slice(0, 10);
  const yesterday = dayBefore(today);
  return matches.filter((m) => {
    if (m.competition !== "league" || !m.ext_id?.startsWith("futormes:") || m.status !== "scheduled") return false;
    if (m.match_date === yesterday) return true;
    if (m.match_date !== today) return false;
    const from = m.kickoff ? addMinutes(m.match_date, m.kickoff.slice(0, 5), WAIT_AFTER_KICKOFF) : `${m.match_date} ${NO_KICKOFF_FROM}`;
    return now >= from;
  });
}

/**
 * 5.29.0 · Qué toca en esta vuelta. Con un partido esperando resultado se lee la liga siempre. La vuelta de cada
 * mañana la lee también sin partido, salvo que la competición esté terminada: leerla otra vez desharía el
 * «Dar por terminada» puesto a mano.
 */
export function syncTurn(o: { waiting: number; daily: boolean; finished: boolean }): "sincronizar" | "nada-que-mirar" | "liga-terminada" {
  if (o.waiting > 0) return "sincronizar";
  if (!o.daily) return "nada-que-mirar";
  return o.finished ? "liga-terminada" : "sincronizar";
}

/** Texto del aviso cuando entra el resultado. */
export function resultNotice(o: { gf: number; ga: number; home: boolean; club: string; rival: string }) {
  const { gf, ga, home, club, rival } = o;
  const score = home ? `${club} ${gf} - ${ga} ${rival}` : `${rival} ${ga} - ${gf} ${club}`;
  // El marcador va en el título (lo que se lee en la pantalla bloqueada), siempre con nuestros goles primero
  const ours = `${gf}-${ga} ante ${rival}`;
  const title = gf > ga ? `✅ ¡Victoria! ${ours}` : gf < ga ? `⚽ Final: ${ours}` : `🤝 Empate ${ours}`;
  return { title, body: `${score} · Ya están los datos del partido.` };
}

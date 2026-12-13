/**
 * 4.60.0 · Aviso de la convocatoria por WhatsApp, uno a uno.
 * El gestor pulsa el botón de cada jugador, se abre su chat con este mensaje ya escrito y solo tiene que darle a Enviar.
 * El mensaje lleva un enlace personal para contestar Voy / Duda / No voy sin entrar en la app.
 * Sin API de Meta: sale del WhatsApp del gestor y no cuesta nada.
 */
import { phoneE164 } from "../comun/format.ts";
import { CLUB_NAME, hhmm, longDay, type MatchRow } from "../partidos/matches.ts";

type M = Pick<MatchRow, "is_home" | "match_date" | "kickoff" | "meet_time" | "meet_place" | "venue"> & { rival: { name: string } };

/** «Rayo Vallecañas vs X» o «X vs Rayo Vallecañas». */
export const callupVs = (m: Pick<MatchRow, "is_home"> & { rival: { name: string } }) =>
  m.is_home ? `${CLUB_NAME} vs ${m.rival.name}` : `${m.rival.name} vs ${CLUB_NAME}`;

/** «el sábado 13 de diciembre a las 10:00». */
export const callupWhen = (m: Pick<MatchRow, "match_date" | "kickoff">) =>
  `el ${longDay(m.match_date).replace(", ", " ")}${m.kickoff ? ` a las ${hhmm(m.kickoff)}` : ""}`;

/** Texto del WhatsApp para un jugador. */
export function callupWaText(m: M, name: string, link: string): string {
  const meet = m.meet_time || m.meet_place
    ? `🕒 Quedamos${m.meet_time ? ` a las ${hhmm(m.meet_time)}` : ""}${m.meet_place ? ` en ${m.meet_place}` : ""}.`
    : null;
  return [
    `¡Hola, ${name}! ⚡ Estás convocado para el ${callupVs(m)}, ${callupWhen(m)}.`,
    m.venue ? `📍 ${m.venue}` : null,
    meet,
    "",
    `¿Vienes? Contesta aquí con un toque: ${link}`,
  ].filter((x) => x !== null).join("\n");
}

/**
 * Enlace que abre el chat de ese teléfono con el texto escrito. Se usa api.whatsapp.com y no wa.me:
 * la redirección de wa.me vuelve a codificar el texto y rompe los emojis (ver loteria/actions.ts).
 */
export function waSendUrl(phone: string | null | undefined, text: string): string | null {
  const p = phoneE164(phone);
  return p ? `https://api.whatsapp.com/send?phone=${p}&text=${encodeURIComponent(text)}` : null;
}

/** Hasta cuándo vale el enlace: el final del día siguiente al partido (con el tope de 15 días del token). */
export const callupLinkExpiry = (matchDate: string) => new Date(new Date(`${matchDate}T23:59:59Z`).getTime() + 24 * 3600 * 1000);

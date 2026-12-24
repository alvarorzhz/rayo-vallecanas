import type { ClubMatch } from "./club-web.ts";
import { CLUB_NAME, COMPETITION_LABEL, kickoffDate, mapsLink, type MatchRow } from "./matches.ts";

/**
 * Calendario de partidos en formato iCalendar (.ics), para suscribirse desde el móvil (4.32.4).
 * Un solo calendario con todos los partidos que el móvil vuelve a leer solo cada pocas horas:
 * si la liga cambia la fecha o la hora, el calendario se pone al día sin hacer nada.
 */

/** Texto escapado como pide el estándar (4.35.1: el «;» no se escapaba: "\\;" en vez de "\;"). */
export const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const day = (iso: string) => iso.replace(/-/g, "");

/** Líneas de más de 75 bytes partidas como pide el estándar (algunos calendarios se quejan si no). */
function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

/** Título del partido: con el resultado si ya se jugó, y el estado si se aplazó o suspendió. */
export function matchTitle(m: ClubMatch): string {
  const played = m.status === "played" && m.goals_for != null && m.goals_against != null;
  const home = m.is_home ? CLUB_NAME : m.rival.name;
  const away = m.is_home ? m.rival.name : CLUB_NAME;
  const score = played ? (m.is_home ? `${m.goals_for}-${m.goals_against}` : `${m.goals_against}-${m.goals_for}`) : "vs";
  const tag = m.status === "postponed" ? "Aplazado · " : m.status === "cancelled" ? "Suspendido · " : "";
  return `⚽ ${tag}${home} ${score} ${away}`;
}

/** Fútbol 7: dos partes de 25-30 minutos; se reserva hora y media. */
const LENGTH_MS = 90 * 60_000;

/** extra: identificador del partido, notas (solo en el del equipo) y la página a la que lleva. */
function matchEvent(m: ClubMatch, extra: { uid: string; notes?: string | null; link: string }, now: Date): string[] {
  const desc = [COMPETITION_LABEL[m.competition] + (m.round ? ` · ${m.round}` : ""), extra.notes, mapsLink(m), extra.link].filter(Boolean).join("\n");
  const title = matchTitle(m);
  const lines = ["BEGIN:VEVENT", `UID:${extra.uid}@rayo-vallecanas`, `DTSTAMP:${stamp(now)}`];
  if (m.kickoff) {
    const start = kickoffDate(m);
    lines.push(`DTSTART:${stamp(start)}`, `DTEND:${stamp(new Date(start.getTime() + LENGTH_MS))}`);
  } else {
    const next = new Date(`${m.match_date}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    lines.push(`DTSTART;VALUE=DATE:${day(m.match_date)}`, `DTEND;VALUE=DATE:${day(next.toISOString().slice(0, 10))}`);
  }
  lines.push(`SUMMARY:${esc(title)}`);
  if (m.venue) lines.push(`LOCATION:${esc(m.venue)}`);
  if (desc) lines.push(`DESCRIPTION:${esc(desc)}`);
  if (m.status === "cancelled") lines.push("STATUS:CANCELLED");
  else if (m.status === "postponed") lines.push("STATUS:TENTATIVE");
  else lines.push("STATUS:CONFIRMED");
  // Aviso 2 horas antes, solo en los que quedan por jugar con hora
  if (m.status === "scheduled" && m.kickoff) lines.push("BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`, "END:VALARM");
  lines.push("END:VEVENT");
  return lines;
}

function calendar(events: string[][]): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Rayo Vallecañas//Partidos//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(CLUB_NAME)}`,
    "X-WR-CALDESC:Partidos del Rayo Vallecañas",
    "X-WR-TIMEZONE:Europe/Madrid",
    "REFRESH-INTERVAL;VALUE=DURATION:PT3H",
    "X-PUBLISHED-TTL:PT3H",
    ...events.flat(),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** El calendario entero del equipo, listo para servir con Content-Type text/calendar. */
export function matchesCalendar(matches: MatchRow[], host: string, now: Date = new Date()): string {
  return calendar(matches.map((m) => matchEvent(m, { uid: `partido-${m.id}`, notes: m.notes, link: `${host}/partidos/${m.id}` }, now)));
}

/**
 * 5.28.0 · El calendario para la afición: solo lo que ya enseña la web del club, y lleva a ella. Los partidos llegan sin
 * su identificador, así que se reconocen por temporada, competición, rival y campo (con su orden si se repiten): si
 * cambian de día, el calendario los mueve en vez de duplicarlos.
 */
export function clubCalendar(matches: ClubMatch[], season: string | null, link: string, now: Date = new Date()): string {
  const seen = new Map<string, number>();
  const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return calendar(matches.map((m) => {
    const key = slug(["web", season, m.competition, m.rival.name, m.is_home ? "casa" : "fuera"].filter(Boolean).join(" "));
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return matchEvent(m, { uid: `${key}-${n}`, link }, now);
  }));
}

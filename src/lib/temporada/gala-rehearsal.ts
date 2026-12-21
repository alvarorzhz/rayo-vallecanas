import type { GalaShowData } from "./rayos-oro-server.ts";
import { shirtName, type RosterEntry } from "../plantilla/squad.ts";
import { mentionsFor, type MentionMatch } from "./gala-mentions.ts";
import { AWARDS, fallbackLines, type AwardKey } from "./rayos-oro.ts";

const REASONS: Partial<Record<AwardKey, string>> = {
  golazo: "Aún la están buscando los del otro equipo",
  fallo: "Solo, sin portero y a dos metros",
  tercer_tiempo: "Pidió la penúltima cuatro veces",
  despertador: "Llegó para el tercer tiempo, y tarde",
  companero: "Siempre trae agua para todos",
  rayo_oro: "Sin él esto no es el Rayo",
};
/** Los que siempre salen en la gala de verdad, con cifras inventadas. */
const NUMBERS: { label: string; emoji: string; value: string; app: boolean }[] = [
  { label: "Bota de Oro", emoji: "👟", value: "14 goles", app: false },
  { label: "Pase de Oro", emoji: "🎯", value: "9 asistencias", app: false },
  { label: "Cerrojo de Oro", emoji: "🧤", value: "4 porterías a cero", app: false },
  { label: "Más veces MVP", emoji: "⭐", value: "5 veces", app: false },
  { label: "El incombustible", emoji: "🔋", value: "11 partidos", app: false },
  { label: "El que más participa en la app", emoji: "📱", value: "87 veces", app: true },
  { label: "El que mejores notas pone", emoji: "🥰", value: "8,7 de media", app: true },
  { label: "El que peores notas pone", emoji: "🧐", value: "5,2 de media", app: true },
];

/**
 * 5.7.0 · Una gala de mentira para el modo ensayo: ganadores al azar, frases y cifras inventadas. No lee ningún voto ni
 * los premios de verdad, para no destripar la gala. Las menciones (5.8.0) sí llevan los méritos de verdad de quien hoy no gana nada. La revelación sale empatada, para ver también un premio compartido.
 */
export function rehearsalShow(year: number, roster: RosterEntry[], userId: string, matches: MentionMatch[] = [], random: () => number = Math.random): GalaShowData | null {
  if (roster.length < 3) return null;
  const pick = (n: number) => {
    const left = [...roster];
    return Array.from({ length: n }, () => left.splice(Math.floor(random() * left.length), 1)[0]);
  };
  const chosen = AWARDS.map((a) => ({ a, three: pick(3), wins: a.key === "revelacion" ? 2 : 1 }));
  const lines = fallbackLines(year, Object.fromEntries(chosen.map(({ a, three, wins }) => [a.key, three.slice(0, wins).map((r) => shirtName(r.player))])));
  const numbers = NUMBERS.map((n) => ({ n, r: pick(1)[0] }));
  const winners = [...chosen.flatMap(({ three, wins }) => three.slice(0, wins)), ...numbers.map((x) => x.r)].map((r) => r.player_id);
  const byId = new Map(roster.map((r) => [r.player_id, r]));
  return {
    year,
    welcome: { text: lines.welcome, audioUrl: null, cues: null },
    closing: { text: lines.closing, audioUrl: null, cues: null },
    awards: chosen.map(({ a, three, wins }) => ({
      key: a.key, label: a.label, emoji: a.emoji, before: a.before, after: lines.winners[a.key] ?? "",
      nominees: three.map((r, i) => ({
        key: r.player_id, name: shirtName(r.player), photo: r.player.photo_url ?? null, number: r.number, entry: r, winner: i < wins, me: r.player.user_id === userId,
        detail: a.key === "golazo" ? "Contra Rival de prueba (2-1)" : null, reason: i < wins ? REASONS[a.key] ?? null : null,
      })).sort((x, y) => x.name.localeCompare(y.name, "es")),
    })),
    numbers: numbers.map(({ n, r }) => ({ ...n, names: shirtName(r.player) })),
    mentions: mentionsFor(roster.map((r) => ({ ...r, id: r.player_id })), winners, matches).map((m) => {
      const r = byId.get(m.player)!;
      return { key: m.player, emoji: m.emoji, label: m.label, fact: m.fact, line: m.line, name: shirtName(r.player), photo: r.player.photo_url ?? null, number: r.number, me: r.player.user_id === userId };
    }),
  };
}

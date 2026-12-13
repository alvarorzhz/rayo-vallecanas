/**
 * 4.34.0 · Los saludos de los días señalados que se montan con datos del club (sorpresa: no sale en Novedades).
 * Nunca se le echa la culpa de nada a una persona: el carbón es para el palo y el larguero.
 * Puro, con pruebas.
 */
import type { Texto } from "./fiestas.ts";
import type { StandingRow } from "../liga/league-parse.ts";

export type GoalRow = { match_id: string; scorer_id: string | null; assist_id: string | null; own_goal: boolean };
export type PlayedRow = { id: string; date: string; gf: number; ga: number; rival: string };

const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const fmtNum = (n: number) => n.toLocaleString("es-ES");

/** El que más tiene de un recuento (en empate, el primero por nombre para que no cambie cada vez). */
function top(counts: Map<string, number>, names: Map<string, string>): { id: string; name: string; n: number } | null {
  let best: { id: string; name: string; n: number } | null = null;
  for (const [id, n] of counts) {
    const name = names.get(id);
    if (!name || n <= 0) continue;
    if (!best || n > best.n || (n === best.n && name.localeCompare(best.name) < 0)) best = { id, name, n };
  }
  return best;
}

const count = <T>(xs: T[], key: (x: T) => string | null) => {
  const m = new Map<string, number>();
  for (const x of xs) {
    const k = key(x);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
};

export type CartaInput = {
  goals: GoalRow[];
  /** player_id de cada «Voy» de la temporada */
  voy: string[];
  /** player_id del MVP de cada partido de la temporada */
  mvps: string[];
  names: Map<string, string>;
  me: { id: string | null; name: string | null; goals: number; played: number };
};

/** 6 de enero: la carta de los Reyes Magos al vestuario. */
export function cartaReyes(c: CartaInput): Texto {
  const lines: string[] = [];
  const g = top(count(c.goals, (x) => x.scorer_id), c.names);
  const a = top(count(c.goals, (x) => x.assist_id), c.names);
  const v = top(count(c.voy, (x) => x), c.names);
  const m = top(count(c.mvps, (x) => x), c.names);
  if (g) lines.push(`⚽ Para ${g.name}, el pichichi (${pl(g.n, "gol", "goles")}): unas botas nuevas, que las de ahora echan humo.`);
  if (a) lines.push(`🎯 Para ${a.name} (${pl(a.n, "asistencia", "asistencias")}): un GPS, que sigue encontrando huecos donde no los hay.`);
  if (v) lines.push(`⏰ Para ${v.name}, que es quien más «Voy» ha contestado (${v.n}): un despertador de oro.`);
  if (m) lines.push(`⭐ Para ${m.name} (${pl(m.n, "vez MVP", "veces MVP")}): un espejo, para admirarse también en casa.`);
  lines.push("🪨 Y carbón para el palo y el larguero, que bastante daño nos han hecho.");
  const who = c.me.name ? `Y para ti, ${c.me.name}` : "Y para ti";
  if (c.me.id && c.me.goals > 0) lines.push(`🎁 ${who}: un balón con tu nombre por ${c.me.goals === 1 ? "ese gol" : `esos ${c.me.goals} goles`}.`);
  else if (c.me.id && c.me.played > 0) lines.push(`🎁 ${who}: unas espinilleras de oro por dejarte las piernas en ${pl(c.me.played, "partido", "partidos")}.`);
  else if (c.me.id) lines.push(`🎁 ${who}: unas botas a estrenar, que la segunda vuelta es tuya.`);
  else lines.push(`🎁 ${who}: una bufanda del Rayo, que la grada también juega.`);
  return { emoji: "👑", title: "Los Reyes han pasado por el vestuario", text: "Melchor, Gaspar y Baltasar han dejado esto junto a las botas:", lines };
}

export type Estacion = "primavera" | "verano" | "otono" | "invierno";
const ANTERIOR: Record<Estacion, Estacion> = { primavera: "invierno", verano: "primavera", otono: "verano", invierno: "otono" };
const NOMBRE: Record<Estacion, string> = { primavera: "Primavera", verano: "Verano", otono: "Otoño", invierno: "Invierno" };
const EMOJI: Record<Estacion, string> = { primavera: "🌸", verano: "😎", otono: "🍂", invierno: "🧣" };
const LLEGA: Record<Estacion, string> = {
  primavera: "La primavera la sangre altera, y el balón también.",
  verano: "Se acabó lo que se daba: llega el calor.",
  otono: "Caen las hojas y, con suerte, los goles.",
  invierno: "Bufanda y guantes, que en Salamanca hiela.",
};

/** Cambio de estación: el parte meteorológico del Rayo con la estación que acaba. */
export function parteMeteo(e: Estacion, played: PlayedRow[], upcoming: number): Texto {
  const prev = ANTERIOR[e];
  const n = played.length;
  const lines: string[] = [];
  if (!n) {
    lines.push(`☁️ ${NOMBRE[prev]}: sin partidos. Calma total, ni una nube ni un balón.`);
  } else {
    const w = played.filter((m) => m.gf > m.ga).length;
    const d = played.filter((m) => m.gf === m.ga).length;
    const l = n - w - d;
    const gf = played.reduce((s, m) => s + m.gf, 0);
    const ga = played.reduce((s, m) => s + m.ga, 0);
    const scored = played.filter((m) => m.gf > 0).length;
    const sky = w > l ? "☀️" : w === l ? "⛅" : "🌧️";
    lines.push(`${sky} ${NOMBRE[prev]}: ${pl(w, "victoria", "victorias")}, ${pl(d, "empate", "empates")} y ${pl(l, "derrota", "derrotas")}.`);
    lines.push(`🌡️ ${pl(gf, "gol", "goles")} a favor y ${ga} en contra. Probabilidad de goles: ${Math.round((scored / n) * 100)} % (marcamos en ${scored} de ${n}).`);
    if (gf / n >= 3) lines.push("⛈️ Aviso naranja: tormenta de goles en el área rival.");
    else if (ga / n >= 3) lines.push("☂️ Se recomienda paraguas en nuestra área: han caído chuzos de punta.");
    else lines.push("🌬️ Rachas de juego bonito y algún chubasco de patadas.");
  }
  if (e === "verano") lines.push("🏖️ Previsión para el verano: chanclas, piscina y ni un balón hasta septiembre.");
  else if (upcoming > 0) lines.push(`🔭 Para ${e === "primavera" ? "la primavera" : `el ${NOMBRE[e].toLowerCase()}`} hay ${pl(upcoming, "partido", "partidos")} en el calendario. Previsión: goles dispersos, más intensos en la segunda parte.`);
  return { emoji: EMOJI[e], title: `Parte meteorológico del Rayo · ${NOMBRE[e]}`, text: LLEGA[e], lines };
}

/** 14 de febrero: el dúo que más goles se ha dado (quien asiste a quien), con un poema malísimo. */
export function parejaDelAno(goals: GoalRow[], names: Map<string, string>): Texto {
  const pairs = new Map<string, { a: string; b: string; ab: number; ba: number }>();
  for (const g of goals) {
    if (!g.scorer_id || !g.assist_id) continue;
    const [x, y] = [g.assist_id, g.scorer_id].sort();
    const k = `${x}|${y}`;
    const p = pairs.get(k) ?? { a: x, b: y, ab: 0, ba: 0 };
    if (g.assist_id === p.a) p.ab++;
    else p.ba++;
    pairs.set(k, p);
  }
  let best: { a: string; b: string; ab: number; ba: number } | null = null;
  for (const p of pairs.values()) {
    if (!names.get(p.a) || !names.get(p.b)) continue;
    const t = p.ab + p.ba, bt = best ? best.ab + best.ba : 0;
    if (!best || t > bt || (t === bt && `${names.get(p.a)}${names.get(p.b)}` < `${names.get(best.a)}${names.get(best.b)}`)) best = p;
  }
  if (!best || best.ab + best.ba < 2) {
    return { emoji: "💘", title: "Feliz San Valentín, rayistas", text: "Este año la pareja del Rayo no ha salido: el equipo se quiere a sí mismo. Y al balón.", lines: ["🌹 Las rosas son rojas, / el escudo, dorado, / quien dé dos asistencias / sale aquí retratado."] };
  }
  // El que más pone y el que más clava
  const giver = best.ab >= best.ba ? best.a : best.b;
  const taker = giver === best.a ? best.b : best.a;
  const n = best.ab + best.ba;
  const G = names.get(giver)!, T = names.get(taker)!;
  return {
    emoji: "💘",
    title: "La pareja del año",
    text: `${G} y ${T}: ${pl(n, "gol", "goles")} juntos esta temporada. Ni Romeo y Julieta.`,
    lines: [
      "🌹 Las rosas son rojas,",
      "la red es dorada,",
      `${G} la pone`,
      `y ${T} la clava.`,
      "💌 (El Departamento de Poesía se disculpa.)",
    ],
  };
}

/** 31 de octubre: los goles fantasma de la temporada. */
export function golesFantasma(goals: GoalRow[], played: PlayedRow[]): Texto {
  const lines: string[] = [];
  const ghost = goals.filter((g) => !g.scorer_id && !g.own_goal).length;
  const own = goals.filter((g) => g.own_goal).length;
  if (ghost) lines.push(`👻 ${pl(ghost, "gol fantasma", "goles fantasma")}: ${ghost === 1 ? "subió" : "subieron"} al marcador y nadie sabe quién ${ghost === 1 ? "lo marcó" : "los marcó"}.`);
  if (own) lines.push(`🧟 ${pl(own, "gol", "goles")} que nos regalaron los rivales en su propia puerta. Están entre nosotros.`);
  const worst = played.filter((m) => m.ga > m.gf).sort((a, b) => b.ga - b.gf - (a.ga - a.gf) || b.ga - a.ga)[0];
  if (worst) lines.push(`🦇 El partido más terrorífico: ${worst.gf}-${worst.ga} contra ${worst.rival}. No lo nombréis tres veces delante del espejo.`);
  if (!ghost && !own) lines.push("🕯️ Ni un gol fantasma esta temporada: en el Rayo todos los goles tienen dueño.");
  return { emoji: "🎃", title: "Noche de difuntos en el Rayo", text: "Esta noche salen de sus tumbas los goles fantasma de la temporada:", lines };
}

export type GordoInput = { number: string | null; sold: number | null; prizeCents: number | null; shares: number | null };

/** 22 de diciembre: el sorteo de Navidad con el número del club. Nunca dice que no ha tocado: no lo sabe. */
export function gordo(g: GordoInput): Texto & { number: string | null } {
  const lines: string[] = [];
  if (g.prizeCents && g.prizeCents > 0) {
    lines.push(`🎉 ¡NOS HA TOCADO! Cada participación lleva ${(g.prizeCents / 100).toLocaleString("es-ES", { style: "currency", currency: "EUR" })}.`);
  } else if (g.number) {
    lines.push(`🎟️ Nuestro número: ${g.number}${g.shares ? `, repartido en ${fmtNum(g.shares)} participaciones` : ""}.`);
  }
  if (g.sold && g.sold > 0) lines.push(`🙌 Tú has vendido ${pl(g.sold, "participación", "participaciones")}. Si toca, invitas a la primera ronda.`);
  lines.push("📊 Departamento de Estadística Absurda: 1 entre 100.000 de que toque el Gordo. 1 entre 1 de que nos quede la Liga.");
  return { emoji: "🎱", title: "Hoy cantan los niños de San Ildefonso", text: "Bombos en marcha, décimos en la mano y el Rayo cruzando los dedos.", lines, number: g.number };
}

/** 28 de diciembre: la clasificación con el Rayo líder, invicto y a siete puntos del segundo. */
export function tablaInocente(rows: StandingRow[], us: string): StandingRow[] {
  const me = rows.find((r) => r.teamId === us);
  if (!me) return rows;
  const rest = rows.filter((r) => r.teamId !== us);
  const best = Math.max(0, ...rest.map((r) => r.points));
  const fake: StandingRow = {
    ...me, pos: 1, won: me.played, drawn: 0, lost: 0, points: Math.max(best + 7, me.played * 3), penalty: 0,
    gf: Math.max(me.gf, me.played * 6), ga: 0, gd: Math.max(me.gf, me.played * 6), move: Math.max(0, me.pos - 1),
    form: me.form.map(() => "W"), last: undefined,
  };
  return [fake, ...rest.map((r, i) => ({ ...r, pos: i + 2, move: 0 }))];
}

import { lineOf } from "../plantilla/squad.ts";

/**
 * 5.8.0 · Menciones de oro: en la gala, quien no se lleva premio tiene su momento, con un mérito sacado de sus datos.
 * Siempre en positivo y siempre verdad: nada de «el que más» (no se compara), ni de votos, ni de que no ha ganado.
 */
export type Mention = { player: string; emoji: string; label: string; fact: string; line: string };
export type MentionPlayer = {
  id: string; position: string; armband: "captain" | "vice" | null;
  apps: number; goals: number; assists: number; mvps: number; clean_sheets: number; yellows: number; reds: number;
};
/** Un partido jugado de la temporada (sin amistosos), del más antiguo al más reciente. */
export type MentionMatch = { id: string; gf: number; ga: number; rival: string; players: string[]; keepers: string[]; scorers: string[]; asked: string[]; replied: string[] };

type Merit = { key: string; emoji: string; label: string; fact: string; score: number };
const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

/** Lo que dice Don Rayo de cada mérito. Dos por mérito, porque como mucho se repite dos veces (los de reserva, más). */
const LINES: Record<string, string[]> = {
  decisivo: ["Tres puntos con tu firma. Eso no lo da un trofeo, lo da la clasificación.", "Cuando el partido estaba para uno, apareciste tú. Eso se paga con cariño, que dinero no hay."],
  capitan: ["El brazalete aprieta, y tú ni te quejas. Gracias, capitán.", "Mandar en este vestuario tiene más mérito que presidirlo. Y mira que lo mío tiene mérito."],
  mvp: ["Un día fuiste el mejor de todos, y eso ya no te lo quita nadie.", "Tienes un partido para contárselo a los nietos. Y te dejo adornarlo."],
  goles: ["Marcar es fácil de decir. Tú lo haces, que es lo difícil.", "La red te conoce y te saluda por el nombre."],
  asistencias: ["El que da el pase no sale en la foto. Hoy sí sales.", "Los goles los firman otros, pero la tinta la pones tú."],
  portero: ["Ponerse ahí debajo es de valientes. O de locos. Y yo os quiero locos.", "Tú ves venir los balones y no te apartas. Yo me habría ido a casa."],
  imbatidos: ["Por tu lado no pasó ni el aire. Así se duerme de maravilla.", "Atrás, cerrado con llave. Y la llave la llevabas tú."],
  fijo: ["Haga frío o caiga lo que caiga, ahí estás. Un presidente duerme tranquilo contigo.", "Si un día faltas, suspendo el partido."],
  racha: ["Partido tras partido, sin descanso. Un día de estos le pongo tu nombre al vestuario.", "Tú no vienes a jugar: tú vives aquí."],
  segundo: ["Segundo capitán. Cuando el primero no llega, llegas tú. Y sin levantar la voz.", "Un buen capitán necesita a otro al lado. Ese eres tú."],
  victoria: ["El día que ganamos, tú estabas. Las cosas no pasan porque sí.", "Esa victoria lleva un trozo tuyo. El trozo bueno."],
  punto: ["Ese punto lo sudaste tú. Y un punto es medio jamón.", "Empatar también cuesta. Lo sé porque lo sudé yo en la banda."],
  estreno: ["Llegaste con el tren en marcha y te subiste de un salto. Así se entra en un club.", "Llegar tarde y encajar a la primera. Esta es tu casa."],
  vuelta: ["Se te echó de menos. No lo digo dos veces, que luego os crecéis.", "Lo mejor de irse es volver. No lo hagas más."],
  victorias: ["Contigo en el campo se gana. No sé si es casualidad, pero no pienso probar sin ti.", "Traes la suerte puesta. No laves esas medias."],
  limpio: ["Juegas limpio y juegas bien. Los árbitros te mandan recuerdos.", "Ni una tarjeta. Mi tensión te lo agradece."],
  contesta: ["Contestas a la convocatoria siempre. Eres el sueño de cualquier entrenador.", "Tú contestas siempre. Hay quien no contesta ni a su madre."],
  partidos: ["Sin los que se visten cada semana no hay equipo. Este club eres tú.", "Los premios pasan. Los que se atan las botas, quedan.", "Cada vez que te pones la roja, este presidente se pone de pie.", "El equipo es una cadena, y tú eres de los eslabones buenos.", "No todo lo que haces sale en el acta. Yo lo apunto aquí dentro."],
  casa: ["También se gana empujando desde fuera. Tu sitio está aquí, y te está esperando.", "Este escudo también es tuyo, juegues mucho o poco."],
};
const MAX_REPEAT = 2;

function meritsOf(p: MentionPlayer, matches: MentionMatch[]): Merit[] {
  const out: Merit[] = [];
  const add = (key: string, emoji: string, label: string, fact: string, score: number) => out.push({ key, emoji, label, fact, score });
  const mine = matches.filter((m) => m.players.includes(p.id));
  const line = lineOf(p.position);
  const won = mine.filter((m) => m.gf > m.ga).length;

  const key = [...mine].reverse().find((m) => m.gf - m.ga === 1 && m.scorers.includes(p.id));
  if (key) add("decisivo", "💥", "El gol que valió tres puntos", `Marcó en el ${key.gf}-${key.ga} contra ${key.rival}`, 100);
  if (p.mvps) add("mvp", "⭐", "Noche de estrella", `MVP de ${p.mvps === 1 ? "un partido" : `${p.mvps} partidos`}`, 95);
  if (p.armband === "captain") add("capitan", "🎗️", "El capitán", "Lleva el brazalete del Rayo", 92);
  if (p.goals) add("goles", "⚽", "Con pólvora", n(p.goals, "gol", "goles"), 90);
  if (p.assists) add("asistencias", "🎯", "El socio perfecto", n(p.assists, "asistencia", "asistencias"), 88);
  const under = mine.filter((m) => m.keepers.includes(p.id)).length;
  if (under) add("portero", "🧤", "Bajo los palos", `${n(under, "partido", "partidos")} de portero`, line === "GK" ? 87 : 60);
  const zero = line === "DEF" || p.position === "MCD" ? mine.filter((m) => m.ga === 0).length : 0;
  if (zero) add("imbatidos", "🧱", "El cerrojo", `${n(zero, "partido", "partidos")} en el campo sin encajar`, 84);
  if (matches.length >= 4 && mine.length >= matches.length * 0.8) add("fijo", "🔋", "El que no falla", `${mine.length} de ${matches.length} partidos`, 80);
  let streak = 0;
  for (const m of [...matches].reverse()) { if (!m.players.includes(p.id)) break; streak++; }
  if (streak >= 3) add("racha", "📅", "En racha", `${streak} partidos seguidos en el campo`, 66);
  if (won >= 3) add("victorias", "🍀", "El talismán", `Estuvo en ${won} victorias`, 70 + Math.round((won / mine.length) * 8));
  if (mine.length >= 5 && !p.yellows && !p.reds) add("limpio", "🤝", "Guante blanco", `${mine.length} partidos y ni una tarjeta`, 64);
  const asked = matches.filter((m) => m.asked.includes(p.id));
  if (asked.length >= 5 && asked.every((m) => m.replied.includes(p.id))) add("contesta", "📋", "El que siempre contesta", `${asked.length} convocatorias y ninguna sin responder`, 62);
  if (p.armband === "vice") add("segundo", "🤲", "El segundo capitán", "El otro brazalete del Rayo", 86);
  const win = [...mine].reverse().find((m) => m.gf > m.ga);
  if (win && won < 3) add("victoria", "🍀", "El de la victoria", `Estuvo en el ${win.gf}-${win.ga} contra ${win.rival}`, 72);
  const draw = [...mine].reverse().find((m) => m.gf === m.ga);
  if (draw) add("punto", "🤜", "El punto peleado", `Estuvo en el ${draw.gf}-${draw.ga} contra ${draw.rival}`, 58);
  const played = matches.map((m) => m.players.includes(p.id));
  const first = played.indexOf(true);
  if (first >= 3) add("estreno", "✍️", "El que se sumó en marcha", `Se estrenó contra ${matches[first].rival} y ya lleva ${n(mine.length, "partido", "partidos")}`, 82);
  const last = played.lastIndexOf(true), before = played.lastIndexOf(true, last - 1);
  if (last > 0 && before >= 0 && last - before > 3) add("vuelta", "🔙", "La vuelta", `Volvió al campo contra ${matches[last].rival}`, 63);
  return out;
}

/** Una mención para cada jugador sin premio. Se reparten para que un mismo mérito salga dos veces como mucho. */
export function mentionsFor(players: MentionPlayer[], winners: Iterable<string>, matches: MentionMatch[]): Mention[] {
  const won = new Set(winners);
  const used = new Map<string, number>();
  const pending = players.filter((p) => !won.has(p.id)).map((p) => ({ p, merits: meritsOf(p, matches).sort((a, b) => b.score - a.score) }));
  const given = new Map<string, Mention>();
  while (pending.length) {
    // Primero quien menos donde elegir tiene
    const open = pending.map((x) => ({ x, free: x.merits.filter((m) => (used.get(m.key) ?? 0) < MAX_REPEAT) })).sort((a, b) => a.free.length - b.free.length);
    const { x, free } = open[0];
    pending.splice(pending.indexOf(x), 1);
    const best: Merit = free[0] ?? (x.p.apps > 0
      ? { key: "partidos", emoji: "🔴", label: "De los que hacen equipo", fact: `${n(x.p.apps, "partido", "partidos")} con la camiseta del Rayo`, score: 0 }
      : { key: "casa", emoji: "❤️", label: "De la casa", fact: "Uno más del vestuario", score: 0 });
    const k = used.get(best.key) ?? 0;
    used.set(best.key, k + 1);
    given.set(x.p.id, { player: x.p.id, emoji: best.emoji, label: best.label, fact: best.fact, line: LINES[best.key][k % LINES[best.key].length] });
  }
  return players.flatMap((p) => given.get(p.id) ?? []);
}

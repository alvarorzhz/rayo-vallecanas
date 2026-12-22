/**
 * 5.12.0 · «Don Rayo hace balance»: en el parón (o al acabar la liga), el presidente repasa la liga con su voz y le
 * pone nota al equipo. Puro, con pruebas; lo que lee y guarda está en balance-server.ts.
 *
 * Las notas NO las pone la IA: salen de los partidos con las cuentas de aquí abajo. Don Rayo solo las comenta y, como
 * es el presidente, al final sube la media «por decreto». A la IA van apodos y cifras, nada más.
 */
import { PRESIDENT } from "../noticias/president.ts";
import type { SumApp, SumCallup, SumGoal, SumMatch } from "./season-summary.ts";
import { teamSummary } from "./season-summary.ts";

// ───────────────────────── Cuándo toca ─────────────────────────

/** Un partido de liga, lo justo para saber si toca hacer balance. */
export type LeagueGame = { competition: string; season: string; date: string; status: string; gf: number | null; ga: number | null };
export type BalanceStage = {
  competition: string; season: string;
  /** false: aún falta algún partido y la nota es provisional. */
  final: boolean;
  /** Partidos que faltan. */
  left: number;
  /** Cambia al jugarse otro partido o al corregirse un resultado: entonces Don Rayo vuelve a hablar. */
  key: string;
};

/** Con menos partidos no hay nada que repasar. */
const MIN_PLAYED = 5;
/** Días sin jugar para llamarlo parón. */
const BREAK_DAYS = 14;
/** Con más partidos por delante, la liga está a medias: no es un balance. */
const MAX_LEFT = 2;
/** Días que sigue en Inicio al acabar la liga. */
const HOME_DAYS = 21;

const days = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const isPlayed = (g: LeagueGame) => g.status === "played" && g.gf != null && g.ga != null;

/**
 * ¿Toca hacer balance hoy? Sí desde dos días después del último partido (con el acta y el MVP ya cerrados) si la liga
 * ha acabado, o si solo faltan uno o dos partidos y hay un parón de por medio; en ese caso, hasta la antevíspera del siguiente.
 */
export function balanceStage(games: LeagueGame[], today: string): BalanceStage | null {
  const byComp = new Map<string, LeagueGame[]>();
  for (const g of games) byComp.set(g.competition, [...(byComp.get(g.competition) ?? []), g]);
  let best: { stage: BalanceStage; last: string } | null = null;
  for (const [competition, list] of byComp) {
    const played = list.filter(isPlayed);
    if (played.length < MIN_PLAYED) continue;
    const left = list.filter((g) => !isPlayed(g) && g.status !== "cancelled");
    const last = played.map((g) => g.date).sort().pop()!;
    const since = days(last, today);
    if (since < 2) continue;
    if (left.length) {
      const next = left.map((g) => g.date).sort()[0];
      // Un partido con la fecha pasada y sin resultado: falta apuntarlo, no es un parón
      if (left.length > MAX_LEFT || days(last, next) < BREAK_DAYS || days(today, next) < 2) continue;
    } else if (since > HOME_DAYS) continue;
    const t = played.reduce((a, g) => ({ gf: a.gf + g.gf!, ga: a.ga + g.ga! }), { gf: 0, ga: 0 });
    const stage = { competition, season: played[0].season, final: !left.length, left: left.length, key: `c${competition}-${played.length}-${t.gf}-${t.ga}` };
    if (!best || last > best.last) best = { stage, last };
  }
  return best?.stage ?? null;
}

// ───────────────────────── Las notas ─────────────────────────

export type SubjectKey = "resultados" | "ataque" | "defensa" | "compromiso" | "limpio";
export type Subject = { key: SubjectKey; label: string; emoji: string; /** De 0 a 10, de medio en medio. */ grade: number; /** De dónde sale. */ fact: string; /** Lo que apunta Don Rayo al margen. */ note: string };
export type Report = { subjects: Subject[]; /** La media de verdad. */ average: number; /** La que pone Don Rayo. */ final: number; verdict: string };

const half = (n: number) => Math.round(Math.max(0, Math.min(10, n)) * 2) / 2;
/** «6,5» */
export const gradeText = (n: number) => String(n).replace(".", ",");
const WORDS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez"];
/** «seis y medio», para que la voz lo diga bien. */
export const gradeWords = (n: number) => (n === 0.5 ? "medio punto" : `${WORDS[Math.floor(n)]}${n % 1 ? " y medio" : ""}`);
const dec = (n: number) => n.toFixed(1).replace(".", ",");
const n1 = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Lo que apunta al margen, según la nota: floja, regular, buena. */
const NOTES: Record<SubjectKey, [string, string, string]> = {
  resultados: [
    "Los puntos los tengo yo guardados en el despacho. Es una inversión.",
    "Ni para tirar cohetes ni para esconderse. Yo compré cohetes igual.",
    "Que vayan haciendo hueco en la vitrina. Y que alguien compre una vitrina.",
  ],
  ataque: [
    "Las porterías de este grupo son más pequeñas. Lo he medido con el bastón.",
    "Se marca. No tanto como yo a su edad, pero se marca.",
    "Esto es un escándalo. Los porteros rivales ya nos felicitan por Navidad.",
  ],
  defensa: [
    "Somos gente hospitalaria: llaman a la puerta y abrimos.",
    "Entran los justos. A alguno hasta le hemos pedido el carné.",
    "Por ahí no pasa ni el cartero.",
  ],
  compromiso: [
    "El botón de «Voy» no muerde. Lo he probado yo.",
    "Contestan. Tarde, como a su madre, pero contestan.",
    "Contestan antes que a su madre. Así da gusto.",
  ],
  limpio: [
    "Tarjetas tenemos. Me falta la del autobús.",
    "Alguna tarjeta hay. Fue el viento.",
    "Unos caballeros. Me preocupa un poco.",
  ],
};
const noteOf = (k: SubjectKey, g: number) => NOTES[k][g < 5 ? 0 : g < 7 ? 1 : 2];

export type BalanceData = { matches: SumMatch[]; apps: SumApp[]; goals: SumGoal[]; callups: SumCallup[] };
export type LeagueLine = { pos: number; total: number; /** Goles por partido y equipo en toda la liga. */ avgGoals: number } | null;

/**
 * El boletín. Un 5 es «lo normal en esta liga»: la mitad de los puntos que se reparten, o marcar y encajar lo mismo
 * que la media de los equipos (si la web de la liga no responde, la media de nuestros partidos).
 */
export function reportCard(d: BalanceData, league: LeagueLine): Report | null {
  const t = teamSummary(d.matches);
  if (!t.played) return null;
  const pts = t.W * 3 + t.D;
  const share = pts / (t.played * 3);
  const avg = league?.avgGoals || (t.gf + t.ga) / (2 * t.played) || 1;
  const gf = t.gf / t.played, ga = t.ga / t.played;
  const yellows = d.apps.reduce((n, a) => n + a.yellows, 0), reds = d.apps.filter((a) => a.red).length;
  const asked = d.callups.length, answered = d.callups.filter((c) => c.reply !== "pending").length;

  const mk = (key: SubjectKey, label: string, emoji: string, raw: number, fact: string): Subject => {
    const grade = half(raw);
    return { key, label, emoji, grade, fact, note: noteOf(key, grade) };
  };
  const subjects = [
    // 45 % de los puntos es un 5; 85 %, un 10
    mk("resultados", "Resultados", "📈", share <= 0.45 ? (share / 0.45) * 5 : 5 + ((share - 0.45) / 0.4) * 5,
      `${pts} de ${t.played * 3} puntos · ${t.W} G, ${t.D} E, ${t.L} P`),
    mk("ataque", "Ataque", "⚽", (gf / avg) * 5, `${n1(t.gf, "gol", "goles")}, ${dec(gf)} por partido`),
    mk("defensa", "Defensa", "🧱", ga === 0 ? 10 : (avg / ga) * 5, `${n1(t.ga, "encajado", "encajados")}, ${dec(ga)} por partido`),
    ...(asked ? [mk("compromiso", "Compromiso", "🙋", (answered / asked) * 10, `${Math.round((answered / asked) * 100)} % de convocatorias contestadas`)] : []),
    // Dos amarillas por partido son un 5; una roja pesa como tres amarillas
    ...(d.apps.length ? [mk("limpio", "Juego limpio", "🤝", 10 - ((yellows + reds * 3) / t.played) * 2.5,
      yellows + reds ? [yellows ? n1(yellows, "amarilla", "amarillas") : null, reds ? n1(reds, "roja", "rojas") : null].filter(Boolean).join(" y ") : "Ni una tarjeta")] : []),
  ];
  const weight: Record<SubjectKey, number> = { resultados: 4, ataque: 2, defensa: 2, compromiso: 1, limpio: 1 };
  const average = half(subjects.reduce((a, s) => a + s.grade * weight[s.key], 0) / subjects.reduce((a, s) => a + weight[s.key], 0));
  // El presidente no suspende a los suyos: a los flojos les sube más, y nunca pasa de 10
  const final = half(average < 5 ? Math.max(5, average + 2) : average + 1);
  return { subjects, average, final, verdict: verdictOf(final) };
}

export function verdictOf(n: number): string {
  if (n >= 10) return "Matrícula de honor";
  if (n >= 9) return "Sobresaliente";
  if (n >= 7) return "Notable";
  if (n >= 6) return "Bien";
  return "Aprobado por decreto";
}

// ───────────────────────── Lo que no se le escapa ─────────────────────────

export type Highlight = { emoji: string; label: string; value: string };
export type BalanceFacts = {
  league: string; played: number; W: number; D: number; L: number; gf: number; ga: number;
  pos: { pos: number; total: number } | null;
  report: Report;
  highlights: Highlight[];
  /** El partido que falta: «RL Redux, el domingo 10 de enero». */
  next: string | null;
  left: number;
};

/** Quién lidera una cuenta (con empates), a partir de `min`. «Dani y Fuentes» o null. */
function leaders(ids: (string | null)[], nameOf: (id: string) => string, min = 2): { names: string; n: number } | null {
  const m = new Map<string, number>();
  for (const id of ids) if (id) m.set(id, (m.get(id) ?? 0) + 1);
  const top = Math.max(0, ...m.values());
  if (top < min) return null;
  const names = [...m].filter(([, v]) => v === top).map(([id]) => nameOf(id)).sort((a, b) => a.localeCompare(b, "es"));
  // Con más de tres empatados no destaca nadie
  return names.length > 3 ? null : { names: names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`, n: top };
}

export function highlightsOf(d: BalanceData, nameOf: (id: string) => string): Highlight[] {
  const played = d.matches.filter((m) => m.goals_for != null && m.goals_against != null);
  const out: Highlight[] = [];
  const add = (emoji: string, label: string, x: { names: string; n: number } | null, one: string, many: string) => {
    if (x) out.push({ emoji, label, value: `${x.names} · ${n1(x.n, one, many)}` });
  };
  add("⚽", "Máximo goleador", leaders(d.goals.map((g) => g.scorer_id), nameOf), "gol", "goles");
  add("🎯", "Más pases de gol", leaders(d.goals.map((g) => g.assist_id), nameOf), "asistencia", "asistencias");
  add("⭐", "Más veces MVP", leaders(played.map((m) => m.mvp_player_id), nameOf), "vez", "veces");
  add("🦾", "El que más ha jugado", leaders(d.apps.map((a) => a.player_id), nameOf), "partido", "partidos");
  const best = [...played].filter((m) => m.goals_for! > m.goals_against!).sort((a, b) => (b.goals_for! - b.goals_against!) - (a.goals_for! - a.goals_against!) || b.goals_for! - a.goals_for!)[0];
  if (best) out.push({ emoji: "🎉", label: "La mejor tarde", value: `${best.goals_for}-${best.goals_against} al ${best.rival}` });
  return out;
}

// ───────────────────────── Lo que dice ─────────────────────────

/** Como mucho, lo que cabe en ~65 s de voz. */
export const BALANCE_MAX = 1100;

export function buildBalancePrompt(f: BalanceFacts, club = "Rayo Vallecañas"): string {
  const l: string[] = [];
  l.push(`Eres ${PRESIDENT}, el presidente del ${club}, un equipo amateur de fútbol 7 de Salamanca (colores rojo, negro y dorado).`);
  l.push("Eres un presidente de los de antes: unos setenta años, castizo, chulesco y vacilón, orgulloso de su equipo hasta la fanfarronería, con mucha retranca y la lengua muy suelta.");
  l.push(`Haces balance del ${f.league} delante de la prensa y le pones nota al equipo, como un maestro que lee el boletín a su manera.`);
  l.push("", "DATOS (son los únicos datos reales: no inventes otros):");
  l.push(`- ${n1(f.played, "partido", "partidos")}: ${n1(f.W, "ganado", "ganados")}, ${n1(f.D, "empatado", "empatados")} y ${n1(f.L, "perdido", "perdidos")}. ${f.gf} goles a favor y ${f.ga} en contra.`);
  if (f.pos) l.push(`- Puesto en la liga: ${f.pos.pos}º de ${f.pos.total}.`);
  for (const h of f.highlights) l.push(`- ${h.label}: ${h.value.replace(" · ", ", ")}.`);
  l.push(f.next ? `- Aún ${f.left === 1 ? "falta un partido" : `faltan ${f.left} partidos`}; el siguiente, ${f.next}. La nota es provisional.` : "- La liga ha terminado: la nota es definitiva.");
  l.push("", "BOLETÍN (notas sobre diez, ya puestas; no las cambies):");
  for (const s of f.report.subjects) l.push(`- ${s.label}: ${gradeWords(s.grade)}.`);
  l.push(`- Media: ${gradeWords(f.report.average)}.`);
  l.push(`- NOTA DEL PRESIDENTE: ${gradeWords(f.report.final)} (se la subes tú, por decreto, porque para eso eres el presidente).`);
  l.push("", "REGLAS:");
  l.push("- Entre 7 y 9 frases cortas, como mucho 130 palabras en total. Se va a leer en voz alta.");
  l.push("- Empieza saludando a la prensa con chulería. Repasa cómo ha ido (partidos ganados, empatados y perdidos, y el puesto si lo hay), nombra a dos o tres jugadores de los de arriba con su dato, comenta una o dos notas del boletín y acaba con la nota del presidente: di la media y la nota que pones tú, con esas palabras exactas.");
  l.push("- Si ha ido mal, no reconozcas nada: excusas exageradas y absurdas (el césped, la luna, el bocadillo del descanso), pero sin mentir con los números. Si ha ido bien, fanfarronea sin freno.");
  l.push(f.next ? "- Avisa de que falta por jugar y de que la nota puede cambiar. No digas cómo va a acabar ese partido." : "- Despide la liga y mira a la siguiente con ganas.");
  l.push("- No hables de ascensos ni de descensos: no tienes ese dato.");
  l.push("- Vacila con cariño a los jugadores que nombres, siempre en broma sana, y nunca le eches la culpa a nadie del equipo.");
  l.push("- Provocar no es faltar: sin insultar, sin tacos, sin burlarte del físico, el origen o la vida de nadie, sin nombrar a jugadores de otros equipos y sin hablar mal de los árbitros.");
  l.push("- Nombra a los jugadores solo por el nombre que aparece arriba (es su apodo). No inventes jugadas, resultados ni nombres.");
  l.push("- En español de España. Sin emojis, sin hashtags, sin comillas y sin acotaciones. Las notas y los números, en letra.");
  l.push("", "DEVUELVE SOLO LO QUE DICE, en un único párrafo, sin nada antes ni después.");
  return l.join("\n");
}

/** Lo que dice si la IA no contesta (o mientras graba): escrito a mano, con la voz del móvil. */
export function fallbackBalance(f: BalanceFacts): string {
  const top = f.highlights[0];
  return [
    `Buenas tardes, señores de la prensa, y apunten, que esto no lo repito.`,
    `${f.next ? "Llevamos" : "Hemos jugado"} ${n1(f.played, "partido", "partidos")} del ${f.league}: ${n1(f.W, "ganado", "ganados")}, ${n1(f.D, "empatado", "empatados")} y ${n1(f.L, "perdido", "perdidos")}.`,
    f.W >= f.L ? "Lo que yo decía en verano, y nadie me hizo caso." : "Los perdidos los he mandado revisar, porque a mí esas cuentas no me salen.",
    top ? `En lo de ${top.label.toLowerCase()} manda ${top.value.replace(" · ", ", con ")}, y que no me venga a pedir aumento.` : null,
    `El boletín dice que la media es un ${gradeWords(f.report.average)}.`,
    `Pero el presidente soy yo, así que por decreto les pongo un ${gradeWords(f.report.final)}.`,
    f.next ? `Y ojo, que ${f.left === 1 ? "falta un partido" : `faltan ${f.left} partidos`} y todavía puedo cambiar de opinión.` : "Y ahora, a por la siguiente, que ya tengo el puro comprado.",
  ].filter(Boolean).join(" ");
}

/** ¿Ha dicho la nota buena? Si la IA se la inventa, no vale. */
export const saysGrade = (text: string, r: Report) => {
  const t = text.toLowerCase();
  return new RegExp(`(?<!\\p{L})${gradeWords(r.final)}(?!\\p{L}${r.final % 1 ? "" : "| y medio"})`, "u").test(t) || t.includes(gradeText(r.final));
};

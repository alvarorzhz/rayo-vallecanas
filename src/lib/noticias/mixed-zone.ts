/**
 * 5.42.0 · La zona mixta: a quién se pregunta al acabar el partido y qué se le pregunta (sin servidor, con pruebas).
 * Las preguntas salen del acta, sin IA: quien marcó, el portero, a quien sacaron una tarjeta…
 */
export const ZONE_MAX = 140;
export const ZONE_QUESTION_MAX = 160;
export const ZONE_ASK = 3;

export type ZoneStatus = "pending" | "answered" | "declined";

/** Lo que hizo uno en el partido. */
export type ZonePlayer = {
  id: string; goals: number; assists: number; goalkeeper: boolean; conceded: number; yellows: number; red: boolean;
  /** Ya le preguntaron en alguno de los últimos partidos. */
  recent: boolean;
};
export type ZoneMatch = { id: string; rival: string; goalsFor: number; goalsAgainst: number };

type Reason = "hat" | "goals" | "goal" | "red" | "clean" | "busy" | "assists" | "yellow" | "win" | "draw" | "loss";
/** Cuánto interesa lo que tenga que contar. */
const WEIGHT: Record<Reason, number> = { hat: 100, goals: 90, clean: 80, red: 75, goal: 70, assists: 60, busy: 50, yellow: 20, win: 10, draw: 10, loss: 10 };

const ASK: Record<Reason, ((m: ZoneMatch, p: ZonePlayer) => string)[]> = {
  hat: [
    (m, p) => `${p.goals} goles al ${m.rival}. ¿Dónde vas a poner el balón?`,
    (_, p) => `Hoy has marcado ${p.goals}. ¿Con cuál te quedas?`,
  ],
  goals: [
    (m) => `Dos goles al ${m.rival}. ¿Con cuál te quedas?`,
    () => "Hoy has marcado dos. ¿Qué desayunaste?",
  ],
  goal: [
    () => "¿Qué se te pasó por la cabeza al marcar?",
    (m) => `Cuéntanos tu gol al ${m.rival} como si no lo hubiera visto nadie.`,
    () => "¿A quién le dedicas el gol?",
  ],
  clean: [
    (m) => `Portería a cero contra el ${m.rival}. ¿Cuál fue la parada del día?`,
    () => "Hoy no te han metido ni uno. ¿A quién de la defensa invitas a algo?",
  ],
  busy: [
    () => "Hoy has tenido trabajo en la portería. ¿Qué les dirías a los de delante?",
    (m) => `¿Qué tenía el ${m.rival} que no tuvieran otros?`,
  ],
  red: [
    () => "Roja. ¿Cómo lo viste tú desde dentro?",
    () => "Te fuiste antes de tiempo. ¿Qué les has dicho a los compañeros?",
  ],
  assists: [
    (_, p) => `Has dado ${p.assists} pases de gol. ¿Quién te debe una caña?`,
    () => "Hoy has repartido goles. ¿No te apetecía marcar a ti?",
  ],
  yellow: [
    () => "Amarilla. ¿Era o no era?",
  ],
  win: [
    (m) => `Victoria ante el ${m.rival}. ¿Dónde se ganó el partido?`,
    () => "Resume el partido para quien no ha podido venir.",
    () => "¿Qué se ha oído hoy en el vestuario después de ganar?",
  ],
  draw: [
    (m) => `Empate con el ${m.rival}. ¿Punto ganado o dos perdidos?`,
    () => "Resume el partido para quien no ha podido venir.",
    () => "¿Qué jugada repetirías hoy si pudieras?",
  ],
  loss: [
    (m) => `El ${m.rival} se lleva el partido. ¿Qué faltó hoy?`,
    () => "¿Qué te llevas de bueno de un día como hoy?",
    () => "¿Qué se dice en el vestuario un día así?",
  ],
};

const reasonOf = (m: ZoneMatch, p: ZonePlayer): Reason =>
  p.goals >= 3 ? "hat" : p.goals === 2 ? "goals"
    : p.goalkeeper && p.conceded === 0 && m.goalsAgainst === 0 ? "clean"
      : p.red ? "red" : p.goals === 1 ? "goal" : p.assists >= 2 ? "assists"
        : p.goalkeeper && p.conceded >= 4 ? "busy" : p.yellows ? "yellow"
          : m.goalsFor > m.goalsAgainst ? "win" : m.goalsFor === m.goalsAgainst ? "draw" : "loss";

/** Un número fijo para cada texto: el mismo partido reparte siempre las mismas preguntas. */
function seed(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/** A quién se pregunta y qué: hasta tres, primero quien más tiene que contar y sin repetir a los de los últimos partidos. */
export function pickZone(m: ZoneMatch, players: ZonePlayer[], max = ZONE_ASK): { player_id: string; question: string }[] {
  const used = new Set<string>();
  return players
    .map((p) => { const reason = reasonOf(m, p); return { p, reason, score: WEIGHT[reason] - (p.recent ? 45 : 0), tie: seed(`${m.id}${p.id}`) }; })
    .sort((a, b) => b.score - a.score || a.tie - b.tie)
    .slice(0, max)
    .map(({ p, reason, tie }) => {
      const all = ASK[reason].map((f) => f(m, p));
      const from = tie % all.length;
      const turn = [...all.slice(from), ...all.slice(0, from)];
      const question = (turn.find((q) => !used.has(q)) ?? turn[0]).slice(0, ZONE_QUESTION_MAX);
      used.add(question);
      return { player_id: p.id, question };
    });
}

/** Lo que se escribe, como se guarda: en una línea y sin las comillas de fuera (ya las pone La Voz). */
export function cleanAnswer(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const bare = flat.match(/^[«"“]([^«»"“”]+)[»"”]$/)?.[1].trim();
  return (bare || flat).slice(0, ZONE_MAX);
}

/** Una respuesta lista para enseñar. */
export type ZoneQuote = { id: string; name: string; number: number | null; photo: string | null; question: string; answer: string };
export const zoneBy = (z: Pick<ZoneQuote, "name" | "number">) => (z.number != null ? `${z.name}, dorsal ${z.number}` : z.name);

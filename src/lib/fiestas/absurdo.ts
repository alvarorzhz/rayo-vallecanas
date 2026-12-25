/**
 * Departamento de Estadística Absurda del Rayo (4.30.2). Sorpresa: no sale en Novedades.
 * En la previa, datos con pinta de serios y sin ningún sentido, sacados de los partidos de verdad: «Cuando Pitu
 * contesta "Voy" el primero, el Rayo no pierde: 3 de 3». Si la condición se cumple también en el próximo partido,
 * lo dice («Y esta vez Pitu ya ha contestado el primero 👀»).
 *
 * 5.36.0 · Antes salía casi siempre lo mismo: solo se miraba ganar o perder, y se elegía entre los tres datos con más
 * partidos (los de calendario). Ahora:
 *  - hay muchas más circunstancias (absurdo-condiciones.ts), y de cada una se miran también los goles;
 *  - hay datos que son solo cuentas sin sentido (absurdo-cuentas.ts);
 *  - cada partido lleva su informe, con datos de familias distintas y sin repetir los de los partidos anteriores. No
 *    hace falta guardar nada: se repasan en orden los partidos de la temporada y se ve qué se contó en cada uno.
 * Puro, con pruebas.
 */
import { seasonOf } from "../comun/season.ts";
import { conditions, type Family, type HistMatch, type Upcoming } from "./absurdo-condiciones.ts";
import { cuentas } from "./absurdo-cuentas.ts";
import { cap, dec, hash, pickBy, pl, plain } from "./absurdo-texto.ts";

export type { HistMatch, Upcoming } from "./absurdo-condiciones.ts";
export type Dato = { text: string; now: string | null };
export type Candidato = Dato & {
  /** De qué va: el mismo asunto no se repite, aunque se cuente de otra manera. */
  key: string;
  family: Family;
  /** Qué se dice de ello (que se gana, que se marca más…): en un mismo informe, mejor no repetir la gracia. */
  kind: string;
  score: number;
  /** Se cumple también en el próximo partido. */
  fits: boolean;
  /** Si el partido ya se jugó (la crónica): si también se cumplió ese día. */
  today: boolean;
};
type Names = Map<string, string>;

/** Cuántos datos enseña la previa, y cuántos partidos tienen que pasar para volver a contar uno. */
export const PER_MATCH = 4;
const MEMORY = 6;
/** Partidos con la condición para que haya dato, y partidos jugados para abrir el departamento. */
const MIN = 3;
const MIN_HIST = 4;

const GAFE = ["Mala suerte, no hay otra explicación.", "Se ha abierto una investigación.", "Propondremos prohibirlo.", "El departamento lo achaca a las vibraciones."];

type Finding = { text: string; bonus: number; kind: string };

/** Lo que se puede decir de los partidos en los que se cumple (`yes`) frente a los que no (`no`). */
function findings(label: string, yes: HistMatch[], no: HistMatch[], opt: { person: boolean; scoring: boolean; seed: string }): Finding[] {
  const out: Finding[] = [];
  const n = yes.length;
  const L = cap(label);
  const count = (l: HistMatch[], ok: (m: HistMatch) => boolean) => l.filter(ok).length;
  const won = (m: HistMatch) => m.gf > m.ga, lost = (m: HistMatch) => m.gf < m.ga;
  const w = count(yes, won), l = count(yes, lost), d = n - w - l;
  const say = (kind: string, bonus: number, ...texts: string[]) => out.push({ kind, bonus, text: pickBy(texts, opt.seed) });

  // Solo vale si fuera de la condición la cosa cambia (si no, no es dato, es la temporada)
  if (w === n && count(no, won) < no.length) {
    say("pleno", 5, `${L}, el Rayo gana siempre: ${w} de ${n}.`, `${L}, pleno del Rayo: ${n} partidos y ${n} victorias.`, `${L}, ${w} de ${w}: el Rayo no falla nunca.`);
  } else if (l === 0 && w > 0 && count(no, lost) > 0) {
    const r = `${pl(w, "victoria", "victorias")} y ${pl(d, "empate", "empates")} en ${n} partidos`;
    say("invicto", 4, `${L}, el Rayo no conoce la derrota: ${r}.`, `${L}, al Rayo no hay quien le gane: ${r}.`, `${L}, el Rayo es invencible: ${r}.`);
  } else if (!opt.person && w === 0 && count(no, won) > 0) {
    say("gafe", 3, `${L}, el Rayo no ha ganado nunca: ${n} partidos, ${pl(l, "derrota", "derrotas")} y ${pl(d, "empate", "empates")}. ${pickBy(GAFE, opt.seed)}`);
  }
  if (opt.scoring || no.length < 2) return out;

  const avg = (list: HistMatch[], f: (m: HistMatch) => number) => list.reduce((s, m) => s + f(m), 0) / list.length;
  const goals = (x: number) => `${dec(x)} ${dec(x) === "1" ? "gol" : "goles"}`;
  const a = avg(yes, (m) => m.gf), b = avg(no, (m) => m.gf);
  if (a - b >= 1 && a >= b * 1.4) say("marca", 3, `${L}, el Rayo marca ${goals(a)} por partido. Cuando no, ${dec(b)}.`, `${L}, nos hinchamos a goles: ${goals(a)} por partido, frente a ${dec(b)} el resto de las veces.`);
  else if (!opt.person && b - a >= 1 && b >= a * 1.4) say("marca", 2, `${L}, al Rayo se le encoge la portería contraria: ${goals(a)} por partido, frente a ${dec(b)} el resto de las veces.`);
  const c = avg(yes, (m) => m.ga), e = avg(no, (m) => m.ga);
  if (e - c >= 1 && e >= c * 1.4) say("encaja", 3, `${L}, al Rayo solo le meten ${goals(c)} por partido. Cuando no, ${dec(e)}.`, `${L}, somos un muro: ${goals(c)} en contra por partido, frente a ${dec(e)} el resto de las veces.`);
  else if (!opt.person && c - e >= 1 && c >= e * 1.4) say("encaja", 1, `${L}, nos llueven los goles: ${goals(c)} en contra por partido, frente a ${dec(e)} el resto de las veces. ${pickBy(GAFE, opt.seed)}`);

  const always = (ok: (m: HistMatch) => boolean) => count(yes, ok) === n && count(no, ok) < no.length;
  const total = (m: HistMatch) => m.gf + m.ga;
  if (always((m) => total(m) % 2 === 0)) say("suma", 2, `${L}, entre los dos equipos siempre suman un número par de goles: ${n} de ${n}.`);
  if (always((m) => total(m) % 2 === 1)) say("suma", 2, `${L}, entre los dos equipos siempre suman un número impar de goles: ${n} de ${n}.`);
  if (always((m) => m.gf > 0)) say("moja", 1, `${L}, el Rayo siempre moja: ha marcado en los ${n} partidos.`);
  if (n >= 4 && always((m) => Math.abs(m.gf - m.ga) <= 1)) say("apretado", 1, `${L}, siempre acabamos apretados: ${n} partidos y ninguno decidido por más de un gol. Traed tila.`);
  return out;
}

const chrono = (a: HistMatch, b: HistMatch) => a.date.localeCompare(b.date) || (a.kickoff ?? "").localeCompare(b.kickoff ?? "") || a.id.localeCompare(b.id);

/** Todos los datos que salen con los partidos que hay, del mejor al peor para este partido. */
export function datosAbsurdos(hist: HistMatch[], up: Upcoming, names: Names): Candidato[] {
  if (hist.length < MIN_HIST) return [];
  const list = [...hist].sort(chrono);
  const played = list.find((m) => m.id === up.id);
  const out: Candidato[] = [];
  for (const c of conditions(list, names)) {
    const yes: HistMatch[] = [], no: HistMatch[] = [];
    for (const m of list) { const r = c.test(m); if (r != null) (r ? yes : no).push(m); }
    if (yes.length < MIN || !no.length) continue;
    const now = played ? null : c.now(up);
    const seed = `${c.key}-${up.id}`;
    for (const f of findings(c.label, yes, no, { person: !!c.person, scoring: !!c.scoring, seed })) {
      const score = Math.min(yes.length, 6) + f.bonus + (now ? 6 : 0) + (c.person ? 2 : 0) + (hash(seed + f.kind) % 5);
      out.push({ key: c.key, family: c.family, kind: f.kind, text: f.text, now, score, fits: !!now, today: !!played && yes.includes(played) });
    }
  }
  // Las cuentas miran al próximo partido: en la crónica ya no pintan nada
  if (!played) {
    const season = seasonOf(up.date);
    for (const c of cuentas(list, list.filter((m) => seasonOf(m.date) === season), up, names)) {
      out.push({ ...c, kind: c.key, score: (c.family === "formula" ? 7 : 11) + (hash(`${c.key}-${up.id}`) % 7), fits: false, today: false });
    }
  }
  return out.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key) || a.text.localeCompare(b.text));
}

/** Lo que ya se ha contado: en qué partido (por orden) salió cada asunto por última vez. */
type Used = Map<string, number>;

/** Los mejores `n`: primero lo que no se ha contado hace poco, y variado: de familias distintas y sin repetir la gracia, mientras haya. */
function choose(all: Candidato[], n: number, used: Used, turn: number): Candidato[] {
  const cost = (c: Candidato) => { const u = used.get(c.key); return u == null ? 0 : 20 * Math.max(0, MEMORY + 1 - (turn - u)); };
  const left = all.map((c) => ({ c, v: c.score - cost(c) })).sort((a, b) => b.v - a.v);
  const out: Candidato[] = [];
  while (out.length < n) {
    const free = left.filter(({ c }) => !out.some((o) => o.key === c.key));
    if (!free.length) break;
    const same = (c: Candidato) => 12 * out.filter((o) => o.family === c.family).length + 6 * out.filter((o) => o.kind === c.kind).length;
    const best = free.map((x) => ({ c: x.c, v: x.v - same(x.c) })).sort((a, b) => b.v - a.v)[0];
    out.push(best.c);
  }
  return out;
}

export type Informe = {
  /** Los que enseña la previa, con el mejor delante. */
  previa: Dato[];
  /** El que se le pasa a Don Rayo para la previa: otro distinto. */
  donRayo: Candidato | null;
  /** El de Don Rayo para la crónica (solo si el partido ya está jugado). */
  cronica: Candidato | null;
};

/** El informe de un partido, sabiendo lo que se contó en los anteriores de la temporada. */
export function informeAbsurdo(hist: HistMatch[], up: Upcoming, names: Names): Informe {
  const list = [...hist].sort(chrono);
  const mine = list.find((m) => m.id === up.id);
  const isBefore = (m: HistMatch) => m.id !== up.id && (m.date < up.date || (m.date === up.date && (m.kickoff ?? "") <= (up.kickoff ?? "")));
  const before = list.filter(isBefore);
  const season = seasonOf(up.date);
  const used: Used = new Map();

  const report = (past: HistMatch[], u: Upcoming, turn: number, result?: HistMatch): Informe => {
    const picks = choose(datosAbsurdos(past, u, names), PER_MATCH + 1, used, turn);
    for (const p of picks) used.set(p.key, turn);
    let cronica: Candidato | null = null;
    if (result) {
      const all = datosAbsurdos([...past, result], u, names);
      const hoy = all.filter((x) => x.today);
      cronica = choose(hoy.length ? hoy : all, 1, used, turn)[0] ?? null;
      if (cronica) used.set(cronica.key, turn);
    }
    // El segundo mejor es para Don Rayo; si solo hay uno, lo comparten
    const donRayo = picks[1] ?? picks[0] ?? null;
    return { previa: picks.filter((_, i) => i !== 1).map(({ text, now }) => ({ text, now })), donRayo, cronica };
  };

  let turn = 0;
  before.forEach((m, i) => { if (seasonOf(m.date) === season) report(before.slice(0, i), upOf(m), turn++, m); });
  return report(before, up, turn, mine);
}

/** Un partido jugado, visto como cuando estaba por jugar. */
const upOf = (m: HistMatch): Upcoming => ({
  id: m.id, date: m.date, kickoff: m.kickoff, rival: m.rival, home: m.home, venue: m.venue, locker: m.locker, firstYes: m.firstYes, going: m.apps.map((a) => a.id),
});

/**
 * 4.38.0 · El dato absurdo que le pasa la redacción a Don Rayo para su rueda de prensa, en texto llano.
 * Previa: uno distinto de los que enseña la previa (5.36.0). Crónica (el partido ya está en `hist`): mejor uno que se
 * ha vuelto a cumplir hoy, que da para presumir («la ciencia no falla») o para la excusa.
 */
export function datoDonRayo(hist: HistMatch[], up: Upcoming, names: Names, phase: "previa" | "cronica"): string | null {
  const i = informeAbsurdo(hist, up, names);
  if (phase === "cronica") return i.cronica && plain(i.cronica.today ? `${i.cronica.text} Y hoy se ha vuelto a cumplir.` : i.cronica.text);
  const d = i.donRayo;
  if (!d) return null;
  if (!d.now) return plain(d.text);
  return plain(d.fits ? `${d.text} ${plain(d.now).replace(/^[YE]\b/, "Y ojo:")}.` : `${d.text} ${d.now}`);
}

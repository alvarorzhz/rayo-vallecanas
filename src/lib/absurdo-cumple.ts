/**
 * 4.33.0 · Departamento de Estadística Absurda, sección Cumpleaños.
 * El día del cumple, en su tarjeta, un dato con pinta de serio y ningún sentido sacado de sus partidos de verdad:
 * «En noviembre, el mes de su cumple, Pitu marca 0,8 goles por partido. El resto del año, 0,2.»
 * Siempre sale algo: si no hay datos, el departamento «sigue investigando». Puro, con pruebas.
 */
import { hash, type Dato } from "./absurdo.ts";

export type CumpleApp = { date: string; goals: number; assists: number; mvp: boolean };
export type TeamGame = { date: string; gf: number; ga: number };
export type CumpleInput = {
  playerId: string;
  name: string;
  month: number;
  day: number;
  /** Año del cumpleaños que se celebra (para el día de la semana y para que el dato cambie cada año). */
  year: number;
  number: number | null;
  /** Sus partidos con el Rayo (todas las temporadas). */
  apps: CumpleApp[];
  /** Todos los partidos jugados del Rayo. */
  team: TeamGame[];
};

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const plural = (d: number) => `${DAYS[d]}${d === 0 || d === 6 ? "s" : ""}`;
const monthOf = (date: string) => Number(date.slice(5, 7));
const mmdd = (date: string) => date.slice(5, 10);
const pad = (n: number) => String(n).padStart(2, "0");
const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** 0,8 · 1 · 1,5 (con coma y sin «,0»). */
export const dec = (x: number) => (Math.round(x * 10) / 10).toString().replace(".", ",");
const pct = (n: number, d: number) => Math.round((n / d) * 100);
const wins = (g: TeamGame[]) => g.filter((x) => x.gf > x.ga).length;

type Cand = Dato & { key: string; score: number };

export function datosCumple(i: CumpleInput): Cand[] {
  const out: Cand[] = [];
  const n = i.name;
  const mes = MONTHS[i.month - 1];

  // Partidos jugados justo el día de su cumpleaños
  const onDay = i.apps.filter((a) => mmdd(a.date) === `${pad(i.month)}-${pad(i.day)}`);
  if (onDay.length) {
    const g = onDay.reduce((s, a) => s + a.goals, 0);
    out.push({
      key: "el-dia", score: 30,
      text: `${n} ha jugado ${pl(onDay.length, "partido", "partidos")} el mismo día de su cumpleaños${g ? ` y ha marcado ${pl(g, "gol", "goles")}` : " y no ha marcado ninguno"}.`,
      now: g ? "Se autorregala goles. El departamento lo aprueba." : "Ese día se le perdona todo.",
    });
  }

  // Dorsal y día del cumple
  if (i.number != null && i.number === i.day) {
    out.push({ key: "dorsal", score: 25, text: `Lleva el dorsal ${i.number} y cumple el día ${i.day}.`, now: "El departamento no cree en las casualidades." });
  }

  // Goles con el Rayo y día del cumple
  const goals = i.apps.reduce((s, a) => s + a.goals, 0);
  if (goals > 0 && goals === i.day) {
    out.push({ key: "goles-dia", score: 24, text: `Lleva ${pl(goals, "gol", "goles")} con el Rayo y cumple el día ${i.day}.`, now: "Esto ya no es estadística, es destino." });
  }

  // Sus goles en el mes del cumple frente al resto del año
  const inM = i.apps.filter((a) => monthOf(a.date) === i.month);
  const outM = i.apps.filter((a) => monthOf(a.date) !== i.month);
  if (inM.length >= 2 && outM.length >= 2) {
    const a = inM.reduce((s, x) => s + x.goals, 0) / inM.length;
    const b = outM.reduce((s, x) => s + x.goals, 0) / outM.length;
    const base = `En ${mes}, el mes de su cumple, ${n} marca ${dec(a)} ${a === 1 ? "gol" : "goles"} por partido. El resto del año, ${dec(b)}.`;
    if (a > 0 && a >= b * 1.5 && dec(a) !== dec(b)) out.push({ key: "mes-goles", score: 20 + inM.length, text: base, now: "Recomendamos celebrarle el cumple más a menudo." });
    else if (b > 0 && b >= a * 1.5 && dec(a) !== dec(b)) out.push({ key: "mes-goles", score: 16 + inM.length, text: base, now: "Los cumpleaños le sientan fatal a la puntería." });
  }

  // El Rayo en el mes de su cumple
  const tIn = i.team.filter((g) => monthOf(g.date) === i.month);
  const tOut = i.team.filter((g) => monthOf(g.date) !== i.month);
  if (tIn.length >= 3 && tOut.length >= 3) {
    const a = pct(wins(tIn), tIn.length);
    const b = pct(wins(tOut), tOut.length);
    const base = `En ${mes}, el mes del cumple de ${n}, el Rayo gana el ${a} % de los partidos. El resto del año, el ${b} %.`;
    if (a - b >= 20) out.push({ key: "mes-rayo", score: 15 + tIn.length, text: base, now: "Se sospecha de la tarta." });
    else if (b - a >= 20) out.push({ key: "mes-rayo", score: 12 + tIn.length, text: base, now: "Se estudia cambiarle el cumple de mes." });
  }

  // El día de la semana en que cae este año
  const wd = new Date(`${i.year}-${pad(i.month)}-${pad(i.day === 29 && i.month === 2 ? 28 : i.day)}T12:00:00Z`).getUTCDay();
  const onWd = i.team.filter((g) => new Date(`${g.date}T12:00:00Z`).getUTCDay() === wd);
  if (onWd.length >= 3) {
    const w = wins(onWd);
    if (w / onWd.length >= 0.6) out.push({ key: "semana", score: 10 + onWd.length, text: `Este año su cumple cae en ${DAYS[wd]}. Los ${plural(wd)}, el Rayo lleva ${pl(w, "victoria", "victorias")} en ${onWd.length} partidos.`, now: "¿Coincidencia? No creemos." });
    else if (w === 0) out.push({ key: "semana", score: 9 + onWd.length, text: `Este año su cumple cae en ${DAYS[wd]}. Los ${plural(wd)}, el Rayo no ha ganado nunca: ${onWd.length} partidos.`, now: "Que no se entere nadie." });
  }

  // Partidos y tartas
  if (i.apps.length >= 1) {
    out.push({ key: "tartas", score: 5, text: `${n} ha jugado ${pl(i.apps.length, "partido", "partidos")} con el Rayo y ha traído 0 tartas al vestuario.`, now: "Que nos conste. Hoy es buen día para empezar." });
  }

  out.push({ key: "investigando", score: 0, text: `Según nuestros cálculos, hoy ${n} es exactamente un año mayor que hace un año.`, now: "El departamento sigue investigando." });
  return out.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
}

/** El dato de su tarjeta: uno de los dos mejores, y cambia de un año a otro. */
export function datoCumple(i: CumpleInput): Dato {
  const all = datosCumple(i);
  const real = all.filter((x) => x.key !== "investigando").slice(0, 2);
  const top = real.length ? real : all;
  const pick = top[hash(`${i.playerId}-${i.year}`) % top.length];
  return { text: pick.text, now: pick.now };
}

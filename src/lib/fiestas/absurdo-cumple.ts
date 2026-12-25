/**
 * 4.35.0 · Departamento de Estadística Absurda, sección Cumpleaños.
 * El día del cumple, en su tarjeta, un dato con pinta de serio y ningún sentido sacado de sus partidos de verdad:
 * «En noviembre, el mes de su cumple, Pitu marca 0,8 goles por partido. El resto del año, 0,2.»
 * 5.36.0 · Bastantes más (su signo, con él en el campo, asistencias, sus días de suerte…) para que no salga lo de siempre.
 * Siempre sale algo: si no hay datos, el departamento «sigue investigando». Puro, con pruebas.
 */
import type { Dato } from "./absurdo.ts";
import { waxing, zodiac } from "./absurdo-condiciones.ts";
import { dec, shuffle, letters, mil, pl, plain } from "./absurdo-texto.ts";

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

  // 5.36.0 · Su signo del zodiaco
  const sign = zodiac(`${i.year}-${pad(i.month)}-${pad(i.day)}`);
  const inSign = i.team.filter((g) => zodiac(g.date) === sign);
  if (inSign.length >= 2) {
    const w = wins(inSign);
    out.push({
      key: "signo", score: 12 + inSign.length,
      text: `${n} es ${sign}. Con el Sol en ${sign}, el Rayo ha ganado ${w} de ${inSign.length} partidos.`,
      now: w / inSign.length >= 0.5 ? "Los astros lo tenían claro." : "Los astros prefieren no hacer declaraciones.",
    });
  }

  // Con él y sin él (solo si sale ganando: hoy es su día)
  const dates = new Set(i.apps.map((a) => a.date));
  const first = i.apps.map((a) => a.date).sort()[0];
  const withHim = i.team.filter((g) => dates.has(g.date)), without = i.team.filter((g) => first && g.date > first && !dates.has(g.date));
  if (withHim.length >= 3 && without.length >= 2) {
    const a = pct(wins(withHim), withHim.length), b = pct(wins(without), without.length);
    if (a > b) out.push({ key: "con-el", score: 14, text: `Con ${n} en el campo, el Rayo gana el ${a} % de los partidos. Sin su presencia, el ${b} %.`, now: "Queda prohibido faltar." });
  }

  // Goles en días pares o impares, según el día en que cumple
  const even = i.day % 2 === 0;
  const same = i.apps.filter((a) => (Number(a.date.slice(8, 10)) % 2 === 0) === even).reduce((s, a) => s + a.goals, 0);
  if (goals >= 3 && same / goals >= 0.6) {
    out.push({ key: "paridad", score: 13, text: `Cumple en día ${even ? "par" : "impar"} y ${same} de sus ${goals} goles han caído en día ${even ? "par" : "impar"}.`, now: "Que se lo expliquen a los escépticos." });
  }

  // Asistencias, MVP y goles por vela
  const assists = i.apps.reduce((s, a) => s + a.assists, 0);
  const mvps = i.apps.filter((a) => a.mvp).length;
  if (assists >= 2) out.push({ key: "regalos", score: 11, text: `${n} ha regalado ${assists} goles a sus compañeros en forma de asistencia.`, now: `Hoy le deben, como poco, ${assists} regalos.` });
  if (mvps) out.push({ key: "mvp", score: 11, text: `${n} ha sido MVP en ${pl(mvps, "partido", "partidos")} y cumpleañero solo en uno por año.`, now: "Ser MVP le cuesta menos de lo que parece." });
  if (goals >= 2) out.push({ key: "letras-goles", score: 9, text: `Lleva ${goals} goles y su nombre tiene ${pl(letters(n).length, "letra", "letras")}: sale a ${dec(goals / Math.max(1, letters(n).length))} por letra.`, now: "Ponerle un apodo más corto mejoraría la media." });
  if (i.number != null && i.number !== i.day) {
    const gap = Math.abs(i.number - i.day);
    out.push({ key: "dorsal-dia", score: 6, text: `Entre su dorsal (${i.number}) y el día de su cumple (${i.day}) hay una diferencia de ${gap}.`, now: `El departamento predice ${pl((gap % 3) + 1, "gol", "goles")} en su próximo partido.` });
  }

  // La luna que le toca este año
  const birthday = `${i.year}-${pad(i.month)}-${pad(i.day === 29 && i.month === 2 ? 28 : i.day)}`;
  const up = waxing(birthday);
  const moon = i.team.filter((g) => waxing(g.date) === up);
  if (moon.length >= 3) {
    out.push({ key: "luna", score: 9, text: `Este año su cumple cae con la luna ${up ? "creciendo" : "menguando"}. Con la luna así, el Rayo lleva ${pl(moon.reduce((s, g) => s + g.gf, 0), "gol", "goles")} en ${moon.length} partidos.`, now: "Se le pide que sople las velas mirando al cielo." });
  }

  // Kilómetros, minutos y goles del equipo con él en el campo
  if (i.apps.length >= 2) {
    out.push({ key: "kilometros", score: 8, text: `A 4 kilómetros por partido, ${n} lleva corridos unos ${mil(i.apps.length * 4)} con el Rayo.`, now: `Son ${mil(i.apps.length * 20)} vueltas a un campo de fútbol 7. Hoy puede ir andando.` });
    const seen = withHim.reduce((s, g) => s + g.gf, 0);
    if (seen >= 3) out.push({ key: "abrazos", score: 9, text: `${n} ha jugado partidos en los que el Rayo ha metido ${seen} goles. A 6 abrazos por gol, son ${mil(seen * 6)} abrazos.`, now: "Hoy se le deben unos cuantos más." });
  }

  // La fórmula de la casa
  out.push({ key: "formula", score: 6, text: `Si multiplicas las ${pl(letters(n).length, "letra", "letras")} de ${n} por el día ${i.day} de su cumple, sale ${letters(n).length * i.day}. Pasado por la fórmula del departamento, le tocan ${2 + ((letters(n).length * i.day) % 4)} goles antes de su próximo cumple.`, now: "Margen de error: todo." });

  // Partidos y tartas
  if (i.apps.length >= 1) {
    out.push({ key: "tartas", score: 5, text: `${n} ha jugado ${pl(i.apps.length, "partido", "partidos")} con el Rayo y ha traído 0 tartas al vestuario.`, now: "Que nos conste. Hoy es buen día para empezar." });
  }

  out.push({ key: "investigando", score: 0, text: `Según nuestros cálculos, hoy ${n} es exactamente un año mayor que hace un año.`, now: "El departamento sigue investigando." });
  return out.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
}

/** Los que se pueden pasar a la IA de Don Rayo: hablan de sus partidos, sin el día en que cumple ni su signo. */
const SIN_FECHA = new Set(["con-el", "regalos", "mvp", "letras-goles", "kilometros", "abrazos", "tartas"]);
/** Cuántos enseña la tarjeta (uno más, si se puede, es para Don Rayo). */
const PER_CARD = 4;

/**
 * 5.36.0 · Los datos de su cumple: varios para la tarjeta y otro distinto para la felicitación de Don Rayo.
 * Lo rarísimo (jugar ese día, su dorsal) va siempre primero. El resto, en un orden propio de cada persona que avanza
 * cada año: ni dos compañeros empiezan igual ni el año que viene sale lo mismo.
 */
export function informeCumple(i: CumpleInput): { tarjeta: Dato[]; donRayo: string | null } {
  const all = datosCumple(i);
  const rare = all.filter((x) => x.score >= 24);
  const rest = all.filter((x) => x.score < 24 && x.key !== "investigando")
    .sort((a, b) => shuffle(`${a.key}-${i.playerId}`) - shuffle(`${b.key}-${i.playerId}`));
  const from = rest.length ? (i.year * PER_CARD) % rest.length : 0;
  const list = [...rare, ...rest.slice(from), ...rest.slice(0, from)];
  // Don Rayo se queda el último que pueda usar, para no quitarle a la tarjeta los primeros
  const don = list.findLast((x) => SIN_FECHA.has(x.key)) ?? null;
  const card = list.filter((x) => x !== don).slice(0, PER_CARD);
  const shown = card.length ? card : don ? [don] : all.slice(0, 1);
  return { tarjeta: shown.map(({ text, now }) => ({ text, now })), donRayo: don && plain(`${don.text} ${don.now ?? ""}`) };
}

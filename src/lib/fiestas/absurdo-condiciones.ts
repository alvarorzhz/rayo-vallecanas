/**
 * Departamento de Estadística Absurda: en qué circunstancias se mira cómo le va al Rayo («los sábados», «con luna
 * llena», «cuando Pitu contesta el primero»…). Cada una es de una familia, para no contar dos seguidas del mismo palo.
 * 5.36.0 · Separadas de absurdo.ts y muchas más: zodiaco, campo, vestuario, dorsales, convocatoria, tarjetas… Puro.
 */
import { easter, lunesDeAguas } from "./fiestas.ts";
import { bare, letters, pl } from "./absurdo-texto.ts";

export type HistGoal = { scorer: string | null; assist: string | null; own: boolean };
export type HistApp = { id: string; number: number | null; keeper: boolean; yellows: number; red: boolean };
export type HistMatch = {
  id: string;
  date: string; // AAAA-MM-DD
  kickoff: string | null; // "18:30:00"
  rival: string;
  gf: number;
  ga: number;
  home: boolean;
  venue: string | null;
  locker: string | null;
  /** Primer jugador que contestó «Voy». */
  firstYes: string | null;
  /** Cuántos contestaron que sí y que no (null: no hubo convocatoria en la app). */
  yes: number | null;
  no: number | null;
  /** Nuestros goles, en orden. */
  goals: HistGoal[];
  /** Quién jugó (vacío: sin acta). */
  apps: HistApp[];
  mvp: string | null;
};

export type Upcoming = {
  id: string; date: string; kickoff: string | null; rival: string; home: boolean; venue: string | null; locker: string | null;
  firstYes: string | null;
  /** Los que han dicho que van. */
  going: string[];
};

const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
const dayOfMonth = (date: string) => Number(date.slice(8, 10));
const month = (date: string) => Number(date.slice(5, 7));
// Los meses con erre, como el marisco
const MONTHS_R = new Set([1, 2, 3, 4, 9, 10, 11, 12]);
const PRIMES = new Set([2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31]);
const VOWEL = /^[AEIOU]$/;
const cleanRival = (r: string) => r.replace(/^(C\.?D\.?|C\.?F\.?|U\.?D\.?|A\.?D\.?|S\.?D\.?|Club|Atlético|Real|Deportivo)\s+/i, "").trim();
const starts = (r: string) => bare(cleanRival(r)).charAt(0);
const ends = (r: string) => bare(r).slice(-1);
const nLetters = (r: string) => letters(r).length;
const halfPast = (k: string | null) => (k ? Number(k.slice(3, 5)) >= 15 && Number(k.slice(3, 5)) < 45 : null);
const hour = (k: string | null) => (k ? Number(k.slice(0, 2)) : null);
const between = (k: string | null, from: number, to: number) => { const h = hour(k); return h == null ? null : h >= from && h < to; };
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

// 4.34.0 · Calendario: la luna, el horario de verano, los festivos de Salamanca y el final de mes
const SYNODIC = 29.530588853;
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
/** Días desde la última luna nueva (0-29,5) a mediodía de ese día. */
const moonAge = (date: string) => ((((Date.parse(`${date}T12:00:00Z`) - NEW_MOON) / 86400000) % SYNODIC) + SYNODIC) % SYNODIC;
export const fullMoon = (date: string) => Math.abs(moonAge(date) - SYNODIC / 2) <= 1.5;
export const newMoon = (date: string) => { const a = moonAge(date); return a <= 1.5 || a >= SYNODIC - 1.5; };
export const waxing = (date: string) => moonAge(date) < SYNODIC / 2;
const lastSunday = (y: number, m: number) => { const d = new Date(Date.UTC(y, m, 0)); return d.getUTCDate() - d.getUTCDay(); };
/** Horario de verano en España: del último domingo de marzo al último de octubre. */
export const summerTime = (date: string) => {
  const y = Number(date.slice(0, 4)), md = date.slice(5);
  const from = `03-${String(lastSunday(y, 3)).padStart(2, "0")}`, to = `10-${String(lastSunday(y, 10)).padStart(2, "0")}`;
  return md >= from && md < to;
};
const FIXED_HOLIDAYS = ["01-01", "01-06", "04-23", "05-01", "06-12", "08-15", "09-08", "10-12", "11-01", "12-06", "12-08", "12-25"];
const shift = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
/** Festivos en Salamanca (nacionales, Villalar, San Juan de Sahagún, la Vega, Semana Santa y Lunes de Aguas). */
function holidays(y: number): string[] {
  const e = easter(y);
  return [...FIXED_HOLIDAYS.map((x) => `${y}-${x}`), shift(e, -3), shift(e, -2), lunesDeAguas(y)];
}
/** ¿A tres días o menos de un festivo? */
export const nearHoliday = (date: string) => {
  const y = Number(date.slice(0, 4));
  return [...holidays(y - 1), ...holidays(y), ...holidays(y + 1)].some((h) => Math.abs(daysBetween(h, date)) <= 3);
};

const SIGNS: [string, string][] = [
  ["01-20", "Capricornio"], ["02-19", "Acuario"], ["03-21", "Piscis"], ["04-20", "Aries"], ["05-21", "Tauro"], ["06-21", "Géminis"],
  ["07-23", "Cáncer"], ["08-23", "Leo"], ["09-23", "Virgo"], ["10-23", "Libra"], ["11-22", "Escorpio"], ["12-22", "Sagitario"],
];
/** El signo del zodiaco de una fecha: «Libra». */
export const zodiac = (date: string) => SIGNS.find(([until]) => date.slice(5) < until)?.[1] ?? "Capricornio";

export type Family = "calendario" | "cielo" | "hora" | "rival" | "campo" | "convocatoria" | "acta" | "jugador" | "cuentas" | "formula";
export type Cond = {
  key: string;
  family: Family;
  /** Empieza en minúscula: «cuando…», «en los partidos…». */
  label: string;
  /** Se basa en una persona: nunca se le echa la culpa de nada malo. */
  person?: boolean;
  /** Va de quién marca o asiste: hablar entonces de cuántos goles se meten sería trampa. */
  scoring?: boolean;
  /** null: de ese partido no se sabe. */
  test: (m: HistMatch) => boolean | null;
  /** Qué se dice si también se cumple en el próximo partido (null: no se sabe o no se cumple). */
  now: (u: Upcoming) => string | null;
};

/** Lo que se puede saber igual de un partido jugado que del próximo: se escribe una sola vez. */
type Both = Pick<HistMatch, "date" | "kickoff" | "rival" | "home" | "venue" | "locker">;
/** «Y Pitu ha dicho que va 👀», «E Iván ha dicho que va 👀». */
const wink = (s: string) => `${/^h?i(?!a|e|o)/i.test(s.normalize("NFD")) ? "E" : "Y"} ${s} 👀`;
const both = (key: string, family: Family, label: string, test: (m: Both) => boolean | null, now: string | ((u: Upcoming) => string)): Cond =>
  ({ key, family, label, test, now: (u) => (test(u) ? wink(typeof now === "string" ? now : now(u)) : null) });

const report = (m: HistMatch) => m.apps.length > 0;
/** Solo con el acta puesta: de un partido sin acta no se sabe. */
const after = (key: string, family: Family, label: string, test: (m: HistMatch) => boolean | null, extra: Partial<Cond> = {}): Cond =>
  ({ key, family, label, test, now: () => null, ...extra });

/** Todas las circunstancias que se miran, con los partidos que hay (en orden, del más antiguo al último). */
export function conditions(hist: HistMatch[], names: Map<string, string>): Cond[] {
  const out: Cond[] = [];

  // ---- Calendario
  for (let d = 0; d < 7; d++) out.push(both(`dia-${d}`, "calendario", `los ${DAYS[d]}${d === 0 || d === 6 ? "s" : ""}`, (m) => weekday(m.date) === d, `el próximo es ${DAYS[d]}`));
  out.push(
    both("par", "calendario", "en los días pares del mes", (m) => dayOfMonth(m.date) % 2 === 0, (u) => `el próximo cae en día ${dayOfMonth(u.date)}`),
    both("impar", "calendario", "en los días impares del mes", (m) => dayOfMonth(m.date) % 2 === 1, (u) => `el próximo cae en día ${dayOfMonth(u.date)}`),
    both("primo", "calendario", "en los días del mes que son número primo", (m) => PRIMES.has(dayOfMonth(m.date)), (u) => `el ${dayOfMonth(u.date)} es primo`),
    both("erre", "calendario", "en los meses con erre, como el marisco", (m) => MONTHS_R.has(month(m.date)), "el próximo es en mes con erre"),
    both("sin-erre", "calendario", "en los meses sin erre", (m) => !MONTHS_R.has(month(m.date)), "el próximo es en mes sin erre"),
    both("primeros", "calendario", "en los diez primeros días del mes, con la nómina fresca", (m) => dayOfMonth(m.date) <= 10, (u) => `el próximo es día ${dayOfMonth(u.date)}`),
    both("mitad", "calendario", "a mediados de mes", (m) => dayOfMonth(m.date) > 10 && dayOfMonth(m.date) < 21, (u) => `el próximo es día ${dayOfMonth(u.date)}`),
    both("fin-mes", "calendario", "a final de mes, cuando la cartera tiembla", (m) => dayOfMonth(m.date) >= 25, "el próximo cae a final de mes"),
    both("suma-par", "calendario", "cuando el día y el mes suman par", (m) => (dayOfMonth(m.date) + month(m.date)) % 2 === 0, (u) => `${dayOfMonth(u.date)} más ${month(u.date)} son ${dayOfMonth(u.date) + month(u.date)}`),
    both("verano", "calendario", "con el horario de verano", (m) => summerTime(m.date), "el próximo es con horario de verano"),
    both("invierno", "calendario", "con el horario de invierno", (m) => !summerTime(m.date), "el próximo es con horario de invierno"),
    both("festivo", "calendario", "a tres días o menos de un festivo", (m) => nearHoliday(m.date), "el próximo cae cerca de un festivo"),
    both("sin-festivo", "calendario", "cuando no hay ningún festivo a la vista", (m) => !nearHoliday(m.date), "por aquí no hay ningún festivo cerca"),
  );

  // ---- El cielo: la luna y el zodiaco
  out.push(
    both("luna-llena", "cielo", "con luna llena (o casi)", (m) => fullMoon(m.date), "el próximo es con luna llena 🌕"),
    both("luna-nueva", "cielo", "con luna nueva", (m) => newMoon(m.date), "el próximo es con luna nueva 🌑"),
    both("creciente", "cielo", "con la luna creciendo", (m) => waxing(m.date), "el próximo es con la luna creciendo 🌒"),
    both("menguante", "cielo", "con la luna menguando", (m) => !waxing(m.date), "el próximo es con la luna menguando 🌘"),
  );
  for (const s of new Set(hist.map((m) => zodiac(m.date)))) out.push(both(`signo-${s}`, "cielo", `con el Sol en ${s}`, (m) => zodiac(m.date) === s, `seguimos en ${s}`));

  // ---- La hora
  out.push(
    both("media", "hora", "cuando el partido empieza a y media", (m) => halfPast(m.kickoff), "el próximo empieza a y media"),
    both("punto", "hora", "cuando el partido empieza en punto", (m) => (halfPast(m.kickoff) == null ? null : !halfPast(m.kickoff)), "el próximo empieza en punto"),
    both("desayuno", "hora", "con el café todavía en la mano (antes de las 11)", (m) => between(m.kickoff, 0, 11), "el próximo es de los de madrugar"),
    both("vermut", "hora", "a la hora del vermut", (m) => between(m.kickoff, 11, 14), "el próximo es a la hora del vermut"),
    both("siesta", "hora", "a la hora de la siesta", (m) => between(m.kickoff, 14, 17), "el próximo es a la hora de la siesta"),
    both("merienda", "hora", "a la hora de la merienda", (m) => between(m.kickoff, 17, 20), "el próximo es a la hora de la merienda"),
    both("cena", "hora", "a la hora de cenar", (m) => between(m.kickoff, 20, 24), "el próximo es a la hora de cenar"),
  );

  // ---- El rival, o más bien su nombre
  out.push(
    both("vocal", "rival", "contra equipos que empiezan por vocal", (m) => VOWEL.test(starts(m.rival)), (u) => `${u.rival} empieza por vocal`),
    both("consonante", "rival", "contra equipos que empiezan por consonante", (m) => !VOWEL.test(starts(m.rival)), (u) => `${u.rival} empieza por consonante`),
    both("acaba-vocal", "rival", "contra equipos que acaban en vocal", (m) => VOWEL.test(ends(m.rival)), (u) => `${u.rival} acaba en vocal`),
    both("largo", "rival", "contra rivales con nombre de más de 12 letras", (m) => nLetters(m.rival) > 12, (u) => `${u.rival} tiene ${nLetters(u.rival)} letras`),
    both("corto", "rival", "contra rivales con nombre de menos de 10 letras", (m) => nLetters(m.rival) < 10, (u) => `${u.rival} tiene ${nLetters(u.rival)} letras`),
    both("letras-pares", "rival", "contra rivales con un número par de letras", (m) => nLetters(m.rival) % 2 === 0, (u) => `${u.rival} tiene ${nLetters(u.rival)}`),
    both("letras-impares", "rival", "contra rivales con un número impar de letras", (m) => nLetters(m.rival) % 2 === 1, (u) => `${u.rival} tiene ${nLetters(u.rival)}`),
    both("con-o", "rival", "contra equipos con más de una «o»", (m) => [...bare(m.rival)].filter((c) => c === "O").length > 1, (u) => `${u.rival} va sobrado de oes`),
    both("sin-e", "rival", "contra equipos sin ninguna «e» en el nombre", (m) => !bare(m.rival).includes("E"), (u) => `en ${u.rival} no hay ni una`),
    both("diccionario", "rival", "contra equipos que van antes que el Rayo en el diccionario", (m) => bare(cleanRival(m.rival)) < "RAYO", (u) => `${u.rival} va antes`),
    both("una-palabra", "rival", "contra rivales de una sola palabra", (m) => !/\s/.test(m.rival.trim()), (u) => `${u.rival} no necesita más`),
    both("varias-palabras", "rival", "contra rivales de tres palabras o más", (m) => m.rival.trim().split(/\s+/).length >= 3, (u) => `${u.rival} cumple`),
  );
  const firstTime = new Set<string>();
  const seen = new Set<string>();
  for (const m of hist) if (!seen.has(m.rival)) { seen.add(m.rival); firstTime.add(m.id); }
  out.push(
    { key: "estreno", family: "rival", label: "la primera vez que nos cruzamos con un rival", test: (m) => firstTime.has(m.id), now: (u) => (seen.has(u.rival) ? null : `Y con ${u.rival} nos estrenamos 👀`) },
    { key: "repetido", family: "rival", label: "contra viejos conocidos", test: (m) => !firstTime.has(m.id), now: (u) => (seen.has(u.rival) ? `Y a ${u.rival} ya le conocemos 👀` : null) },
  );

  // ---- El campo, el vestuario y el descanso entre partidos
  out.push(
    both("local", "campo", "cuando figuramos como locales", (m) => m.home, "en el próximo somos locales"),
    both("visitante", "campo", "cuando figuramos como visitantes", (m) => !m.home, "en el próximo somos visitantes"),
  );
  const same = (a: string | null, b: string) => (a?.trim() ? a.trim().toLowerCase() === b.toLowerCase() : null);
  for (const v of distinct(hist.map((m) => m.venue))) out.push(both(`campo-${v}`, "campo", `en ${v}`, (m) => same(m.venue, v), `el próximo es en ${v}`));
  for (const v of distinct(hist.map((m) => m.locker))) {
    const name = /^vestuario/i.test(v) ? v.replace(/^vestuario/i, "vestuario") : `vestuario ${v}`;
    out.push(both(`vestuario-${v}`, "campo", `cuando nos cambiamos en el ${name}`, (m) => same(m.locker, v), "hoy nos ha vuelto a tocar"));
  }
  const rest = new Map(hist.map((m, i) => [m.id, i ? daysBetween(hist[i - 1].date, m.date) : null]));
  const last = hist.at(-1);
  const restIs = (key: string, label: string, ok: (d: number) => boolean): Cond => ({
    key, family: "campo", label,
    test: (m) => { const d = rest.get(m.id); return d == null ? null : ok(d); },
    now: (u) => { const d = last ? daysBetween(last.date, u.date) : 0; return d > 0 && ok(d) ? `Y esta vez llevamos ${pl(d, "día", "días")} parados 👀` : null; },
  });
  out.push(
    restIs("descansados", "después de más de una semana de sofá", (d) => d > 7),
    restIs("seguidos", "cuando jugamos dos semanas seguidas", (d) => d <= 7),
  );

  // ---- La convocatoria
  out.push(
    after("voy-par", "convocatoria", "cuando el número de «Voy» es par", (m) => (m.yes ? m.yes % 2 === 0 : null)),
    after("voy-impar", "convocatoria", "cuando el número de «Voy» es impar", (m) => (m.yes ? m.yes % 2 === 1 : null)),
    after("muchos", "convocatoria", "cuando dicen «Voy» doce o más", (m) => (m.yes ? m.yes >= 12 : null)),
    after("pocos", "convocatoria", "cuando dicen «Voy» diez o menos", (m) => (m.yes ? m.yes <= 10 : null)),
    after("bajas", "convocatoria", "cuando tres o más contestan «No voy»", (m) => (m.yes && m.no != null ? m.no >= 3 : null)),
  );

  // ---- Lo que dice el acta
  const num = new Map<string, Map<string, number | null>>(hist.map((m) => [m.id, new Map(m.apps.map((a) => [a.id, a.number]))]));
  const firstNum = (m: HistMatch) => (m.goals[0]?.scorer ? num.get(m.id)?.get(m.goals[0].scorer) ?? null : null);
  const cards = (m: HistMatch) => m.apps.reduce((s, a) => s + a.yellows + (a.red ? 1 : 0), 0);
  const scorers = (m: HistMatch) => new Set(m.goals.map((g) => g.scorer).filter(Boolean));
  out.push(
    after("primer-par", "acta", "cuando el primer gol lo mete un dorsal par", (m) => { const n = firstNum(m); return n == null ? null : n % 2 === 0; }, { scoring: true }),
    after("primer-impar", "acta", "cuando el primer gol lo mete un dorsal impar", (m) => { const n = firstNum(m); return n == null ? null : n % 2 === 1; }, { scoring: true }),
    after("primer-alto", "acta", "cuando abre el marcador un dorsal de dos cifras", (m) => { const n = firstNum(m); return n == null ? null : n >= 10; }, { scoring: true }),
    after("sin-tarjetas", "acta", "cuando nos portamos bien (sin tarjetas)", (m) => (report(m) ? cards(m) === 0 : null)),
    after("con-tarjetas", "acta", "cuando vemos alguna tarjeta", (m) => (report(m) ? cards(m) > 0 : null)),
    after("solitario", "acta", "cuando todos los goles son del mismo", (m) => (m.goals.length > 1 && m.goals.every((g) => g.scorer) ? scorers(m).size === 1 : null), { scoring: true }),
    after("regalo", "acta", "cuando el rival nos regala un gol en propia puerta", (m) => (m.goals.length ? m.goals.some((g) => g.own) : null), { scoring: true }),
    after("mvp-sin-gol", "acta", "cuando el MVP no ha marcado", (m) => (m.mvp && m.goals.length ? !scorers(m).has(m.mvp) : null), { scoring: true }),
    after("dos-porteros", "acta", "cuando se pone de portero más de uno", (m) => (m.apps.some((a) => a.keeper) ? m.apps.filter((a) => a.keeper).length > 1 : null)),
    after("acta-par", "acta", "cuando jugamos un número par de futbolistas", (m) => (report(m) ? m.apps.length % 2 === 0 : null)),
    after("acta-impar", "acta", "cuando jugamos un número impar de futbolistas", (m) => (report(m) ? m.apps.length % 2 === 1 : null)),
  );
  const initials = new Map<string, Set<string>>();
  for (const m of hist) for (const id of scorers(m)) {
    const c = bare(names.get(id!) ?? "").charAt(0);
    if (c) initials.set(c, (initials.get(c) ?? new Set()).add(id!));
  }
  // De una letra que solo tiene un goleador ya se habla con su nombre
  for (const [c, ids] of initials) if (ids.size > 1) {
    out.push(after(`letra-${c}`, "acta", `cuando marca alguien que empieza por ${c}`, (m) => (m.goals.length ? [...scorers(m)].some((id) => ids.has(id!)) : null), { scoring: true, person: true }));
  }

  // ---- Los jugadores, con nombre
  const people = new Set<string>();
  for (const m of hist) {
    if (m.firstYes) people.add(m.firstYes);
    if (m.mvp) people.add(m.mvp);
    for (const g of m.goals) for (const id of [g.scorer, g.assist]) if (id) people.add(id);
    for (const a of m.apps) people.add(a.id);
  }
  for (const id of people) {
    const n = names.get(id);
    if (!n) continue;
    const who = (key: string, label: string, test: Cond["test"], now: Cond["now"] = () => null, scoring = false) => out.push({ key: `${key}-${id}`, family: "jugador", label, person: true, scoring, test, now });
    who("voy", `cuando ${n} contesta «Voy» el primero`, (m) => (m.firstYes ? m.firstYes === id : null), (u) => (u.firstYes === id ? `Y esta vez ${n} ya ha contestado el primero 👀` : null));
    who("abre", `cuando ${n} abre el marcador`, (m) => (m.goals.length ? m.goals[0].scorer === id : null), undefined, true);
    who("cierra", `cuando ${n} mete el último gol`, (m) => (m.goals.length > 1 ? m.goals.at(-1)!.scorer === id : null), undefined, true);
    who("marca", `cuando ${n} marca`, (m) => (m.goals.length ? m.goals.some((g) => g.scorer === id) : null), undefined, true);
    who("asis", `cuando ${n} da una asistencia`, (m) => (m.goals.length ? m.goals.some((g) => g.assist === id) : null), undefined, true);
    who("mvp", `cuando ${n} es el MVP`, (m) => (m.mvp ? m.mvp === id : null), undefined, true);
    who("juega", `con ${n} en el campo`, (m) => (report(m) ? m.apps.some((a) => a.id === id) : null), (u) => (u.going.includes(id) ? wink(`${n} ha dicho que va`) : null));
  }
  return out;
}

/** Textos distintos (sin mirar mayúsculas), sin los vacíos. */
function distinct(list: (string | null)[]): string[] {
  const by = new Map<string, string>();
  for (const x of list) { const t = x?.trim(); if (t && !by.has(t.toLowerCase())) by.set(t.toLowerCase(), t); }
  return [...by.values()];
}

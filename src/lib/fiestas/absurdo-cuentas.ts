/**
 * 5.36.0 · Departamento de Estadística Absurda, sección Cuentas: datos que no dependen de ganar o perder, sino de
 * sumar cosas que nadie había pedido sumar (balones en fila, dorsales, letras del rival…) y la fórmula del resultado.
 * Los números salen de los partidos de verdad; lo que se hace con ellos es cosa del departamento. Puro.
 */
import type { Family, HistMatch, Upcoming } from "./absurdo-condiciones.ts";
import { bare, dec, letters, mil, pl } from "./absurdo-texto.ts";

export type Cuenta = { key: string; family: Family; text: string; now: string };

/** Un balón de fútbol mide unos 22 cm de lado a lado. */
const BALL_M = 0.22;
/** Minutos que se le echan a cada partido de fútbol 7. */
const MINUTES = 50;
/** Lo que corre cada uno por partido, siendo generosos. */
const KM = 4;
const TALL: [number, string][] = [[1.7, "un portero de los bajitos"], [2.44, "una portería de las grandes de pie"], [4.4, "una jirafa"], [10, "un tercer piso"], [15, "un cachalote"], [26, "el puente de mando de un barco"], [92, "la torre de la Catedral Nueva (unos 92 metros)"]];
const TRIPS: [number, string][] = [[20, "Alba de Tormes"], [65, "Zamora"], [100, "Ávila"], [120, "Valladolid"], [210, "Madrid"], [480, "Lisboa"], [800, "Barcelona"], [1200, "París"], [1900, "Roma"]];
const day = 86400000;
const t = (d: string) => Date.parse(`${d}T12:00:00Z`);

function top<K>(list: K[]): { value: K; n: number; tie: boolean } | null {
  const c = new Map<K, number>();
  for (const x of list) c.set(x, (c.get(x) ?? 0) + 1);
  const s = [...c].sort((a, b) => b[1] - a[1]);
  return s.length ? { value: s[0][0], n: s[0][1], tie: s[1]?.[1] === s[0][1] } : null;
}

/** `hist`: todos los partidos, del más antiguo al último. `season`: los de esta temporada. */
export function cuentas(hist: HistMatch[], season: HistMatch[], up: Upcoming, names: Map<string, string>): Cuenta[] {
  const out: Cuenta[] = [];
  const add = (key: string, text: string, now: string, family: Family = "cuentas") => out.push({ key, family, text, now });
  const gf = season.reduce((s, m) => s + m.gf, 0);
  const ga = season.reduce((s, m) => s + m.ga, 0);

  if (gf >= 5) {
    const meters = gf * BALL_M;
    const beat = TALL.filter(([h]) => meters >= h).at(-1);
    const next = TALL.find(([h]) => meters < h);
    if (beat) add("balones", `Los ${gf} goles de esta temporada, con sus balones uno encima de otro, hacen una torre de ${dec(meters)} metros: más alta que ${beat[1]}.`,
      next ? `Para llegar a ${next[1]} faltan ${pl(Math.ceil(next[0] / BALL_M) - gf, "gol", "goles")}. Ánimo.` : "Pedimos disculpas al tráfico aéreo.");
    const every = Math.round((season.length * MINUTES) / gf);
    add("cada-minutos", `Esta temporada marcamos un gol cada ${every} minutos.`,
      every <= 10 ? "Menos de lo que tardan en hacerse unos macarrones." : every <= 20 ? "Lo que tarda en hacerse una tortilla de patata, con cebolla." : "Lo que dura una siesta corta. No es casualidad.");
  }
  if (ga >= 5) {
    const every = Math.round((season.length * MINUTES) / ga);
    if (gf > ga) add("cada-minutos-contra", `Para meternos un gol hacen falta, de media, ${every} minutos.`, "Se recomienda al rival traer algo de lectura.");
  }

  // Kilómetros: los que jugaron, a 4 km por cabeza
  const runs = season.reduce((s, m) => s + m.apps.length, 0);
  const km = runs * KM;
  const trip = TRIPS.filter(([d]) => km >= d).at(-1);
  if (trip) {
    const next = TRIPS.find(([d]) => km < d);
    add("kilometros", `A ${KM} kilómetros por cabeza y partido, entre todos llevamos corridos unos ${mil(km)} esta temporada. Eso es ir de Salamanca a ${trip[1]}${km >= trip[0] * 2 ? " y volver" : ""}.`,
      next ? `${next[1]} está a ${pl(Math.ceil((next[0] - km) / (KM * 10)), "partido", "partidos")}, más o menos.` : "Y sin salir de La Aldehuela.");
  }

  // El número redondo que viene
  const total = hist.reduce((s, m) => s + m.gf, 0);
  const round = Math.ceil((total + 1) / 25) * 25;
  if (total >= 10 && round - total <= 5) add("redondo", `Al Rayo ${round - total === 1 ? "le falta 1 gol" : `le faltan ${round - total} goles`} para llegar a los ${round} apuntados en la app.`, "Quien lo meta tendrá la gloria eterna. Y nada más.");

  // El marcador más repetido
  const score = top(hist.map((m) => `${m.gf}-${m.ga}`));
  if (score && score.n >= 2 && !score.tie) {
    const [a, b] = score.value.split("-").map(Number);
    add("repetido", `El resultado que más veces se ha dado es el ${score.value} (${a > b ? "a favor" : a < b ? "en contra" : "reparto"}): ${score.n} veces en ${hist.length} partidos.`, "Para la porra, ahí queda. Luego no digáis que no avisamos.");
  }

  // Lo que hace que no pasa
  const since = (key: string, what: string, ok: (m: HistMatch) => boolean, now: string) => {
    const i = hist.findLastIndex(ok);
    const n = hist.length - 1 - i;
    if (i >= 0 && n >= 4) add(key, `Hace ${n} partidos que ${what}.`, now);
  };
  since("sin-empate", "no empatamos", (m) => m.gf === m.ga, "Según la estadística, ya toca. Según la estadística, el anterior también tocaba.");
  since("sin-cero", "el Rayo marca siempre", (m) => m.gf === 0, "Los porteros rivales ya lo saben y duermen mal.");

  // Desde el último partido
  const last = hist.at(-1);
  const gap = last ? Math.round((t(up.date) - t(last.date)) / day) : 0;
  if (gap >= 5) add("espera", `Entre el último partido y este pasan ${gap} días. Son ${mil(gap * 24)} horas, y ${mil((gap * 1440) / MINUTES)} partidos seguidos sin parar ni a beber agua.`, "El departamento considera que hemos descansado de sobra.");

  // Las letras del rival, según cómo acabó
  const avg = (l: HistMatch[]) => l.reduce((s, m) => s + letters(m.rival).length, 0) / l.length;
  const won = hist.filter((m) => m.gf > m.ga), lost = hist.filter((m) => m.gf < m.ga);
  if (won.length >= 3 && lost.length >= 2 && Math.abs(avg(won) - avg(lost)) >= 1) {
    const longer = avg(won) > avg(lost);
    const n = letters(up.rival).length;
    const near = Math.abs(n - avg(won)) < Math.abs(n - avg(lost));
    add("letras", `Los equipos a los que ganamos tienen de media ${dec(avg(won))} letras. Los que nos ganan, ${dec(avg(lost))}. Está claro: se nos dan mejor los nombres ${longer ? "largos" : "cortos"}.`,
      near ? `${up.rival} tiene ${n}. Buena señal.` : `${up.rival} tiene ${n}. Habrá que esforzarse.`);
  }

  // Dorsales y nombres de los goleadores
  const nums: number[] = [];
  const byLetter: string[] = [];
  const pairs: string[] = [];
  for (const m of season) {
    const num = new Map(m.apps.map((a) => [a.id, a.number]));
    for (const g of m.goals) {
      const n = g.scorer ? num.get(g.scorer) : null;
      if (n != null) nums.push(n);
      const c = g.scorer ? bare(names.get(g.scorer) ?? "").charAt(0) : "";
      if (c) byLetter.push(c);
      if (g.scorer && g.assist && names.has(g.scorer) && names.has(g.assist)) pairs.push([g.scorer, g.assist].sort().join("|"));
    }
  }
  if (nums.length >= 5) {
    const even = nums.filter((n) => n % 2 === 0).length, odd = nums.length - even;
    if (even !== odd) add("pares", `Esta temporada los dorsales ${even > odd ? "pares" : "impares"} han metido ${pl(Math.max(even, odd), "gol", "goles")} y los ${even > odd ? "impares" : "pares"}, ${Math.min(even, odd)}.`, `Se estudia sumarle uno al dorsal de los ${even > odd ? "impares" : "pares"}.`);
    const sum = nums.reduce((a, b) => a + b, 0);
    add("suma-dorsales", `Si sumas el dorsal de quien ha metido cada gol de la temporada, salen ${mil(sum)}. De media, el gol lo mete el ${dec(sum / nums.length)}.`, Number.isInteger(Math.round((sum / nums.length) * 10) / 10) ? "Si llevas ese dorsal, el departamento quiere hablar contigo." : "No existe ningún dorsal así, pero que lo vigilen.");
  }
  const letter = top(byLetter);
  if (letter && byLetter.length >= 5 && !letter.tie && letter.n >= 3) {
    add("inicial", `${letter.n} de los ${byLetter.length} goles con dueño de esta temporada son de gente que empieza por ${letter.value}.`, `Al próximo fichaje, que lo bauticen con ${letter.value}.`);
  }
  const pair = top(pairs);
  if (pair && pair.n >= 2 && !pair.tie) {
    const [a, b] = pair.value.split("|").map((id) => names.get(id)!);
    add("sociedad", `Uno la pone y el otro la mete: ${a} y ${b} han fabricado juntos ${pair.n} goles esta temporada.`, "Hacienda pregunta si están dados de alta como sociedad.");
  }

  // El más rápido del oeste
  const calls = season.map((m) => m.firstYes).filter((x): x is string => !!x && names.has(x));
  const fast = top(calls);
  if (fast && fast.n >= 2 && !fast.tie) add("rapido", `${names.get(fast.value)} ha sido el primero en decir «Voy» en ${fast.n} de ${calls.length} convocatorias.`, "Hay quien asegura que duerme con el móvil en la mano.");

  // La fórmula de la casa: sale distinta en cada partido y siempre, qué casualidad, gana el Rayo
  const n = letters(up.rival).length, d = Number(up.date.slice(8, 10)), mo = Number(up.date.slice(5, 7));
  const vowels = [...bare(up.rival)].filter((c) => "AEIOU".includes(c)).length;
  const formula = (key: string, how: string, sum: number) => {
    const us = 2 + (sum % 4), them = Math.floor(sum / 4) % us;
    add(key, `${how}, sale ${sum}. Pasado por la fórmula del departamento, da ${us}-${them} para el Rayo.`, "Margen de error: todo.", "formula");
  };
  formula("formula-letras", `Si sumas las ${n} letras de ${up.rival} y el día ${d}`, n + d);
  formula("formula-vocales", `Si multiplicas las ${vowels} vocales de ${up.rival} por el mes ${mo}`, vowels * mo);
  if (up.going.length >= 5) formula("formula-voy", `Si sumas los que han dicho «Voy» (${up.going.length}) y las letras de ${up.rival} (${n})`, up.going.length + n);
  return out;
}

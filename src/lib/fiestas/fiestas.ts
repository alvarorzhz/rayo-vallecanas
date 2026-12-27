/**
 * Días señalados en los que la app se viste (hora de Madrid). Sorpresa: no sale en Novedades.
 * Adornos en el escudo y, algunos días, un saludo al entrar (una vez por dispositivo).
 *
 * 3.13.0 · Navidad, Nochevieja y Año Nuevo.
 * 4.34.0 · Reyes, El Gordo, Inocentes, San Valentín, Halloween, los cambios de estación y las fechas
 * de Salamanca: Lunes de Aguas, Nochevieja Universitaria y Ferias. Puro, con pruebas.
 * 5.44.0 · Carnaval: antifaz en el escudo, sin saludo; los cromos se disfrazan (carnaval.ts).
 */
import { madridDay } from "../comun/dates.ts";
export type Fiesta =
  | "navidad" | "nochevieja" | "anonuevo" | "reyes" | "gordo" | "inocentes" | "sanvalentin" | "halloween"
  | "primavera" | "verano" | "otono" | "invierno" | "aguas" | "nocheuni" | "ferias" | "carnaval";
/** Carnaval no saluda al entrar: solo viste el escudo y los cromos. */
export type ConSaludo = Exclude<Fiesta, "carnaval">;
export type Adorno =
  | "gorro" | "purpurina" | "corona" | "monigote" | "corazon" | "calabaza" | "hornazo" | "farolillos" | "cotillon"
  | "flores" | "gafas" | "hojas" | "bufanda" | "antifaz";
/** Un saludo y la clave con la que se recuerda que ya salió (por día o una vez por fiesta). */
export type Saludo = { f: ConSaludo; key: string };
export type DiaFiesta = { adornos: Adorno[]; saludos: Saludo[]; year: number };

export const FIESTAS: Fiesta[] = ["navidad", "nochevieja", "anonuevo", "reyes", "gordo", "inocentes", "sanvalentin", "halloween", "primavera", "verano", "otono", "invierno", "aguas", "nocheuni", "ferias", "carnaval"];
/** Saludos que se montan con los datos del club (los pide el navegador al servidor). */
export const CON_DATOS: Fiesta[] = ["reyes", "gordo", "sanvalentin", "halloween", "primavera", "verano", "otono", "invierno"];

/** Mes (1-12), día y año en Madrid. */
export function madridParts(d: Date) {
  const [year, month, day] = madridDay(d).split("-").map(Number);
  return { year, month, day };
}

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Domingo de Pascua (calendario gregoriano, algoritmo anónimo). */
export function easter(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(y, month, day);
}

/** Lunes de Aguas: el lunes siguiente al de Pascua, a merendar el hornazo junto al Tormes. */
export const lunesDeAguas = (y: number) => addDays(easter(y), 8);

/** Martes de Carnaval: 47 días antes de Pascua. */
export const martesDeCarnaval = (y: number) => addDays(easter(y), -47);

/**
 * Nochevieja Universitaria de Salamanca: el jueves entre el 11 y el 17 de diciembre, una semana antes de las
 * vacaciones de Navidad (2022-12-15, 2023-12-14, 2024-12-12, 2025-12-11, 2026-12-17, 2027-12-16, 2028-12-14).
 * 4.60.1 · Antes era «el segundo jueves» y en 2026 caía el 10, una semana antes.
 */
export function nocheUniversitaria(y: number): string {
  const dow11 = new Date(Date.UTC(y, 11, 11)).getUTCDay();
  return iso(y, 12, 11 + ((4 - dow11 + 7) % 7));
}

type Estacion = "primavera" | "verano" | "otono" | "invierno";
/** Día (en Madrid) en que empieza cada estación: equinoccios y solsticios medios de Meeus (error de minutos). */
export function estaciones(y: number): Record<Estacion, string> {
  const Y = (y - 2000) / 1000;
  const jde = {
    primavera: 2451623.80984 + 365242.37404 * Y + 0.05169 * Y ** 2 - 0.00411 * Y ** 3 - 0.00057 * Y ** 4,
    verano: 2451716.56767 + 365241.62603 * Y + 0.00325 * Y ** 2 + 0.00888 * Y ** 3 - 0.0003 * Y ** 4,
    otono: 2451810.21715 + 365242.01767 * Y - 0.11575 * Y ** 2 + 0.00337 * Y ** 3 + 0.00078 * Y ** 4,
    invierno: 2451900.05952 + 365242.74049 * Y - 0.06223 * Y ** 2 - 0.00823 * Y ** 3 + 0.00032 * Y ** 4,
  };
  const day = (j: number) => {
    const p = madridParts(new Date((j - 2440587.5) * 86400000));
    return iso(p.year, p.month, p.day);
  };
  return { primavera: day(jde.primavera), verano: day(jde.verano), otono: day(jde.otono), invierno: day(jde.invierno) };
}

const ESTACION_ADORNO: Record<Estacion, Adorno> = { primavera: "flores", verano: "gafas", otono: "hojas", invierno: "bufanda" };
/** Días que el escudo lleva el adorno de la estación nueva (el saludo sale una vez en esos días). */
const ESTACION_DIAS = 3;

export function fiestaDe(d: Date): DiaFiesta {
  const { year, month, day } = madridParts(d);
  const today = iso(year, month, day);
  const adornos: Adorno[] = [];
  const saludos: Saludo[] = [];
  const once = (f: ConSaludo, y = year) => saludos.push({ f, key: `${f}-${y}` });
  const daily = (f: ConSaludo) => saludos.push({ f, key: `${f}-${today}` });

  // Diciembre y enero
  const navidad = (month === 12 && day >= 15) || (month === 1 && day <= 4);
  if (month === 12 && day === 31) { adornos.push("purpurina"); daily("nochevieja"); }
  else if (month === 1 && day === 1) { adornos.push("purpurina"); daily("anonuevo"); }
  else if (month === 1 && (day === 5 || day === 6)) { adornos.push("corona"); if (day === 6) once("reyes"); }
  else if (navidad) adornos.push("gorro");
  if (month === 12 && (day === 24 || day === 25)) daily("navidad");
  if (month === 12 && day === 22) once("gordo");
  if (month === 12 && day === 28) { adornos.push("monigote"); once("inocentes"); }
  if (today === nocheUniversitaria(year)) { adornos.push("cotillon"); once("nocheuni"); }

  // Resto del año
  const martes = martesDeCarnaval(year);
  if (today >= addDays(martes, -4) && today <= martes) adornos.push("antifaz");
  if (month === 2 && day === 14) { adornos.push("corazon"); once("sanvalentin"); }
  if ((month === 10 && day === 31) || (month === 11 && day === 1)) { adornos.push("calabaza"); if (day === 31) once("halloween"); }
  if (today === lunesDeAguas(year)) { adornos.push("hornazo"); once("aguas"); }
  if (month === 9 && day >= 5 && day <= 15) { adornos.push("farolillos"); if (day >= 7) once("ferias"); }

  // Cambio de estación: tres días con el adorno; si ya hay otro (el gorro de Navidad), manda el otro
  const est = estaciones(year);
  for (const e of Object.keys(est) as Estacion[]) {
    if (today >= est[e] && today < addDays(est[e], ESTACION_DIAS)) {
      if (!adornos.length) adornos.push(ESTACION_ADORNO[e]);
      once(e);
    }
  }
  return { adornos, saludos, year };
}

/** 5.11.0 · El 31 de diciembre la app se viste de dorado todo el día y un rayo cruza Inicio la primera vez que se abre. */
export const diaDeOro = (d: DiaFiesta | null) => !!d?.saludos.some((x) => x.f === "nochevieja");

/** Para probarlo sin esperar: ?fiesta=<nombre> (off lo quita). */
export function fiestaForzada(nombre: string | null, now: Date): DiaFiesta | null {
  if (!nombre || !FIESTAS.includes(nombre as Fiesta)) return null;
  const f = nombre as Fiesta;
  const { year, month } = madridParts(now);
  // La temporada va de septiembre a agosto: la Navidad que viene es la de este año o la del pasado
  const dic = month >= 7 ? year : year - 1;
  const at: Record<Fiesta, string> = {
    navidad: iso(dic, 12, 24), nochevieja: iso(dic, 12, 31), anonuevo: iso(dic + 1, 1, 1), reyes: iso(dic + 1, 1, 6),
    gordo: iso(dic, 12, 22), inocentes: iso(dic, 12, 28), nocheuni: nocheUniversitaria(dic), sanvalentin: iso(dic + 1, 2, 14), carnaval: martesDeCarnaval(dic + 1),
    aguas: lunesDeAguas(dic + 1), halloween: iso(dic, 10, 31), ferias: iso(dic, 9, 8),
    primavera: estaciones(dic + 1).primavera, verano: estaciones(dic + 1).verano, otono: estaciones(dic).otono, invierno: estaciones(dic).invierno,
  };
  const d = fiestaDe(new Date(`${at[f]}T12:00:00Z`));
  // Solo el saludo pedido, y con clave de prueba para que salga cada vez
  return { ...d, saludos: f === "carnaval" ? [] : [{ f, key: `prueba-${f}` }] };
}

export type Texto = { emoji: string; title: string; text: string; lines?: string[] };

/** Los saludos que no necesitan datos (y lo que sale si los datos no llegan). */
export function saludoDe(f: ConSaludo, year: number): Texto {
  switch (f) {
    case "navidad": return { emoji: "🎄", title: "¡Feliz Navidad, familia rayista!", text: "Que Papá Noel traiga goles, puntos y ninguna lesión. ¡Aúpa Rayo! ⚡" };
    case "nochevieja": return { emoji: "🥂", title: "¡Feliz salida de año!", text: `Las doce uvas, una por cada gol que nos falta. Que el ${year + 1} venga cargado de victorias. ⚡` };
    case "anonuevo": return { emoji: "🎆", title: `¡Feliz ${year}!`, text: "Año nuevo, mismo escudo. A por todas, Rayo. ⚡" };
    case "reyes": return { emoji: "👑", title: "Los Reyes han pasado por el vestuario", text: "Han dejado regalos para todos y carbón para el palo y el larguero, que bastante daño nos han hecho." };
    case "gordo": return { emoji: "🎱", title: "Hoy cantan los niños de San Ildefonso", text: "Que toque, y si no toca, nos queda la salud y la Liga. ⚡" };
    case "inocentes": return { emoji: "📰", title: "ÚLTIMA HORA", text: "Don Rayo cierra el fichaje más caro de la historia del fútbol 7: tres millones de euros y un bocadillo de calamares." };
    case "sanvalentin": return { emoji: "💘", title: "Feliz San Valentín, rayistas", text: "El amor de verdad es el que se tiene a un escudo. Y a un buen pase al hueco." };
    case "halloween": return { emoji: "🎃", title: "Noche de difuntos en el Rayo", text: "Esta noche los goles fantasma salen de sus tumbas. Cuidado con los balones al palo, que se oyen solos." };
    case "aguas": return { emoji: "🥧", title: "¡Feliz Lunes de Aguas!", text: "Hoy no se entrena: hornazo, orilla del Tormes y siesta. Que vuelvan las aguas… y los goles. ⚡" };
    case "nocheuni": return { emoji: "🎉", title: "¡Feliz Nochevieja Universitaria!", text: "En Salamanca las campanadas llegan antes. Doce uvas, cotillón y, mañana, a correr el doble. 🍇" };
    case "ferias": return { emoji: "🏮", title: "¡Felices Ferias, rayistas!", text: "Feria, toros… y balón. Que la Virgen de la Vega nos traiga una temporada de las de contar. ⚡" };
    case "primavera": return { emoji: "🌸", title: "Ha llegado la primavera", text: "La sangre altera y el balón también. Parte meteorológico del Rayo: buen tiempo para remontar." };
    case "verano": return { emoji: "😎", title: "Ha llegado el verano", text: "Previsión: chanclas, piscina y ni un balón hasta septiembre." };
    case "otono": return { emoji: "🍂", title: "Ha llegado el otoño", text: "Caen las hojas y, si hay suerte, los goles. Parte meteorológico del Rayo: chubascos de goles." };
    case "invierno": return { emoji: "🧣", title: "Ha llegado el invierno", text: "Bufanda, guantes y a calentar el doble, que en Salamanca hiela. Parte meteorológico del Rayo: heladas en la defensa rival." };
  }
}

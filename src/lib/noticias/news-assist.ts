/**
 * 5.23.0 · La IA como ayudante de lo ya escrito: corregir faltas, proponer titulares, escribir la entradilla y acortar.
 * Aquí van las instrucciones y la lectura de lo que contesta (sin servidor, con pruebas en news-assist.test.ts).
 * A la IA nunca le llegan nombres y apellidos de la plantilla ni las direcciones de las fotos: se cambian por marcas
 * antes de mandar el texto y se devuelven a su sitio al volver.
 */
import { KIND_LABEL, NEWS_NAME, parseAiReply, parseBody, type NewsKind } from "./news.ts";

export type AssistTask = "corregir" | "titulares" | "entradilla" | "acortar" | "claves";
export type AssistInput = { task: AssistTask; kind: NewsKind; kicker: string; title: string; summary: string; body: string };
export type AssistResult = { kicker?: string; title?: string; summary?: string; body?: string; titles?: string[]; error?: string };

/** Más largo que esto, la respuesta podría llegar cortada. */
export const ASSIST_MAX = 12_000;
export const taskOf = (s: unknown): AssistTask | null => (["corregir", "titulares", "entradilla", "acortar", "claves"] as const).find((t) => t === s) ?? null;

// ------------------------------------------------------------------ Nombres y fotos fuera
const FOLD: Record<string, string> = { a: "aáàä", e: "eéèë", i: "iíìï", o: "oóòö", u: "uúùü", n: "nñ", c: "cç" };
const loose = (s: string) => [...s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()]
  .map((ch) => (FOLD[ch] ? `[${FOLD[ch]}]` : /\s/.test(ch) ? "\\s+" : ch.replace(/[^\p{L}\p{N}]/u, "\\$&"))).join("");

/** Cambia «Nombre Apellido» de la plantilla por NOMBRE1, NOMBRE2… `restore` los devuelve, bien escritos. */
export function maskNames(text: string, people: { first_name: string; last_name: string }[]): { text: string; masked: boolean; restore: (s: string) => string } {
  const full = new Set<string>();
  for (const p of people) {
    const first = p.first_name.trim().replace(/\s+/g, " ");
    const last = p.last_name.trim().replace(/\s+/g, " ");
    if (!first || !last) continue;
    for (const f of [first, first.split(" ")[0]]) for (const l of [last, last.split(" ")[0]]) if (l.length > 2) full.add(`${f} ${l}`);
  }
  const used: string[] = [];
  let out = text;
  for (const name of [...full].sort((a, b) => b.length - a.length)) {
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${loose(name)}(?![\\p{L}\\p{N}])`, "giu"), () => {
      let i = used.indexOf(name);
      if (i < 0) i = used.push(name) - 1;
      return `NOMBRE${i + 1}`;
    });
  }
  return { text: out, masked: used.length > 0, restore: (s) => s.replace(/NOMBRE(\d+)/gi, (all, n) => used[Number(n) - 1] ?? all) };
}
export const MASK_RULE = "Las palabras NOMBRE1, NOMBRE2… son nombres de personas: déjalas exactamente igual, no las quites ni las cambies.";

/** Cambia cada foto por una línea «[FOTO 1]». `restore` las devuelve; si la IA se ha comido alguna, va al final. */
export function maskPhotos(body: string): { text: string; restore: (s: string) => string } {
  const photos: string[] = [];
  const text = body.split("\n").map((l) => (parseBody(l)[0]?.t === "img" ? `[FOTO ${photos.push(l.trim())}]` : l)).join("\n");
  return {
    text,
    restore: (s) => {
      const seen = new Set<number>();
      const back = s.replace(/\[FOTO (\d+)\]/gi, (_, n) => {
        const i = Number(n) - 1;
        if (!photos[i] || seen.has(i)) return "";
        seen.add(i);
        return `\n\n${photos[i]}\n\n`;
      });
      const lost = photos.filter((_, i) => !seen.has(i));
      return [back, ...lost].join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
    },
  };
}

// ------------------------------------------------------------------ Instrucciones
const FORMAT = "Respeta las marcas del texto: las líneas que empiezan por «## » (subtítulo), «> » (cita, a veces con « — Nombre» detrás), «⚡ » (clave), «P: » (pregunta) y «R: » (respuesta), los **negritas** y las líneas «[FOTO 1]».";

export function buildAssistPrompt(i: AssistInput): string {
  const l: string[] = [`Eres el corrector y editor de «${NEWS_NAME}», el periódico de un equipo amateur de fútbol 7 de Salamanca. Español de España.`];
  const piece = ["", `LA PIEZA (${KIND_LABEL[i.kind].toLowerCase()}):`, `ANTETÍTULO: ${i.kicker}`, `TITULAR: ${i.title}`, `ENTRADILLA: ${i.summary}`, "CUERPO:", i.body];
  if (i.task === "corregir") {
    l.push(
      "Corrige las faltas de ortografía, las tildes, la puntuación y las erratas de la pieza de abajo. Nada más.",
      "- No cambies el estilo, las palabras ni el orden. No añadas ni quites frases. Respeta las expresiones de la calle y los apodos.",
      `- ${FORMAT}`, "- Si un apartado está vacío, déjalo vacío.", "",
      "DEVUELVE LA PIEZA ENTERA con el mismo formato (ANTETÍTULO, TITULAR, ENTRADILLA, CUERPO), sin nada antes ni después.",
    );
  } else if (i.task === "acortar") {
    l.push(
      "Acorta el cuerpo de la pieza de abajo a unos dos tercios de lo que ocupa.",
      "- Quita repeticiones y relleno. Conserva los datos, los nombres, los goles y el tono de quien la escribió. No inventes nada.",
      ...(i.kind === "entrevista" ? ["- Es una entrevista: conserva todas las preguntas y no cambies el sentido de ninguna respuesta."] : []),
      `- ${FORMAT}`, "",
      "DEVUELVE SOLO el cuerpo nuevo, empezando por «CUERPO:», sin nada antes ni después.",
    );
  } else if (i.task === "titulares") {
    l.push(
      "Propón tres titulares distintos para la pieza de abajo: uno informativo, uno con gancho y uno con un juego de palabras.",
      "- Como mucho 12 palabras cada uno. Sin emojis, sin comillas y sin punto final. No inventes nada que no esté en la pieza.", "",
      "DEVUELVE SOLO los tres titulares, uno por línea y empezando cada uno por «- ».",
    );
  } else if (i.task === "claves") {
    l.push(
      "Resume la pieza de abajo en tres claves para quien solo tiene 20 segundos.",
      "- Cada clave: un titular de 2 a 5 palabras, dos puntos y una frase de como mucho 15 palabras que lo explique.",
      "- Solo lo que cuenta la pieza: no inventes nada. Que cada clave cuente algo distinto. Sin emojis, salvo el ⚡ del principio.", "",
      "DEVUELVE SOLO las tres claves, una por línea, con este formato: «⚡ Titular: la frase».",
    );
  } else {
    l.push(
      "Escribe la entradilla de la pieza de abajo: una o dos frases (como mucho 45 palabras) que la resuman y den ganas de leerla.",
      "- No repitas el titular ni inventes nada que no esté en la pieza. Sin emojis.", "",
      "DEVUELVE SOLO la entradilla, sin nada antes ni después.",
    );
  }
  return [...l, ...piece].join("\n");
}

// ------------------------------------------------------------------ Lectura de la respuesta
const strip = (s: string) => s.replace(/^```\w*\n?|```\s*$/g, "").replace(/\*\*/g, "").trim().replace(/^[«"“]|[»"”]$/g, "").trim();

export function readAssist(i: AssistInput, raw: string): AssistResult {
  if (i.task === "titulares") {
    const titles = [...new Set(raw.split("\n").filter((x) => /^\s*(?:[-*•]|\d+[.)])\s+/.test(x)).map((x) => strip(x.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").replace(/\.\s*$/, "")).slice(0, 140)))].filter((x) => x.length >= 3).slice(0, 3);
    return titles.length ? { titles } : { error: "La IA no ha propuesto titulares. Prueba otra vez." };
  }
  if (i.task === "claves") {
    const keys = raw.split("\n").map((x) => strip(x.replace(/^\s*(?:⚡\uFE0F?|[-*•]|\d+[.)])\s*/, ""))).filter((x) => /^[^:]{3,60}:\s*\S/.test(x) && x.length <= 220).slice(0, 3);
    if (keys.length < 2) return { error: "La IA no ha sacado las claves. Prueba otra vez." };
    // Las que hubiera se cambian por las nuevas; el resto del texto no se toca
    const rest = i.body.split("\n").filter((x) => parseBody(x)[0]?.t !== "key").join("\n").trim();
    return { body: `${keys.map((k) => `⚡ ${k}`).join("\n\n")}\n\n${rest}` };
  }
  if (i.task === "entradilla") {
    const summary = strip(raw.replace(/^\s*(?:\*\*)?ENTRADILLA(?:\*\*)?\s*:\s*/i, "")).replace(/\s*\n+\s*/g, " ").slice(0, 500);
    return summary.length >= 10 ? { summary } : { error: "La IA no ha escrito la entradilla. Prueba otra vez." };
  }
  const r = parseAiReply(raw);
  const body = r?.body?.trim() ?? "";
  const ratio = i.body.trim() ? body.length / i.body.trim().length : 1;
  if (i.task === "acortar") {
    if (!body || ratio < 0.2) return { error: "La IA ha devuelto el texto a medias. No he cambiado nada: prueba otra vez." };
    return ratio > 0.97 ? { error: "La IA no ha encontrado qué quitar. No he cambiado nada." } : { body };
  }
  // Corregir no puede cambiar mucho el largo: si lo hace, es que ha reescrito o se ha quedado a medias
  if ((i.body.trim() && !body) || ratio < 0.85 || ratio > 1.2) return { error: "La IA ha cambiado más de la cuenta en vez de corregir. No he tocado nada: prueba otra vez." };
  // parseAiReply quita el punto final y las comillas del titular: si la única diferencia es esa, se queda el tuyo
  const keep = (mine: string, his?: string) => (mine.trim() && his && strip(mine).replace(/\.$/, "") !== strip(his).replace(/\.$/, "") ? his : mine);
  return { kicker: keep(i.kicker, r?.kicker), title: keep(i.title, r?.title), summary: keep(i.summary, r?.summary), body: body || i.body };
}

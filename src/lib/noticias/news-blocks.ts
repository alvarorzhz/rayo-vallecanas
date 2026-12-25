/**
 * 5.23.0 · El texto de la noticia, por trozos, para escribir en el folio (components/news/folio.tsx).
 * En la base de datos se sigue guardando igual que siempre («## ladillo», «> cita», «![pie](foto)»…); aquí se parte
 * en bloques al abrir el editor y se vuelve a juntar al guardar. Sin navegador, para poder probarlo.
 */
import { imageLine, parseBody, type Block } from "./news.ts";

export type TextType = Exclude<Block["t"], "img">;
export type EditorBlock = { id: string; t: TextType; text: string; /** Quién dice la cita (5.41.0). */ by?: string } | { id: string; t: "img"; url: string; text: string };

const PREFIX: Record<TextType, string> = { p: "", h: "## ", quote: "> ", q: "P: ", a: "R: ", key: "⚡ " };
/** Marca invisible: un párrafo que empieza por «R. García» se queda en párrafo y no se toma por una respuesta. */
const PLAIN = "\u200B";

let seq = 0;
export const blockId = () => `b${++seq}`;
export const textBlock = (t: TextType = "p", text = ""): EditorBlock => ({ id: blockId(), t, text });

/** Que siempre haya dónde escribir: al menos un párrafo, y uno detrás de la última foto. */
export function withTail(blocks: EditorBlock[]): EditorBlock[] {
  const last = blocks[blocks.length - 1];
  return !last || last.t === "img" ? [...blocks, textBlock()] : blocks;
}

export function toBlocks(body: string): EditorBlock[] {
  return withTail(parseBody(body).map((b) => (b.t === "img" ? { id: blockId(), ...b } : { id: blockId(), t: b.t, text: b.text.replaceAll(PLAIN, ""), ...(b.t === "quote" && b.by ? { by: b.by } : {}) })));
}

function lineOf(b: EditorBlock): string {
  if (b.t === "img") return imageLine(b.url, b.text);
  const text = b.text.replaceAll(PLAIN, "").replace(/\s*\n+\s*/g, " ").trim();
  if (!text) return "";
  // El nombre, sin rayas ni puntos y con mayúscula: si no, al volver a leerlo se tomaría por parte de la frase
  const by = b.t === "quote" ? (b.by ?? "").replace(/[—.!?»”"\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40).trim() : "";
  const line = PREFIX[b.t] + text + (by ? ` — ${by[0].toUpperCase()}${by.slice(1)}` : "");
  return b.t === "p" && parseBody(line)[0]?.t !== "p" ? PLAIN + line : line;
}

export const fromBlocks = (blocks: EditorBlock[]): string => blocks.map(lineOf).filter(Boolean).join("\n\n");

/** Al escribir «## », «> », «⚡ » (y «P: » o «R: » en una entrevista) al empezar, el párrafo cambia de tipo solo. */
export function autoFormat(text: string, interview: boolean): { t: TextType; text: string } | null {
  const m = text.match(interview ? /^(##|>|P:|R:)\s+([\s\S]*)$/ : /^(##|>|⚡\uFE0F?)\s+([\s\S]*)$/);
  if (!m) return null;
  return { t: ({ "##": "h", ">": "quote", "P:": "q", "R:": "a", "⚡": "key" } as const)[m[1].replace("\uFE0F", "") as "##"], text: m[2] };
}

/** Qué viene detrás al dar a Intro: en una entrevista se alternan pregunta y respuesta; tras una clave, otra. */
export const nextType = (t: TextType): TextType => (t === "q" ? "a" : t === "a" ? "q" : t === "key" ? "key" : "p");

/** Pegar varios párrafos: el texto de antes del cursor, lo pegado (un bloque por línea) y lo que había detrás. */
export function pasteLines(t: TextType, before: string, pasted: string, after: string): EditorBlock[] {
  const lines = pasted.replace(/\r\n?/g, "\n").split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const out: EditorBlock[] = lines.flatMap((l) => parseBody(l)).map((b) => (b.t === "img" ? { id: blockId(), ...b } : { ...textBlock(b.t, b.text), ...(b.t === "quote" && b.by ? { by: b.by } : {}) }));
  const first = out[0];
  if (before.trim() || t !== "p") {
    if (first?.t === "p") out[0] = textBlock(t, before + first.text);
    else out.unshift(textBlock(t, before));
  }
  if (after.trim()) {
    const last = out[out.length - 1];
    if (last && last.t !== "img") out[out.length - 1] = { ...last, text: last.text + after };
    else out.push(textBlock("p", after.trim()));
  }
  return withTail(out);
}

// ------------------------------------------------------------------ Repaso antes de publicar
export type Check = { level: "ok" | "warn" | "stop"; text: string };

/** `subject`: ya está elegido el partido, el jugador o el patrocinador (true si la pieza no lo necesita). */
export function publishChecks(i: { title: string; summary: string; body: string; cover: string; subject: boolean; subjectLabel: string | null; noCover: string }): Check[] {
  const out: Check[] = [];
  const title = i.title.trim();
  if (title.length < 3) out.push({ level: "stop", text: "Falta el titular" });
  if (!i.subject) out.push({ level: "stop", text: `Falta elegir ${i.subjectLabel}` });
  if (i.body.trim().length < 40) out.push({ level: "stop", text: i.body.trim() ? "El texto es demasiado corto" : "Falta el texto" });
  if (!out.length) out.push({ level: "ok", text: "Titular y texto, listos" });
  if (!i.summary.trim()) out.push({ level: "warn", text: "Sin entradilla: en la portada saldrá el principio del texto" });
  if (!i.cover && i.noCover) out.push({ level: "warn", text: i.noCover });
  const bare = parseBody(i.body).filter((b) => b.t === "img" && !b.text).length;
  if (bare) out.push({ level: "warn", text: bare === 1 ? "Una foto no tiene pie" : `${bare} fotos no tienen pie` });
  const loose = parseBody(i.body).filter((b) => b.t === "quote" && !b.by).length;
  if (loose) out.push({ level: "warn", text: loose === 1 ? "Una cita no dice de quién es" : `${loose} citas no dicen de quién son` });
  if (/\(respuesta del jugador\)/i.test(i.body)) out.push({ level: "warn", text: "Quedan respuestas del jugador por rellenar" });
  return out;
}

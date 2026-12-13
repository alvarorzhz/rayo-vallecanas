/**
 * 4.64.3 · Los guiones de Don Rayo se escribieron para Gemini 3.1 Flash TTS: «# PERFIL DE AUDIO / ## ESCENA /
 * ### NOTAS DE DIRECCIÓN / #### TRANSCRIPCIÓN» en un solo texto. Los modelos 3.8 leen al pie de la letra todo lo que
 * va en el texto, así que se parte en dos: lo que dice (transcript) y cómo lo dice (style, en `speech_metadata`).
 * Si las notas piden silencios entre líneas (el bombo de la rifa), las líneas se separan con la pausa larga de 3.8.
 */
export type SplitSpeech = { style: string; transcript: string };

const MARK = /^#{1,4}\s*TRANSCRIPCI[ÓO]N\s*$/i;

export function splitSpeechScript(script: string): SplitSpeech {
  const lines = script.split("\n").map((l) => l.trim());
  const at = lines.findIndex((l) => MARK.test(l));
  if (at < 0) return { style: "", transcript: script.replace(/\s+/g, " ").trim() };
  const head = lines.slice(0, at).filter((l) => l && !/^#{1,4}\s*NOTAS DE DIRECCI[ÓO]N/i.test(l));
  const said = lines.slice(at + 1).filter(Boolean);
  const style = head
    .map((l) => l.replace(/^#\s*PERFIL DE AUDIO:\s*/i, "").replace(/^##\s*ESCENA:\s*/i, "Escena: ").replace(/^#+\s*/, ""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  const pauses = head.some((l) => /^Pausas:/i.test(l));
  return { style, transcript: said.join(pauses ? " <long pause> " : " ") };
}

/** Busca el primer bloque de audio en la respuesta de Interactions (`steps[].content[]` u `outputs[]`). */
export function findAudio(node: unknown, depth = 0): { data: string; mime?: string } | null {
  if (!node || typeof node !== "object" || depth > 8) return null;
  const o = node as Record<string, unknown>;
  if (o.type === "audio" && typeof o.data === "string" && o.data) return { data: o.data, mime: typeof o.mime_type === "string" ? o.mime_type : undefined };
  for (const v of Object.values(o)) {
    const hit = Array.isArray(v) ? v.map((x) => findAudio(x, depth + 1)).find(Boolean) : findAudio(v, depth + 1);
    if (hit) return hit;
  }
  return null;
}

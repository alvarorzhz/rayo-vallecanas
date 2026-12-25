/**
 * 5.40.0 · «Juega con nosotros» (/club/juega) y su bandeja (Gestión → Mensajes de la web).
 * Es un formulario sin sesión: aquí se limpia y se comprueba lo escrito; los topes de envío los pone la base de datos
 * (send_web_message). Puro, para poder probarlo.
 */
import { phoneE164 } from "../comun/format.ts";

export type WebMessageKind = "probar" | "amistoso" | "patrocinar";
export type WebPosition = "portero" | "defensa" | "medio" | "delantero";

export const WEB_KINDS: { key: WebMessageKind; tab: string; title: string }[] = [
  { key: "probar", tab: "Probar", title: "Quiere probar" },
  { key: "amistoso", tab: "Amistoso", title: "Pide un amistoso" },
  { key: "patrocinar", tab: "Patrocinar", title: "Quiere patrocinar" },
];
export const WEB_POSITIONS: { key: WebPosition; label: string }[] = [
  { key: "portero", label: "Portero" }, { key: "defensa", label: "Defensa" }, { key: "medio", label: "Medio" }, { key: "delantero", label: "Delantero" },
];
export const webKind = (v: unknown): WebMessageKind => WEB_KINDS.find((k) => k.key === v)?.key ?? "probar";

export const WEB_LIMITS = { name: 60, contact: 120, org: 80, proposal: 160, message: 600 };

export type WebMessage = {
  kind: WebMessageKind; name: string; contact: string; position: WebPosition | null;
  org: string | null; proposal: string | null; message: string | null;
};
export type WebMessageRow = WebMessage & { id: string; created_at: string; answered_at: string | null; answered_by: string | null };

/** Una línea sin caracteres raros ni espacios de más. */
const line = (v: unknown, max: number) => String(v ?? "").normalize("NFC").replace(/[\p{C}\p{Z}]+/gu, " ").trim().slice(0, max).trim();
/** Lo mismo, pero respetando los saltos de línea. */
const text = (v: unknown, max: number) => String(v ?? "").normalize("NFC").replace(/\r\n?/g, "\n").replace(/[^\P{C}\n]+/gu, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max).trim();

/** Un email en minúsculas o un teléfono con prefijo y solo cifras; null si no es ninguna de las dos cosas. */
export function parseContact(raw: unknown): string | null {
  const v = line(raw, WEB_LIMITS.contact + 1);
  if (v.length > WEB_LIMITS.contact) return null;
  if (v.includes("@")) return /^[^\s@<>"',;:?&]+@[^\s@<>"',;:?&]+\.[a-z]{2,}$/i.test(v) ? v.toLowerCase() : null;
  if (!/^\+?[\d\s().-]+$/.test(v)) return null;
  const p = phoneE164(v);
  return p && p.length <= 15 ? p : null;
}
export const isEmail = (contact: string) => contact.includes("@");
/** «600 000 000» si es de España; si no, con su prefijo. */
export const contactLabel = (c: string) => isEmail(c) ? c : /^34\d{9}$/.test(c) ? c.slice(2).replace(/(\d{3})(?=\d)/g, "$1 ") : `+${c}`;

/** Lo que ha llegado del formulario, limpio, o qué le falta. */
export function parseWebMessage(get: (field: string) => unknown): { ok: WebMessage } | { error: string } {
  const kind = webKind(get("kind"));
  const name = line(get("name"), WEB_LIMITS.name);
  if ((name.match(/\p{L}/gu)?.length ?? 0) < 2) return { error: "Escribe tu nombre" };
  const org = line(get("org"), WEB_LIMITS.org) || null;
  const position = WEB_POSITIONS.find((p) => p.key === get("position"))?.key ?? null;
  if (kind === "probar" && !position) return { error: "Dinos de qué juegas" };
  if (kind !== "probar" && !org) return { error: kind === "amistoso" ? "Escribe el nombre de tu equipo" : "Escribe el nombre de tu negocio" };
  const contact = parseContact(get("contact"));
  if (!contact) return { error: "Revisa tu teléfono o tu email: no parece completo y sin él no podemos contestarte" };
  if (kind === "probar" && get("adult") !== "on") return { error: "Marca que tienes 18 años o más. Si no los tienes, que nos escriba tu madre, tu padre o tu tutor" };
  return { ok: {
    kind, name, contact,
    position: kind === "probar" ? position : null,
    org: kind === "probar" ? null : org,
    proposal: kind === "amistoso" ? line(get("proposal"), WEB_LIMITS.proposal) || null : null,
    message: text(get("message"), WEB_LIMITS.message) || null,
  } };
}

/** Lo escrito por alguien de fuera, para enseñarlo en un aviso: solo letras y cifras (ni enlaces ni emojis). */
const plain = (s: string | null, max: number) => (s ?? "").replace(/[^\p{L}\p{N}'’-]+/gu, " ").trim().slice(0, max).trim();

/** El aviso que reciben los gestores. `log` es lo que queda en el historial de avisos, sin el nombre de quien escribe: ese solo está en la bandeja. */
export function webMessagePush(m: WebMessage) {
  const who = plain(m.name, 40) || "Alguien";
  const org = plain(m.org, 40);
  const body = m.kind === "probar" ? `${who} quiere probar con el equipo. Juega de ${m.position}.`
    : m.kind === "amistoso" ? `${who} pide un amistoso${org ? ` contra ${org}` : ""}.`
    : `${who} quiere patrocinar al Rayo${org ? `: ${org}` : ""}.`;
  return { body, log: { title: "✉️ Mensaje desde la web", body: `${WEB_KINDS.find((k) => k.key === m.kind)!.title}.`, url: "/admin/mensajes", tag: "mensaje-web" } };
}

/** El texto con el que se abre el WhatsApp o el email para contestar. */
export function webReply(m: Pick<WebMessage, "kind" | "name">): string {
  const about = { probar: "quieres probar con nosotros", amistoso: "quieres jugar un amistoso", patrocinar: "quieres patrocinar al equipo" }[m.kind];
  return `¡Hola, ${m.name.split(" ")[0]}! Somos del Rayo Vallecañas. Hemos visto en la web que ${about}.`;
}

/** Cuándo se borra solo (lo hace la base de datos). */
export function webMessageExpiry(createdAt: string): Date {
  const d = new Date(createdAt);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + 3);
  // El 30 de noviembre más 3 meses es el 28 de febrero, como en Postgres, y no el 2 de marzo
  if (d.getUTCDate() !== day) d.setUTCDate(0);
  return d;
}

import { normalizeSearch } from "../comun/search.ts";

/**
 * 5.6.1 · «Avisar a un gestor» en Recuperar acceso: basta con decir quién eres, sin saber el email.
 * Es una pantalla sin sesión, así que lo que se escribe no es de fiar: el nombre se limpia antes de salir en un aviso,
 * hay topes por persona, por conexión y en total, y la respuesta no dice si esa persona tiene cuenta.
 */
export const HELP_DETAIL = "Pidió ayuda a un gestor (contraseña olvidada)";
/** Final del apunte de los que no llegaron a salir (por los topes o por un fallo): no cuentan como avisos. */
export const NOT_SENT = " · aviso no enviado";

export const PERSON_WINDOW_MS = 30 * 60_000;
export const HELP_WINDOW_MS = 60 * 60_000;
export const MAX_PER_IP = 5;
export const MAX_TOTAL = 8;

/** Solo letras, espacios, guiones y apóstrofos (ni enlaces ni emojis), 40 como mucho. Vacío si no parece un nombre. */
export function cleanName(raw: string): string {
  const name = raw.slice(0, 200).normalize("NFC").replace(/[^\p{L}'’-]+/gu, " ").trim().slice(0, 40).trim();
  return (name.match(/\p{L}/gu)?.length ?? 0) >= 2 ? name : "";
}

export type Person = { id: string; full_name: string; nickname?: string | null };

const words = (s: string | null | undefined) => normalizeSearch(s ?? "").split(/[^\p{L}]+/u).filter(Boolean);

/**
 * A quién se parece ese nombre: primero el apodo o el nombre completo exactos; si no, quien tenga todas esas palabras.
 * `one` solo si no hay duda; `several`, si encaja más de una persona.
 */
export function findPerson<P extends Person>(name: string, people: P[]): { one: P | null; several: boolean } {
  const typed = words(name);
  if (!typed.length) return { one: null, several: false };
  const key = typed.join(" ");
  let hits = people.filter((p) => words(p.full_name).join(" ") === key || words(p.nickname).join(" ") === key);
  if (!hits.length) {
    hits = people.filter((p) => {
      const own = new Set([...words(p.full_name), ...words(p.nickname)]);
      return typed.every((w) => own.has(w));
    });
  }
  return { one: hits.length === 1 ? hits[0] : null, several: hits.length > 1 };
}

/** Lo que se apunta en el historial de accesos. */
export const helpDetail = (name: string) => `${HELP_DETAIL}: dice ser «${name}»`;

export type SentHelp = { user_id: string | null; detail: string | null; created_at: string };

/**
 * ¿Sale el aviso? `busy`: demasiados seguidos (desde esa conexión o en total). `repeat`: de esa persona ya se avisó hace poco.
 * Los topes van antes que la repetición y los intentos por conexión cuentan todos: así, probando nombres, la respuesta
 * no delata cuáles son de la misma cuenta.
 */
export function helpVerdict(o: { triesFromIp: number; sent: SentHelp[]; userId: string | null; name: string; now: number }): "send" | "repeat" | "busy" {
  if (o.triesFromIp >= MAX_PER_IP || o.sent.length >= MAX_TOTAL) return "busy";
  const mine = normalizeSearch(helpDetail(o.name));
  const again = o.sent.some((s) => o.now - Date.parse(s.created_at) < PERSON_WINDOW_MS
    && (o.userId ? s.user_id === o.userId : !s.user_id && normalizeSearch(s.detail ?? "") === mine));
  return again ? "repeat" : "send";
}

/** El aviso que reciben los gestores. `by`: cómo se ha encontrado a la persona. */
export function helpPush(o: { name: string; who: (Person & { active: boolean }) | null; by: "email" | "name"; several: boolean; emailUnknown: boolean }) {
  if (o.who) {
    const said = o.by === "name" ? `Ha escrito «${o.name}». ` : "";
    return {
      title: `🔑 ${o.who.full_name} no puede entrar`,
      body: said + (o.who.active
        ? "Ha olvidado sus datos para entrar. Toca para crearle una contraseña provisional y mandársela al WhatsApp de su ficha."
        : "Ha pedido ayuda para entrar, pero tiene el acceso deshabilitado."),
      url: `/admin/usuarios/${o.who.id}`,
      tag: `ayuda-acceso-${o.who.id}`,
    };
  }
  return {
    title: "🔑 Alguien no puede entrar",
    body: `Dice ser «${o.name}», ${o.several ? "y hay varias personas con ese nombre" : "pero ese nombre no está en Usuarios"}.${o.emailUnknown ? " El email que ha escrito tampoco es de nadie." : ""} Comprueba quién es antes de darle acceso.`,
    url: o.several ? `/admin/usuarios?q=${encodeURIComponent(o.name)}` : "/admin/usuarios",
    tag: `ayuda-acceso-${words(o.name).join("-")}`,
  };
}

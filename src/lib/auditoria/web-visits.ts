/**
 * 5.22.0 · Visitas de la web del club (Gestión → Uso → Web): qué página es cada dirección, de dónde llega cada visita
 * y las cuentas de la pantalla. Puro, sin dependencias, para poder probarlo. No se guarda nada de quién entra.
 */

export type WebRow = { day: string; page: string; source: string; device: string; views: number; visits: number; people: number };

export const WEB_PAGE_LABEL: Record<string, string> = {
  club: "Portada", partidos: "Partidos", clasificacion: "Clasificación", juega: "Juega con nosotros", la_voz: "Portada de La Voz",
};

/** Página a la que cuenta una dirección de la web (las noticias, por su dirección pública), o null si no se cuenta. */
export function webPage(pathname: string): string | null {
  const [top, second, third] = pathname.split("?")[0].split("/").filter(Boolean);
  if (third) return null;
  // 5.24.1 · La portada de la web es «/» (y /club para quien usa la app). La app no monta el contador: en «/» solo cuenta la web
  if (!top) return "club";
  if (top === "club") return !second ? "club" : second === "partidos" || second === "clasificacion" || second === "juega" ? second : null;
  if (top === "noticias") return !second ? "la_voz" : /^[a-z0-9-]{1,120}$/.test(second) ? second : null;
  return null;
}

/** Sin referencia: escribió la dirección, la tenía guardada o venía de una app que no lo dice (WhatsApp). */
export const DIRECT = "directo";
/** Pasó de una página a otra de la web. */
export const INTERNAL = "interno";

const KNOWN: [string, RegExp][] = [
  ["instagram", /(^|\.)instagram\.com$/],
  ["facebook", /(^|\.)(facebook\.com|fb\.com|fb\.me)$/],
  ["whatsapp", /(^|\.)(whatsapp\.com|wa\.me)$/],
  ["x", /^(t\.co|(www\.|mobile\.)?(twitter|x)\.com)$/],
  ["bing", /(^|\.)bing\.com$/],
  ["duckduckgo", /(^|\.)duckduckgo\.com$/],
  ["google", /(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/],
];
export const SOURCE_LABEL: Record<string, string> = {
  google: "Google", bing: "Bing", duckduckgo: "DuckDuckGo", instagram: "Instagram", facebook: "Facebook", whatsapp: "WhatsApp", x: "X (Twitter)",
  [DIRECT]: "Directo", otras: "Otras webs",
};

/** De dónde llega: la web anterior (solo su nombre, nunca la dirección entera) y, si no la dice, el navegador de Instagram o Facebook. */
export function webSource(referrer: string, host: string, ua = ""): string {
  let from = "";
  try {
    const u = new URL(referrer);
    if (u.protocol === "android-app:") from = u.hostname === "com.google.android.googlequicksearchbox" ? "www.google.com" : u.hostname.includes("instagram") ? "instagram.com" : "";
    else if (u.host === host) return INTERNAL;
    else from = u.hostname.toLowerCase();
  } catch {}
  for (const [key, re] of KNOWN) if (re.test(from)) return key;
  if (!from) return /Instagram/i.test(ua) ? "instagram" : /FBAN|FBAV/i.test(ua) ? "facebook" : DIRECT;
  const name = from.replace(/^www\./, "");
  return /^[a-z0-9.-]{1,60}$/.test(name) && name.includes(".") ? name : "otras";
}

/** Robots que abren la página como un navegador (Google, los que hacen la vista previa de un enlace…): no son gente. */
export function isBot(ua: string): boolean {
  return !ua || /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|inspectiontool|facebookexternalhit|whatsapp\/|preview|monitor|curl|wget|python|node|axios/i.test(ua);
}

export type WebDay = { day: string; visits: number; people: number; views: number };
export type WebStats = {
  visits: number; people: number; views: number;
  /** Días contados: desde el primero con datos, no desde que empieza el periodo. */
  counted: number;
  days: WebDay[];
  pages: { key: string; views: number }[];
  sources: { key: string; visits: number }[];
  devices: { key: string; visits: number }[];
};

/** Todo lo de la pantalla: las sumas, cada día del periodo (también los de cero) y las listas de más a menos. */
export function webStats(rows: WebRow[], today: string, days: number, since: string | null): WebStats {
  const end = Date.parse(today + "T12:00:00Z");
  const list: WebDay[] = [];
  for (let i = days - 1; i >= 0; i--) list.push({ day: new Date(end - i * 86400_000).toISOString().slice(0, 10), visits: 0, people: 0, views: 0 });
  const byDay = new Map(list.map((d) => [d.day, d]));
  const pages = new Map<string, number>(), sources = new Map<string, number>(), devices = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, n: number) => { if (n) m.set(k, (m.get(k) ?? 0) + n); };
  for (const r of rows) {
    const d = byDay.get(r.day);
    if (!d) continue;
    d.visits += r.visits; d.people += r.people; d.views += r.views;
    add(pages, r.page, r.views); add(sources, r.source, r.visits); add(devices, r.device, r.visits);
  }
  const sum = (k: "visits" | "people" | "views") => list.reduce((n, d) => n + d[k], 0);
  const top = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return {
    visits: sum("visits"), people: sum("people"), views: sum("views"),
    counted: since ? list.filter((d) => d.day >= since).length : 0,
    days: list,
    pages: top(pages).map(([key, views]) => ({ key, views })),
    sources: top(sources).map(([key, visits]) => ({ key, visits })),
    devices: top(devices).map(([key, visits]) => ({ key, visits })),
  };
}

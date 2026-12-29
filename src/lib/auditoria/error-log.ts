/**
 * 4.19.0 · Registro de fallos: qué se apunta y qué no.
 * Lógica pura (sin navegador) para poder probarla.
 */

import { splitDetails } from "./load-report.ts";

export type ErrorKind = "pantalla" | "repintado" | "js";

/** Fallos de React al arrancar la página, que la repinta entera (el famoso 418 y sus primos). */
const HYDRATION = /Minified React error #(418|419|421|422|423|425)\b|hydrat/i;

/** Ruido que no es de la app o que ya se arregla solo (recargando con la versión nueva, al volver la cobertura). */
const NOISE = [
  /^Script error\.?$/i, // error de un script de otro sitio, sin datos
  /ResizeObserver loop/i,
  /chrome-extension:|moz-extension:|safari-(web-)?extension:/i,
  /Failed to find Server Action|ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module/i,
  /Failed to fetch|NetworkError|Load failed|network ?error|The network connection was lost|cancelad|cancelled|AbortError/i,
  /NEXT_REDIRECT|NEXT_NOT_FOUND/,
];

export function isNoise(message: string, source = ""): boolean {
  const m = message.trim();
  if (!m) return true;
  return NOISE.some((re) => re.test(m) || (source !== "" && re.test(source)));
}

/** Si es el repintado de React o un fallo normal de JavaScript. */
export function kindOf(message: string): Exclude<ErrorKind, "pantalla"> {
  return HYDRATION.test(message) ? "repintado" : "js";
}

/** El texto que se guarda: una línea, sin la dirección larga que añade React, como mucho 400 letras. */
export function cleanMessage(message: string): string {
  return message
    .replace(/;?\s*visit https:\/\/react\.dev\/errors\/\d+\S*/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 400);
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** La pantalla, con los identificadores cambiados por «…» para que el mismo fallo en dos fichas cuente junto. */
export function cleanPath(path: string): string {
  return (path.split(/[?#]/)[0] || "/").replace(UUID, "…").slice(0, 120);
}

/**
 * Lo que va en el <head>: escucha los fallos desde el primer momento y los guarda hasta que
 * ErrorReporter está listo (entonces se los pasa directamente).
 */
export const EARLY_ERROR_SCRIPT = `(function(){window.__rvErr=[];function p(m,s){m=String(m||"");if(!m)return;var e={message:m,source:String(s||"")};if(window.__rvErrOn)window.__rvErrOn(e);else if(window.__rvErr.length<10)window.__rvErr.push(e);}
addEventListener("error",function(e){var x=e.error;p(x&&x.message?(x.name&&x.name!=="Error"?x.name+": ":"")+x.message:e.message,e.filename);});
addEventListener("unhandledrejection",function(e){var r=e.reason;p(r&&r.message?r.message:r,"");});})();`;

export type ErrorRow = {
  day: string; user_id: string; sig: string; kind: ErrorKind; path: string; message: string;
  digest: string | null; version: string | null; device: string | null; hits: number; last_at: string;
};

export type ErrorGroup = {
  sig: string; kind: ErrorKind; path: string; message: string; digest: string | null;
  versions: string[]; people: string[]; hits: number; last_at: string;
  /** 5.47.1 · Los datos de cada vez, del más reciente al más antiguo (solo los fallos de carga). */
  cases: { user_id: string; at: string; details: string }[];
};

/** Junta el mismo fallo de varias personas y días: primero los que acaban en «Algo ha fallado», luego los más recientes. */
export function groupErrors(rows: ErrorRow[]): ErrorGroup[] {
  const by = new Map<string, ErrorGroup>();
  for (const r of rows) {
    // 5.47.1 · Los datos de cada vez cambian: se juntan por el texto del fallo, sin ellos
    const { text, details } = splitDetails(r.message);
    const key = details === null ? r.sig : `${r.kind}|${r.path}|${text}`;
    const same = by.get(key) ?? [...by.values()].find((g) => g.kind === r.kind && g.path === r.path && g.message === text);
    const g = same ?? { sig: key, kind: r.kind, path: r.path, message: text, digest: r.digest, versions: [], people: [], hits: 0, last_at: r.last_at, cases: [] };
    if (details) g.cases.push({ user_id: r.user_id, at: r.last_at, details });
    g.hits += r.hits;
    if (!g.people.includes(r.user_id)) g.people.push(r.user_id);
    if (r.version && !g.versions.includes(r.version)) g.versions.push(r.version);
    if (r.last_at > g.last_at) { g.last_at = r.last_at; g.digest = r.digest ?? g.digest; }
    by.set(g.sig, g);
  }
  for (const g of by.values()) g.cases.sort((a, b) => b.at.localeCompare(a.at));
  const rank: Record<ErrorKind, number> = { pantalla: 0, js: 1, repintado: 2 };
  return [...by.values()].sort((a, b) => rank[a.kind] - rank[b.kind] || b.last_at.localeCompare(a.last_at));
}

export const ERROR_KIND_LABEL: Record<ErrorKind, string> = {
  pantalla: "Salió «Algo ha fallado»",
  js: "Fallo sin pantalla de error",
  repintado: "Repintado al arrancar (418)",
};

/**
 * 4.30.4 · Vigía de arranque (va en el <head>, sin depender de React ni de los estilos).
 * Si a los 12 s la app no ha arrancado (window.__rvReady lo pone RegisterSW), deja apuntado el atasco
 * y ofrece «Recargar» y «Reparar la app» en vez de dejar a la persona mirando una pantalla quieta.
 * 5.21.0 · Dentro de la app ya no es un cartelito abajo, sino la pantalla entera, y a los 12 s en vez de 15. En las
 * páginas públicas sigue abajo: esas se leen aunque no arranque nada. Si al final arranca, se quita sola.
 * Si la app sí ha arrancado pero lo que no llega es una pantalla, avisa components/last-view.tsx.
 * 5.36.3 · window.__rvStuck la saca también cuando lo que no llega es la recarga por versión nueva (coverReload, en
 * components/splash.tsx): ahí la app ya había arrancado y el vigía callaba.
 * 5.47.1 · Los 12 s son con la app a la vista. Antes contaba el reloj: abrir la app, bloquear el móvil y volver al rato
 * sacaba el aviso de golpe y apuntaba un fallo que no era. Los datos del atasco los reúne LOAD_REPORT_SCRIPT (load-report.ts).
 */
export const STUCK_SCRIPT = `(function(){var t0=Date.now(),seen=0;function s(){if(document.getElementById("rv-atasco"))return;
var rl=window.__rvReloading,from=rl||t0;window.__rvInforme&&window.__rvInforme({path:location.pathname,t0:from,away:rl?0:Math.max(0,Date.now()-t0-seen),done:function(){return !rl&&!!window.__rvReady}});
var pub=/^\\/(rifa|noticias|club|privacidad|convocatoria)(\\/|$)/.test(location.pathname),off=navigator.onLine===false;
var d=document.createElement("div");d.id="rv-atasco";d.setAttribute("role","alert");
var f="z-index:2147483647;background-color:#080808;color:#fff;font:16px/1.4 system-ui,-apple-system,sans-serif;";
d.setAttribute("style",pub?"position:fixed;left:12px;right:12px;bottom:calc(16px + env(safe-area-inset-bottom));border-radius:16px;padding:16px;box-shadow:0 10px 30px rgba(0,0,0,.4);max-width:420px;margin:0 auto;"+f:"position:fixed;top:0;left:0;right:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;background-image:linear-gradient(115deg,transparent 0 62%,rgba(210,13,23,.45) 62% 76%,rgba(213,175,50,.45) 76% 78%,transparent 78%);"+f);
var b="display:inline-block;margin:14px 5px 0;padding:12px 20px;border-radius:12px;font-weight:700;text-decoration:none;";
d.innerHTML=(pub?"":'<img src="/escudo.png" alt="" width="96" height="114" style="margin-bottom:18px">')+'<b style="display:block;font-size:'+(pub?16:24)+'px">'+(off?"Sin conexi\\u00f3n":"La app est\\u00e1 tardando demasiado")+'</b><span style="display:block;max-width:330px;margin-top:8px;opacity:.8">'+(off?"Parece que no tienes cobertura. Cuando vuelva, dale a \\u00abRecargar\\u00bb.":"Suele ser la cobertura. Dale a \\u00abRecargar\\u00bb. Si vuelve a pasar, rep\\u00e1rala: no se borra nada tuyo.")+'</span><div><a href="" style="'+b+'background:#d20d17;color:#fff">Recargar</a><a href="/reparar" style="'+b+'background:#fff;color:#080808">Reparar la app</a></div>';
(document.body||document.documentElement).appendChild(d);}window.__rvStuck=s;var w=setInterval(function(){if(window.__rvReady)return clearInterval(w);if(document.visibilityState!=="visible")return;seen+=500;if(seen>=12000){clearInterval(w);s()}},500);})();`;

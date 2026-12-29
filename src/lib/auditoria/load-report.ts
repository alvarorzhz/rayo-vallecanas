/**
 * 5.47.1 · Los datos que acompañan a «La app se quedó cargando» y «Una pantalla tardó…» (Gestión → Uso → Fallos).
 * Antes solo se guardaban la pantalla y la versión del servidor, y no había forma de saber si había sido la cobertura, el
 * servidor o la app. Aquí van las tres piezas: lo que se mira en el móvil (LOAD_REPORT_SCRIPT), cómo se cuenta
 * (loadDetails, en /api/fallo-carga) y cómo se separa del texto del fallo para juntar los iguales (splitDetails).
 */

/** Lo que manda el móvil. Llega de fuera: cada dato se comprueba antes de guardarlo. */
export type LoadReport = {
  /** Versión de la app que tenía el móvil (la del servidor puede ser otra). */
  v?: unknown;
  /** Hora del móvil al atascarse: si el aviso llega mucho después, es que no había conexión. */
  at?: unknown;
  /** Segundos que la app pasó en segundo plano durante la espera. */
  away?: unknown;
  app?: unknown;
  net?: unknown;
  /** Lo que tardó en contestar una petición mínima hecha en ese momento (ms), o -1 si no contestó. */
  ping?: unknown;
  /** Qué faltaba: la página a medias, archivos de la app, nada (no arrancaba), los datos de la pantalla, la recarga. */
  step?: unknown;
  files?: unknown;
  total?: unknown;
  /** Lo que tardó en llegar lo primero de la página, o los datos de la pantalla (ms). */
  first?: unknown;
  copy?: unknown;
  /** 5.47.2 · Recarga por versión nueva: si salió del móvil, si el servidor contestó (y en cuánto) y si se pidió otra vez. */
  nav?: unknown;
  navMs?: unknown;
  again?: unknown;
  /** Cómo acabó y a los cuántos segundos de espera. */
  end?: unknown;
  endAt?: unknown;
};

const MARK = " · Datos: ";
const num = (x: unknown, max = 86_400_000) => (typeof x === "number" && Number.isFinite(x) && x >= -1 && x <= max ? x : null);
const secs = (ms: number) => `${(ms / 1000).toFixed(1).replace(".", ",")} s`;

/** iPhone o Android y su versión mayor. El iPhone congela la suya en 18: la buena es la de Safari. */
export function phoneSystem(ua: string): string {
  const android = /Android (\d+)/.exec(ua);
  if (android) return `Android ${android[1]}`;
  if (!/iPhone|iPad/.test(ua)) return "";
  const v = /Version\/(\d+)/.exec(ua) ?? /OS (\d+)_/.exec(ua);
  return `${/iPad/.test(ua) ? "iPad" : "iPhone"}${v ? ` iOS ${v[1]}` : ""}`;
}

/** La versión que tenía el móvil, o null si no la dice (anterior a la 5.47.1). */
export function phoneVersion(r: LoadReport): string | null {
  return typeof r.v === "string" && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(r.v) ? r.v : null;
}

/** Los datos en una línea que se entienda. `now` es la hora del servidor. */
export function loadDetails(r: LoadReport, ua: string, now: number): string {
  const out: string[] = [];
  const ping = num(r.ping);
  if (ping !== null) out.push(ping < 0 ? "la conexión no respondía" : `la conexión respondía en ${secs(ping)}`);
  const files = num(r.files, 999), total = num(r.total, 999), first = num(r.first);
  if (r.step === "recarga") {
    out.push("recargando por versión nueva");
    const ms = num(r.navMs);
    if (r.nav === "sin-pedir") out.push("el móvil no llegó a pedir la página");
    else if (r.nav === "esperando") out.push("el servidor aún no había contestado");
    else if (r.nav === "contestada") out.push(`el servidor contestó${ms === null ? "" : ` en ${secs(ms)}`}, pero el móvil no cambió de página`);
    if (r.again === true) out.push("se pidió otra vez");
  }
  else if (r.step === "pagina") out.push("la página llegaba a medias");
  else if (r.step === "archivos" && files !== null && total !== null) out.push(`faltaban ${total - files} de ${total} archivos de la app`);
  else if (r.step === "arranque") out.push("estaba todo bajado, pero no arrancaba");
  else if (r.step === "datos") out.push("no llegaban los datos de la pantalla");
  else if (r.step === "pintar") out.push("los datos llegaron, pero no salía");
  if (first !== null && first > 0) out.push(`${r.step === "pintar" ? "datos" : "primera respuesta"} en ${secs(first)}`);
  const endAt = num(r.endAt, 86_400);
  if (endAt !== null) {
    if (r.end === "entro") out.push(`acabó entrando a los ${Math.round(endAt)} s`);
    else if (r.end === "sigue") out.push(`a los ${Math.round(endAt)} s seguía igual`);
    else if (r.end === "fuera") out.push(`recargó o salió a los ${Math.round(endAt)} s`);
  }
  const away = num(r.away, 86_400);
  if (away !== null && away >= 2) out.push(`${Math.round(away)} s en segundo plano`);
  const at = num(r.at, 1e14);
  const late = at === null ? 0 : Math.round((now - at) / 1000);
  // Entre el atasco y el envío pasan hasta 8 s; lo que se pase de ahí es que el móvil no podía mandarlo
  if (late >= 20 && late < 86_400) out.push(`el aviso llegó ${late} s después`);
  if (r.copy === true) out.push("abierta con la copia del móvil");
  const v = phoneVersion(r);
  // Sin versión, el aviso lo manda una página de antes de que existieran estos datos: por eso no trae más
  out.push(v ? `móvil con la v${v}` : "el móvil aún tenía una versión anterior a la 5.47.1, que no manda más datos");
  const sys = phoneSystem(ua);
  if (sys) out.push(sys);
  if (typeof r.app === "boolean") out.push(r.app ? "app instalada" : "navegador");
  if (typeof r.net === "string" && /^[a-z0-9-]{2,8}$/.test(r.net)) out.push(`red ${r.net}`);
  return out.join(" · ");
}

/** Texto del fallo y sus datos, sin pasarse de las 400 letras que guarda la base de datos. */
export function withDetails(message: string, details: string): string {
  if (!details) return message.slice(0, 400);
  const d = details.slice(0, 300);
  return message.slice(0, 400 - MARK.length - d.length) + MARK + d;
}

export function splitDetails(message: string): { text: string; details: string | null } {
  const i = message.lastIndexOf(MARK);
  return i < 0 ? { text: message, details: null } : { text: message.slice(0, i), details: message.slice(i + MARK.length) };
}

declare global {
  interface Window {
    __rvV?: string;
    /** Apunta un atasco. `done` dice si al final ha llegado; `t0` es cuándo empezó a esperar. */
    __rvInforme?: (o: { path: string; screen?: boolean; t0: number; away: number; done: () => boolean }) => void;
  }
}

/**
 * Va en el <head>, antes del vigía de arranque: tiene que funcionar aunque no llegue nada más de la app.
 * Al atascarse mira qué falta y hace una petición mínima (/api/app-status, que no pasa por el service worker) para saber
 * si es la conexión. Espera hasta 8 s a ver cómo acaba y lo manda una sola vez; si se recarga o se cierra antes, al irse.
 */
export const LOAD_REPORT_SCRIPT = `(function(){window.__rvInforme=function(o){try{
var P=window.performance,n=Date.now(),b={path:o.path,screen:!!o.screen,online:navigator.onLine,at:n,v:window.__rvV,away:Math.round(o.away/1000)},sent=false,ms0=n-o.t0;
b.errors=o.screen?"":(window.__rvErr||[]).slice(0,3).map(function(e){return e.message}).join(" | ");
b.app=navigator.standalone===true||!!(window.matchMedia&&matchMedia("(display-mode: standalone)").matches);
var c=navigator.connection;if(c&&c.effectiveType)b.net=c.effectiveType;
b.copy=window.__rvStale===1;
try{var res=P.getEntriesByType("resource"),nav=P.getEntriesByType("navigation")[0];
if(window.__rvReloading){b.step="recarga";var N=window.__rvNav;if(N){b.nav=N.state;b.again=N.again;if(N.ms!==null)b.navMs=N.ms}}
else if(document.readyState==="loading"){b.step="pagina"}
else if(o.screen){var from=P.now()-ms0-50,hit=res.filter(function(r){return r.startTime>=from&&r.responseEnd>0&&r.name.indexOf("_rsc=")>0&&new URL(r.name).pathname===o.path})[0];b.step=hit?"pintar":"datos";if(hit)b.first=Math.round(hit.duration)}
else{var got={},all={},t=0,f=0;res.forEach(function(r){if(r.responseEnd>0)got[r.name]=1});
[].forEach.call(document.querySelectorAll('script[src*="/_next/static/"]'),function(s){if(!all[s.src]){all[s.src]=1;t++;if(got[s.src])f++}});b.files=f;b.total=t;b.step=f<t?"archivos":"arranque"}
if(b.first===undefined&&!o.screen&&nav&&nav.responseStart>0)b.first=Math.round(nav.responseStart)}catch(e){}
var send=function(end){if(sent)return;sent=true;clearInterval(iv);removeEventListener("pagehide",bye);b.end=end;b.endAt=Math.round((ms0+Date.now()-n-o.away)/1000);
try{navigator.sendBeacon&&navigator.sendBeacon("/api/fallo-carga",new Blob([JSON.stringify(b)],{type:"application/json"}))}catch(e){}};
var bye=function(){send("fuera")},iv=setInterval(function(){if(o.done())send("entro");else if(Date.now()-n>=8000)send("sigue")},250);
addEventListener("pagehide",bye);
if(window.fetch){var no=setTimeout(function(){b.ping=-1},5000);fetch("/api/app-status?p="+n,{cache:"no-store"}).then(function(){clearTimeout(no);b.ping=Date.now()-n},function(){clearTimeout(no);b.ping=-1})}
}catch(e){}};})();`;

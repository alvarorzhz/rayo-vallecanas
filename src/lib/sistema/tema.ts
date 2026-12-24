/**
 * 5.0.0 · Modo oscuro. Cada persona elige en Mi perfil: Automático (como el móvil), Claro u Oscuro.
 * La elección se guarda en su cuenta (metadatos de Supabase Auth, como el tutorial o las novedades vistas: vale
 * para todos sus dispositivos) y una copia en el propio móvil (localStorage) para pintar ya en oscuro desde el
 * primer instante, antes de que llegue nada del servidor.
 *
 * Las páginas públicas para gente de fuera (rifa, noticias, convocatoria por enlace, privacidad) se quedan en claro.
 */
export type Tema = "auto" | "claro" | "oscuro";
export const TEMAS: Tema[] = ["auto", "claro", "oscuro"];
export const TEMA_KEY = "rv-tema";
/** Cuándo se eligió el modo en este dispositivo (ms): manda lo más reciente entre el dispositivo y la cuenta. */
export const TEMA_AT_KEY = "rv-tema-at";
/** Clase del <html> con el modo oscuro puesto (los colores, en src/app/oscuro.css). */
export const TEMA_CLASS = "oscuro";
/** Rutas que siempre van en claro. */
export const TEMA_PUBLIC = /^\/(rifa|noticias|club|convocatoria|privacidad)(\/|$)/;

export function isTema(v: unknown): v is Tema {
  return typeof v === "string" && (TEMAS as string[]).includes(v);
}

/** 5.24.1 · La web del club también sale en «/» a quien no ha entrado: la dirección no basta y se mira esta marca (club-shell.tsx). */
export const TEMA_WEB = "data-rv-web";

/** ¿Va en oscuro? Automático sigue al sistema del móvil u ordenador. */
export function isDark(tema: Tema, systemDark: boolean, path = "/"): boolean {
  if (TEMA_PUBLIC.test(path)) return false;
  return tema === "oscuro" || (tema === "auto" && systemDark);
}

/**
 * Se ejecuta en el <head>, antes de pintar nada: pone la clase según lo guardado en el móvil y lo vuelve a mirar si
 * el sistema cambia de claro a oscuro (Automático). Es la misma regla que isDark, escrita a mano (va como texto).
 */
export const TEMA_SCRIPT = `(function(){try{var d=document.documentElement,m=window.matchMedia("(prefers-color-scheme: dark)");
function t(){var v=localStorage.getItem("${TEMA_KEY}")||"auto";return v}
function a(){var v=t(),p=${TEMA_PUBLIC.toString()}.test(location.pathname)||!!document.querySelector("[${TEMA_WEB}]"),o=!p&&(v==="oscuro"||(v==="auto"&&m.matches));d.classList.toggle("${TEMA_CLASS}",o);d.style.colorScheme=o?"dark":"light"}
a();window.__rvTema=a;m.addEventListener&&m.addEventListener("change",a)}catch(e){}})()`;

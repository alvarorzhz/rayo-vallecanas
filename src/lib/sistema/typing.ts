/**
 * 4.38.6 · ¿Ha escrito algo en esta pantalla que aún no ha enviado? Entonces la versión nueva espera a que cambie de
 * pantalla: si no, al volver a la app (p. ej. de copiar algo en WhatsApp) se recargaba y perdía lo escrito.
 * 5.46.2 · Lo miran también los que piden datos nuevos: si hay versión nueva, Next no refresca, recarga la página entera.
 */
let typing = false;
if (typeof document !== "undefined") {
  document.addEventListener("input", (e) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "TEXTAREA" || t.isContentEditable || (t.tagName === "INPUT" && !["checkbox", "radio", "range", "button", "submit"].includes((t as HTMLInputElement).type)))) typing = true;
  }, true);
  document.addEventListener("submit", () => { typing = false; }, true);
}

export const isTyping = () => typing;
export const doneTyping = () => { typing = false; };

/** ¿Se pueden pedir datos nuevos sin perder lo escrito? Sin nada a medias, sí; si lo hay, solo si la versión no ha cambiado. */
export async function safeToRefresh(): Promise<boolean> {
  if (!typing) return true;
  try {
    const r = await fetch("/api/app-status", { cache: "no-store" });
    const { version } = (await r.json()) as { version?: string };
    return !!version && version === window.__rvVersion;
  } catch {
    return false;
  }
}

/**
 * 5.21.0 · «La última vista» de cada pantalla. Al cambiar de pantalla, en vez de la silueta gris se enseña al momento
 * lo último que se vio en ella, y se cambia por lo nuevo en cuanto contesta el servidor.
 * Aquí van las reglas, sin navegador, para poder probarlas (components/last-view.tsx las usa).
 */

/** Pantallas que se recuerdan a la vez en memoria. */
export const VIEW_MAX = 25;
/** Una pantalla más pesada que esto no se guarda (memoria del móvil). */
export const VIEW_BYTES = 600_000;
/** De una vez para otra, como la copia de «abrir al momento» (public/sw.js): nada de más de 3 días. */
export const VIEW_AGE = 3 * 864e5;
/** Lo que se espera a una pantalla antes de sacar «Está tardando demasiado» con el botón de recargar. */
export const STUCK_MS = 12_000;

export type View = { html: string; at: number };

/**
 * 5.47.1 · Como setTimeout, pero solo cuenta con la app a la vista. En el iPhone los temporizadores pendientes saltan todos
 * de golpe al volver a la app, y salían avisos de «no carga» sin haber esperado nada. Devuelve cómo pararlo.
 */
export function visibleTimeout(fn: () => void, ms: number, step = 500): () => void {
  let seen = 0;
  const t = setInterval(() => {
    if (document.visibilityState !== "visible") return;
    seen += step;
    if (seen < ms) return;
    clearInterval(t);
    fn();
  }, step);
  return () => clearInterval(t);
}

/** Dirección que identifica una pantalla: ruta y filtros, sin el ancla. */
export function viewKey(href: string, origin: string): string | null {
  try {
    const u = new URL(href, origin);
    return u.origin === origin && !u.pathname.startsWith("/api/") ? u.pathname + u.search : null;
  } catch {
    return null;
  }
}

/** ¿Vale la pena recordarla? Ni vacías ni enormes. */
export const keepable = (html: string) => html.length > 200 && html.length < VIEW_BYTES;

/** ¿Sirve todavía? (un reloj cambiado hacia atrás tampoco vale) */
export function freshView(v: View | undefined, now: number): v is View {
  return !!v && now >= v.at && now - v.at < VIEW_AGE;
}

/** Guarda una vista como la más reciente y tira las que sobran, empezando por la más antigua. */
export function remember(views: Map<string, View>, key: string, v: View, max = VIEW_MAX) {
  views.delete(key);
  views.set(key, v);
  while (views.size > max) views.delete(views.keys().next().value!);
}

/**
 * Cuenta el tiempo que una pantalla lleva cargando. Se le llama cada `step` ms y solo cuenta con la app a la vista:
 * si se deja el móvil en el bolsillo a media carga, al volver no debe salir el aviso de golpe.
 */
export function stuckClock(limit = STUCK_MS) {
  let waited = 0;
  return {
    tick(loading: boolean, visible: boolean, step: number): boolean {
      if (!loading) waited = 0;
      else if (visible) waited += step;
      return loading && waited >= limit;
    },
    reset() { waited = 0; },
  };
}

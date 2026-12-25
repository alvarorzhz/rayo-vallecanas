/**
 * 4.39.0 · Las tareas automáticas de la app (las lanza Vercel Cron, ver vercel.json) y cómo se ve
 * su salud en Gestión → Salud. Lógica pura, sin servidor, para poder probarla.
 */

export type CronJob = {
  key: string;
  label: string;
  /** Qué hace, en una línea. */
  what: string;
  /** Cuándo corre (hora de Madrid). */
  when: string;
  /** Ruta a la que llama Vercel (para lanzarla a mano). */
  path: string;
  /** Horas sin correr a partir de las que está atrasada. */
  maxGapHours: number;
};

export const CRON_JOBS: CronJob[] = [
  { key: "resultado", label: "Liga al día y resultados", what: "Cada mañana trae de la liga horarios, campos y resultados. El día del partido mira más veces y avisa cuando sale el resultado. También guarda el tiempo que hizo en cada partido", when: "Cada día a las 8:00; con partido, también a las 14:00, 17:00, 20:00 y 22:30", path: "/api/cron/resultado?vuelta=diaria", maxGapHours: 12 },
  { key: "mvp", label: "Cierre del MVP", what: "Hace el recuento de las votaciones del MVP que ya han cerrado y avisa del ganador", when: "Cada día a las 0:15", path: "/api/cron/mvp", maxGapHours: 26 },
  { key: "mvp-recordatorio", label: "Recordatorio del MVP", what: "Si la votación del MVP cierra mañana, avisa a quien aún no ha votado", when: "Cada noche entre las 23:00 y las 23:59", path: "/api/cron/mvp-recordatorio?turno=manual", maxGapHours: 26 },
  { key: "convocatorias", label: "Convocatorias y plazos", what: "Recuerda la convocatoria, los plazos de patrocinio y los cumpleaños de mañana; el 24 de diciembre, felicita la Navidad", when: "Cada día a las 9:00", path: "/api/cron/convocatorias", maxGapHours: 26 },
  { key: "cumple", label: "Cumpleaños", what: "Felicita a los que cumplen años (con Don Rayo)", when: "Cada día a las 8:30", path: "/api/cron/cumple", maxGapHours: 26 },
  { key: "fichajes", label: "Fichajes de la liga", what: "Avisa si aparecen jugadores nuevos del equipo en la web de la liga", when: "Cada día a las 10:00", path: "/api/cron/fichajes", maxGapHours: 26 },
  { key: "capsula", label: "Cápsula del tiempo", what: "Abre la cápsula cuando se juega el último partido", when: "Cada día a las 0:40", path: "/api/cron/capsula", maxGapHours: 26 },
  { key: "gala", label: "Gala Rayos de Oro", what: "En la gala de fin de año: recuerda votar, prepara a Don Rayo y avisa cuando se abre", when: "Cada día a las 9:15 y a las 13:00", path: "/api/cron/gala?turno=manual", maxGapHours: 26 },
  { key: "liga", label: "Lectura de la liga", what: "Comprueba que la web de la liga se sigue leyendo bien", when: "Los lunes a las 8:00", path: "/api/cron/liga", maxGapHours: 8 * 24 },
  { key: "copia", label: "Copia de seguridad", what: "Hace la copia de los lunes y limpia la auditoría antigua", when: "Los lunes a las 4:00", path: "/api/cron/copia", maxGapHours: 8 * 24 },
];

export const cronJob = (key: string) => CRON_JOBS.find((j) => j.key === key) ?? null;

export type CronRun = { job: string; started_at: string; ms: number; ok: boolean; detail: string | null; manual_by: string | null };
export type CronHealth = "ok" | "fallo" | "atrasada" | "nunca";

/** Cómo está una tarea según su última vez: sin datos, falló, lleva demasiado sin correr o bien. */
export function cronHealth(job: Pick<CronJob, "maxGapHours">, last: Pick<CronRun, "started_at" | "ok"> | null, now = new Date()): CronHealth {
  if (!last) return "nunca";
  if (!last.ok) return "fallo";
  return now.getTime() - new Date(last.started_at).getTime() > job.maxGapHours * 3600_000 ? "atrasada" : "ok";
}

/** ¿Fue bien? Respuesta 2xx y sin «ok: false» ni «status: error» en el cuerpo. */
export function cronOk(status: number, body: unknown): boolean {
  if (status < 200 || status >= 300) return false;
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    if (b.ok === false || b.status === "error" || typeof b.error === "string") return false;
  }
  return true;
}

/** Resumen corto de lo que respondió la tarea: «closed: 1 · pending: 1», como mucho 300 letras. */
/** 4.42.1 · Nombres en castellano de lo que devuelve cada tarea (lo que no está aquí sale tal cual). */
const DETAIL_LABEL: Record<string, string> = {
  pending: "por cerrar", closed: "cerradas", matches: "partidos", sent: "avisos enviados", sponsors: "plazos de patrocinio",
  birthdays: "cumpleaños", greetings: "felicitaciones", newcomers: "fichajes nuevos", next: "siguiente", status: "estado",
  waiting: "partidos por mirar", results: "resultados", sync: "sincronización", announced: "anunciados", error: "error",
  issues: "problemas", finished: "liga terminada", purge: "limpieza", tables: "tablas", weather: "partidos con el tiempo guardado", rows: "filas", files: "archivos", voices: "audios comprimidos",
  size: "tamaño", name: "archivo", where: "dónde", opened: "abiertas", delivered: "entregadas",
  madrid_hour: "hora en Madrid", due: "votaciones por recordar", script: "guion de Don Rayo", review: "frases por revisar", reminded: "recordadas",
};
const DETAIL_VALUE: Record<string, string> = {
  "true": "sí", "false": "no", "nada-que-mirar": "nada que mirar", "liga-terminada": "liga terminada", "sin-liga": "sin liga configurada", sincronizado: "sincronizado", ok: "bien",
};

export function cronDetail(body: unknown): string | null {
  if (body == null) return null;
  if (typeof body !== "object") return String(body).slice(0, 300);
  const parts: string[] = [];
  for (const [k, v] of Object.entries(body as Record<string, unknown>)) {
    if (k === "ok" || k === "now" || k === "at" || v == null) continue;
    const raw = typeof v === "object" ? (Array.isArray(v) ? `${v.length}` : JSON.stringify(v)) : String(v);
    parts.push(`${DETAIL_LABEL[k] ?? k}: ${DETAIL_VALUE[raw] ?? raw}`);
  }
  const s = parts.join(" · ");
  return s ? (s.length > 300 ? `${s.slice(0, 299)}…` : s) : null;
}

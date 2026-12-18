import "server-only";
import { revalidateTag, unstable_cache, updateTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchLastWin, fetchTodayMatch } from "@/lib/partidos/match-queries";
import { fetchLatestNewsAt } from "@/lib/noticias/news-queries";
import { todayMadrid } from "@/lib/partidos/matches";

/**
 * 4.56.0 · Lo que la parte de arriba de TODAS las pantallas necesita (partido de hoy, cuándo salió la última pieza
 * de La Voz y qué jugadores se han dado de alta este mes) es igual para todo el mundo y cambia muy poco. Antes se
 * pedía a Supabase en cada pantalla (3 consultas, ~80 ms de mediana cada una en producción); ahora se guarda
 * hecho en el servidor 2 minutos y se rehace al momento cuando alguien guarda un partido, una pieza o un jugador
 * (refreshHeader).
 *
 * Se lee con la clave de servicio porque la caché es común; por eso aquí solo hay datos que ya ve cualquiera con
 * el permiso del apartado (partidos jugados/programados, piezas publicadas, fecha de alta), y el layout sigue
 * comprobando ese permiso antes de enseñarlos. Los cromos de los fichajes nuevos se siguen pidiendo con la sesión
 * de cada uno, y solo cuando de verdad hay alguno sin presentar.
 */
export const HEADER_TAG = "app-header";

export type HeaderData = {
  today: Awaited<ReturnType<typeof fetchTodayMatch>>;
  newsAt: string | null;
  /** Altas de jugadores de los últimos 30 días (id y fecha), para saber si hay fichajes sin presentar. */
  fresh: { id: string; created_at: string }[];
  /** 4.71.0 · Si el último partido jugado fue victoria: el escudo de la cabecera brilla hasta el siguiente. */
  win: { id: string; label: string } | null;
};

const EMPTY: HeaderData = { today: null, newsAt: null, fresh: [], win: null };

async function load(day: string): Promise<HeaderData> {
  const admin = createAdminClient();
  const month = new Date(Date.now() - 30 * 864e5).toISOString();
  const [today, newsAt, { data: fresh }, win] = await Promise.all([
    fetchTodayMatch(admin, day),
    fetchLatestNewsAt(admin),
    admin.from("players").select("id, created_at").gt("created_at", month).order("created_at", { ascending: false }).limit(30),
    fetchLastWin(admin, day),
  ]);
  return { today, newsAt, fresh: (fresh ?? []) as HeaderData["fresh"], win };
}

// El día (hora de Madrid) va en la clave: a medianoche se pide solo el partido del día nuevo
const cached = unstable_cache(load, ["app-header-v2"], { revalidate: 120, tags: [HEADER_TAG] });

export async function getHeaderData(): Promise<HeaderData> {
  // 4.70.1 · Al construir la app en Vercel, Next intenta preparar cada pantalla y el layout pedía la cabecera a la
  // base de datos de producción una vez por pantalla (~300 consultas por despliegue, a 3-5 s cada una porque llenaban
  // las 10 conexiones de Supabase). Esas pantallas dependen de la sesión y nunca se guardan hechas: no hace falta.
  if (process.env.NEXT_PHASE === "phase-production-build") return EMPTY;
  try {
    return await cached(todayMadrid());
  } catch (e) {
    // Si la caché falla (o falta la clave de servicio), la cabecera sale sin extras en vez de romper la pantalla
    console.error("Cabecera:", e instanceof Error ? e.message : e);
    return EMPTY;
  }
}

/** Rehace la cabecera al momento. En una acción del usuario, la siguiente pantalla ya sale al día. */
export function refreshHeader() {
  try {
    updateTag(HEADER_TAG);
  } catch {
    // Fuera de una acción (tareas automáticas, rutas de la API) updateTag no vale
    revalidateTag(HEADER_TAG, { expire: 0 });
  }
}

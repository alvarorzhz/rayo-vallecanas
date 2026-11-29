import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * 4.38.3 · Cliente sin sesión (clave pública) para las páginas que ve cualquiera: rifa y noticias públicas.
 * No lee cookies, así que esas páginas se pueden guardar hechas unos minutos en vez de rehacerlas en cada visita.
 * Solo llama a funciones abiertas a «anon» (raffle_public, news_public, app_public_status…).
 */
export function createPublicClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

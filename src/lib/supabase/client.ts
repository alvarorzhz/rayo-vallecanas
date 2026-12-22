"use client";

/**
 * Cliente Supabase en el navegador (subidas de archivos y poco más).
 * 4.30.4 · No renueva la sesión por su cuenta: de eso se encarga el servidor en cada petición (src/proxy.ts).
 * Si los dos la renovaban a la vez y el móvil se dormía a medias, Supabase veía un token «ya usado», lo tomaba
 * por un robo y cerraba la sesión del todo.
 *
 * 5.20.0 · La librería (67 KB comprimida) se baja al subir el archivo, no al abrir la pantalla: iba en la ficha de
 * cada jugador y de cada sorteo aunque nadie subiera nada.
 */
export async function createClient() {
  const { createBrowserClient } = await import("@supabase/ssr").catch(() => {
    throw new Error("No se ha podido conectar. Revisa la cobertura y vuelve a probar");
  });
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false } },
  );
}

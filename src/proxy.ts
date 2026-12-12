import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = ["/login", "/auth", "/offline", "/privacidad", "/api/cron", "/api/convocatoria", "/convocatoria", "/api/votacion", "/api/calendario", "/rifa", "/api/rifa", "/noticias", "/reparar", "/mantenimiento", "/api/voz-prueba"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // Verifica el token en local y lo renueva si ha caducado
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub;

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = path === "/" ? "" : `?next=${encodeURIComponent(path)}`;
    // 4.30.4 · Tenía sesión y ya no vale (caducó o se cerró): se le dice en el login en vez de mandarle sin más
    const hadSession = request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));
    if (hadSession) url.searchParams.set("error", "caducada");
    return NextResponse.redirect(url);
  }
  if (user && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

// 4.38.2 · Las consultas automáticas (marcas de los mandos y marcador en directo) no pasan por aquí: la de directo
// ya comprueba la sesión ella sola y app-status es público. Cada paso por el proxy gasta CPU de Vercel.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|api/app-status|api/partidos/.+/directo|favicon.ico|robots.txt|sitemap.xml|sw.js|manifest.webmanifest|icons/|escudo.png|apple-touch-icon.png|.*\\.(?:png|jpg|jpeg|svg|webp)$).*)",
  ],
};

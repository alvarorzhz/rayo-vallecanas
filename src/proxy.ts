import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = ["/login", "/auth", "/offline", "/privacidad", "/api/cron", "/api/convocatoria", "/convocatoria", "/api/votacion", "/api/calendario", "/rifa", "/api/rifa", "/noticias", "/club", "/reparar", "/mantenimiento", "/api/voz-prueba"];

/** 5.17.0 · En este móvil ya se ha entrado en la app alguna vez. Solo dice eso: no lleva ningún dato de la persona. */
const APP_COOKIE = "rv-app";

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

  // 4.30.4 · Tenía sesión y ya no vale (caducó o se cerró): se le dice en el login en vez de mandarle sin más
  const hadSession = !user && request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));

  // 5.17.0 · La portada es la web del club para quien nunca ha entrado (y para Google); quien ya usa la app va al login.
  // 5.24.1 · Se enseña en la propia «/», sin saltar a /club: con aquel salto Google veía dos portadas y elegía él. Ahora
  // /club manda a «/», menos a quien usa la app (en «/» tiene su Inicio), que la sigue viendo en /club.
  // La comprobación del service worker (x-rv-check) no pide la web: sigue abajo, hacia el login.
  if (!user && !hadSession && !request.cookies.has(APP_COOKIE) && request.headers.get("x-rv-check") !== "1") {
    const url = request.nextUrl.clone();
    if (path === "/") {
      url.pathname = "/club";
      const home = NextResponse.rewrite(url, { request });
      // Para que el service worker no la guarde como si fuera el Inicio de la app (public/sw.js)
      home.headers.set("X-Rv-Web", "1");
      return home;
    }
    if (path === "/club") {
      url.pathname = "/";
      url.search = "";
      const home = NextResponse.redirect(url, 308);
      // Sin guardar: si luego entra en la app, /club tiene que volver a abrirse
      home.headers.set("Cache-Control", "no-store");
      return home;
    }
  }

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = path === "/" ? "" : `?next=${encodeURIComponent(path)}`;
    if (hadSession) url.searchParams.set("error", "caducada");
    return NextResponse.redirect(url);
  }
  if (user && !request.cookies.has(APP_COOKIE)) response.cookies.set(APP_COOKIE, "1", { maxAge: 400 * 86400, path: "/", httpOnly: true, sameSite: "lax" });
  // 4.70.4 · Comprobación rápida del service worker al abrir con la copia guardada (public/sw.js, refreshPage):
  // solo quiere saber si la sesión vale y de qué despliegue es el servidor. Antes pedía la pantalla entera y luego la
  // app la volvía a pedir para ponerse al día: Inicio se preparaba dos veces seguidas (~30 consultas cada una).
  if (user && request.headers.get("x-rv-check") === "1") {
    const check = new NextResponse(null, { status: 204, headers: { "X-Rv-Build": process.env.RV_BUILD ?? "", "Cache-Control": "no-store" } });
    // Si se ha renovado la sesión, las cookies nuevas van con la respuesta
    for (const c of response.cookies.getAll()) check.cookies.set(c);
    return check;
  }
  if (user && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

// 5.16.0 · google….html es el archivo con el que Google comprueba que la web es nuestra (Search Console), y el .txt de al lado hace lo mismo para Bing (indexnow.ts): no se borran.
// 4.38.2 · Las consultas automáticas (marcas de los mandos y marcador en directo) no pasan por aquí: la de directo
// ya comprueba la sesión ella sola, app-status es público visita (5.22.0) solo suma una visita de la web y el calendario de la afición (5.28.0) es igual para todos. Cada paso por el proxy gasta CPU de Vercel.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|api/app-status|api/visita|club/calendario.ics|api/partidos/.+/directo|favicon.ico|robots.txt|sitemap.xml|google647fdfc69151380f.html|c6793c65a352934a7ac0787614d4db81.txt|sw.js|manifest.webmanifest|icons/|escudo.png|apple-touch-icon.png|.*\\.(?:png|jpg|jpeg|svg|webp|mp3)$).*)",
  ],
};

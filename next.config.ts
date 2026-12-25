import type { NextConfig } from "next";

// Origen de Supabase (fotos, archivos y datos en directo desde el navegador)
const supabase = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin;
  } catch {
    return "";
  }
})();
const supabaseWs = supabase.replace(/^http/, "ws");

// Política de contenido: solo se cargan cosas de la propia app y de Supabase; nadie puede meter la app en un marco
const csp = [
  "default-src 'self'",
  // Next.js necesita scripts en línea para arrancar la página
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabase}`,
  "font-src 'self' data:",
  // 4.27.0 · la voz de Don Rayo se guarda en Supabase Storage
  `media-src 'self' blob: ${supabase}`,
  `connect-src 'self' ${supabase} ${supabaseWs}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

// 4.56.0 · Marca del despliegue en cada respuesta: el service worker la compara para saber si la copia de una
// pantalla que ha enseñado al abrir es de esta versión (se refresca) o de otra (se recarga)
const BUILD = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || `local-${Date.now()}`;

const securityHeaders = [
  { key: "X-Rv-Build", value: BUILD },
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // 4.70.4 · La misma marca, para que el proxy conteste la comprobación rápida del service worker (src/proxy.ts)
  env: { RV_BUILD: BUILD },
  // satori (imágenes para compartir) carga harfbuzz en WebAssembly desde su carpeta: si se empaqueta,
  // no encuentra el .wasm y las imágenes salen por el plan B, más lento
  serverExternalPackages: ["satori"],
  // 4.30.0 · Los patrocinadores pasaron de Gestión a Finanzas: los enlaces y avisos viejos siguen llegando
  async redirects() {
    return [
      { source: "/admin/patrocinadores", destination: "/finanzas/patrocinadores", permanent: false },
      { source: "/admin/patrocinadores/:path*", destination: "/finanzas/patrocinadores/:path*", permanent: false },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // 4.52.0 · Todo va con «no indexar» salvo la web del club (/club, 5.16.0), La Voz pública (/noticias), el robots.txt, el mapa del sitio y los
      // archivos de Next. 5.17.0 · También el escudo y los iconos: con «no indexar» Google no los pondría junto al nombre. Así, aunque alguien enlace la app, el login o una rifa, Google no los saca en el buscador.
      {
        source: "/:path((?!$|club(?:/partidos|/clasificacion|/juega)?$|club/opengraph-image|noticias(?:/|$)|escudo\\.png$|icons/|favicon\\.ico$|apple-touch-icon\\.png$|robots\\.txt$|sitemap\\.xml$|_next/).*)",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
  // El escudo se lee del disco para el justificante en PDF
  outputFileTracingIncludes: {
    "/api/loteria/venta/[saleId]/pdf": ["./public/escudo.png"],
    "/api/finanzas/exportar": ["./public/escudo.png"],
    "/api/plantilla/exportar": ["./public/escudo.png"],
    "/club/opengraph-image": ["./public/escudo.png", "./src/assets/fonts/*.ttf"],
    "/noticias/[slug]/opengraph-image": ["./public/escudo.png", "./src/assets/fonts/*.ttf"],
    "/api/partidos/[id]/imagen": ["./public/escudo.png", "./public/patrocinadores/*.png", "./src/assets/fonts/*.ttf"],
  },
  experimental: {
    // Las pantallas ya visitadas o precargadas se muestran al instante desde memoria;
    // después se refrescan sus datos en segundo plano (ver components/refresh-on-visit.tsx).
    // 4.38.6 · dynamic va a juego con STALE_MS (lib/sistema/app-settings.ts): si se cambia uno, cambiar el otro
    staleTimes: { dynamic: 120, static: 300 },
  },
};

export default nextConfig;

import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed, Source_Serif_4 } from "next/font/google";
import "./globals.css";

const body = Barlow({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--nf-body", display: "swap" });
const display = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800", "900"],
  style: ["italic"],
  variable: "--nf-display",
  display: "swap",
});
// 5.20.0 · Los titulares van siempre en cursiva: la recta (4 archivos, ~60 KB) se bajaba al abrir sin usarse. La
// llevan los titulares de La Voz, el sello PAGADO y la etiqueta de la portería a cero, y se baja cuando salen
const displayUpright = Barlow_Condensed({ subsets: ["latin"], weight: ["900"], variable: "--nf-display-recta", display: "swap", preload: false });
// La Voz del Rayo: el texto de las noticias (solo se descarga en las páginas que lo usan). 5.25.0 · Los titulares van en la
// Barlow Condensed recta de arriba, la de los diarios deportivos
const newsBody = Source_Serif_4({ subsets: ["latin"], weight: ["400", "600", "700"], style: ["normal", "italic"], variable: "--nf-news-body", display: "swap", preload: false });
import { RegisterSW } from "@/components/register-sw";
import { Splash } from "@/components/splash";
import { ConfirmHost } from "@/components/confirm-dialog";
import { EARLY_ERROR_SCRIPT, STUCK_SCRIPT } from "@/lib/auditoria/error-log";
import { LOAD_REPORT_SCRIPT } from "@/lib/auditoria/load-report";
import { APP_VERSION } from "@/lib/sistema/changelog";
import { SITE_URL, googleVerification } from "@/lib/comun/site";
import { STARTUP_IMAGES } from "@/lib/sistema/startup-images";
import { TEMA_SCRIPT } from "@/lib/sistema/tema";
import { TemaRuta } from "@/components/tema-ruta";

export const metadata: Metadata = {
  // 4.52.0 · Base de las direcciones únicas e imágenes. Por defecto nada se indexa: solo la web del club y La Voz pública lo abren
  metadataBase: new URL(SITE_URL),
  robots: { index: false, follow: false },
  verification: { google: googleVerification() },
  title: { default: "Rayo Vallecañas", template: "%s · Rayo Vallecañas" },
  description: "Plataforma integral de gestión del Rayo Vallecañas",
  applicationName: "Rayo Vallecañas",
  appleWebApp: { capable: true, title: "Rayo", statusBarStyle: "black-translucent", startupImage: STARTUP_IMAGES },
  // 5.17.0 · El de 192 es el que puede usar Google junto al nombre (pide más de 48 px). 5.21.2 · favicon.ico va en public/: en src/app salía anunciado dos veces
  icons: { icon: [{ url: "/favicon.ico", sizes: "16x16 32x32 48x48" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#080808",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" suppressHydrationWarning className={`${body.variable} ${display.variable} ${displayUpright.variable} ${newsBody.variable}`}>
      <head>
        {/* 4.49.1 · Las fotos (perfil, fichas) vienen de Supabase: abre la conexión mientras llega la página */}
        {process.env.NEXT_PUBLIC_SUPABASE_URL && <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} />}
        {/* 5.0.0 · Modo oscuro desde el primer instante (lo guardado en el móvil; la cuenta lo pone al día después) */}
        <script dangerouslySetInnerHTML={{ __html: TEMA_SCRIPT }} />
        {/* 4.19.0 · Apunta los fallos desde el primer momento (también el repintado de React al arrancar) */}
        <script dangerouslySetInnerHTML={{ __html: EARLY_ERROR_SCRIPT }} />
        {/* 5.47.1 · Con qué datos se apunta un atasco (y la versión de esta página, que puede no ser la del servidor) */}
        <script dangerouslySetInnerHTML={{ __html: `window.__rvV="${APP_VERSION}";${LOAD_REPORT_SCRIPT}` }} />
        {/* 4.30.4 · Si la app no arranca en 12 s, lo apunta y ofrece recargar o repararla */}
        <script dangerouslySetInnerHTML={{ __html: STUCK_SCRIPT }} />
      </head>
      <body className="min-h-dvh antialiased">
        <Splash />
        {children}
        <RegisterSW />
        <ConfirmHost />
        {/* 5.0.2 · El modo (claro u oscuro) también al cambiar de pantalla sin recargar */}
        <TemaRuta />
      </body>
    </html>
  );
}

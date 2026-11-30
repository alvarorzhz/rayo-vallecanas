"use client";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/** Barra de carga arriba del todo mientras se abre otra página (por debajo de la hora y la batería en la app instalada del iPhone). */
export function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [active, setActive] = useState(false);

  // Al llegar la nueva página se oculta
  useEffect(() => setActive(false), [pathname, search]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest("a");
      if (!a || a.target || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      setActive(true);
      clearTimeout(timer);
      timer = setTimeout(() => setActive(false), 15000);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clearTimeout(timer);
    };
  }, []);

  if (!active) return null;
  return (
    // 4.40.0 · Un balón que rueda de izquierda a derecha dejando la estela dorada (estilos .run-* en globals.css)
    <div role="progressbar" aria-label="Cargando" className="run-bar pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-[60] h-1 bg-dorado/20">
      <div className="run-trail">
        <svg viewBox="0 0 32 32" className="run-ball" aria-hidden>
          <circle cx="16" cy="16" r="14.5" fill="#fff" stroke="#080808" strokeWidth="2" />
          <path d="M16 9.5l5.6 4.1-2.1 6.6h-7l-2.1-6.6z" fill="#080808" />
          <path d="M16 9.5V3.2M21.6 13.6l6-2M19.5 20.2l3.8 5.2M12.5 20.2l-3.8 5.2M10.4 13.6l-6-2" stroke="#080808" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}

"use client";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { RunBar } from "@/components/run-bar";
import { NAV_CANCEL } from "@/lib/sistema/nav-cancel";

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
    const onCancel = () => setActive(false);
    document.addEventListener("click", onClick, true);
    window.addEventListener(NAV_CANCEL, onCancel);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(NAV_CANCEL, onCancel);
      clearTimeout(timer);
    };
  }, []);

  if (!active) return null;
  return <RunBar />;
}

"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * 5.0.2 · Vuelve a aplicar el modo al cambiar de pantalla sin recargar: TEMA_SCRIPT (lib/sistema/tema.ts) solo corre
 * al abrir, y al pasar de la app en oscuro a una página pública que va siempre en claro (Protección de datos), o al
 * volver atrás, se quedaba el modo de la pantalla anterior. Va en el layout raíz; aparte de components/tema.tsx para
 * no llevar a las páginas públicas el selector ni su acción de guardar.
 */
export function TemaRuta() {
  const path = usePathname();
  useEffect(() => {
    (window as Window & { __rvTema?: () => void }).__rvTema?.();
  }, [path]);
  return null;
}

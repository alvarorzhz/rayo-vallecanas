"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * 4.70.1 · Hasta la 4.69.0 los fallos estaban al final de Uso (/admin/uso#fallos). Si alguien llega con ese enlace
 * antiguo (una pantalla guardada en el móvil, un marcador), lo lleva al apartado Fallos en vez de dejarle en General.
 */
export function FallosHash() {
  const router = useRouter();
  useEffect(() => {
    if (window.location.hash === "#fallos") router.replace("/admin/uso?d=7&v=fallos");
  }, [router]);
  return null;
}

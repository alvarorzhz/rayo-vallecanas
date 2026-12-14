"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackUsageAction } from "@/app/account-actions";
import { isStandalone } from "@/lib/push/push-client";
import { deviceKind, usageArea, type UsageButton } from "@/lib/auditoria/usage";

const last = new Map<string, number>();
let sentDevice = false;

/**
 * Uso de la app (4.16.0): al abrir una pantalla suma 1 a su contador del día.
 * Volver a la misma pantalla en menos de un minuto no cuenta otra vez.
 * Solo lo ve el superadministrador en Gestión → Uso.
 */
export function UsageTracker() {
  const path = usePathname();
  useEffect(() => {
    const area = usageArea(path);
    if (!area) return;
    if (Date.now() - (last.get(area) ?? 0) < 60_000) return;
    // Cuenta si se queda en la pantalla un momento (pasar de largo no es usarla)
    const t = setTimeout(() => {
      last.set(area, Date.now());
      // El dispositivo y si usa la app instalada, solo la primera vez en cada apertura de la app
      const first = !sentDevice;
      sentDevice = true;
      trackUsageAction(area, first ? deviceKind(navigator.userAgent, navigator.maxTouchPoints) : undefined, first ? isStandalone() : undefined).catch(() => {});
    }, 800);
    return () => clearTimeout(t);
  }, [path]);
  return null;
}

const lastButton = new Map<string, number>();
/**
 * 4.69.0 · Cuenta un toque en un botón (Gestión → Uso → Botones). Dos toques seguidos al mismo
 * botón en menos de 5 segundos cuentan una vez. Nunca falla ni hace esperar.
 */
export function trackButton(key: UsageButton) {
  if (Date.now() - (lastButton.get(key) ?? 0) < 5_000) return;
  lastButton.set(key, Date.now());
  trackUsageAction(key).catch(() => {});
}

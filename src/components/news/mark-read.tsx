"use client";
import { useEffect } from "react";
import { markNewsReadAction } from "@/app/account-actions";

const sent = new Set<string>();

/**
 * 4.68.0 · Apunta que has leído el artículo si te quedas en él un momento
 * (pasar de largo no cuenta). Una vez por artículo y apertura de la app.
 */
export function MarkNewsRead({ id }: { id: string }) {
  useEffect(() => {
    if (sent.has(id)) return;
    const t = setTimeout(() => {
      sent.add(id);
      markNewsReadAction(id).catch(() => {});
    }, 2000);
    return () => clearTimeout(t);
  }, [id]);
  return null;
}
